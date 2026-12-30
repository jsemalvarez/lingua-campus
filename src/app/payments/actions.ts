"use server";

import prisma from "@/lib/prisma";
import { DRAFT_NOT_ALLOWED, isPublishedCourse } from "@/lib/courseDraft";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/authz";
import { ENROLLMENT_FEE_MONTH, formatCurrency, formatFeeLabel } from "@/lib/utils";
import { cashDayProblem, dayFromKey, instituteMonth, instituteToday } from "@/lib/dates";
import { orderForCollection } from "@/lib/feeDue";
import { feeAfterPayment, paymentProblem } from "@/lib/feePayment";
import { discountReasonData, discountReasonProblem } from "@/lib/discountReasons";
import { collectedOf, creditGivenByFee, TOLERANCE } from "@/lib/feeAmount";
import { lockFee, takeBackCredit } from "@/lib/feeCorrections";
import { reportError, userMessageFor } from "@/lib/errors/report";
import { UserError } from "@/lib/errors/userError";

/**
 * Finanzas es de administración y secretaría, que es lo que ya decide el menú.
 * Antes el chequeo era `user.role !== "SUPERADMIN"`: una lista negra de uno solo,
 * que dejaba pasar a profesores y tutores. Los server actions son endpoints POST
 * reales, así que ocultar el botón no alcanzaba.
 *
 * Devuelve la forma que ya esperaban los llamadores; la decisión vive en
 * `requireRole`.
 */
async function getAuthAndInstitute() {
    const auth = await requireRole(["ADMIN", "SECRETARY"]);
    if (!auth) return null;
    return { id: auth.userId, instituteId: auth.instituteId };
}

/**
 * Igual que `getAuthAndInstitute`, pero sólo para ADMIN.
 *
 * El corte que definió el instituto (SEC-03): la secretaría entra a todo lo que
 * es plata que **entra** —cuotas, matrículas e ingresos varios, que son el libro
 * o la fotocopia que vende el instituto— y no toca lo que **sale**. Los gastos y
 * los sueldos son del dueño.
 *
 * La pantalla de finanzas ya le escondía el formulario de egresos, el acceso a
 * sueldos y los KPI que los muestran, pero eso no alcanzaba: un server action es
 * un POST como cualquier otro y esconder el formulario no protege nada.
 */
async function getAdminAndInstitute() {
    const auth = await requireRole(["ADMIN"]);
    if (!auth) return null;
    return { id: auth.userId, instituteId: auth.instituteId };
}

/**
 * Bloqueos de fila para las operaciones de cobro.
 *
 * Los importes de una cuota no se pueden calcular con `increment`: `paidAmount`
 * está topeado en el importe de la cuota y lo que sobra va al saldo del alumno,
 * así que hay que leer, decidir y recién ahí escribir. Ese "leer y después
 * escribir" es una condición de carrera: dos cobros simultáneos sobre la misma
 * cuota leían el mismo `paidAmount` y el segundo pisaba al primero, que
 * desaparecía sin dejar rastro. Un doble clic alcanza.
 *
 * El lock se toma al principio de la transacción y se libera al commit, así que
 * la segunda operación espera turno y vuelve a leer los valores ya actualizados.
 * Se prefiere esto a `isolationLevel: "Serializable"` porque Postgres resuelve
 * los conflictos serializables abortando una de las dos transacciones: sin un
 * reintento, el cobro perdido se transforma en un error inexplicable para quien
 * está cobrando.
 *
 * **El orden es siempre Payment → Fee → Enrollment.** Respetarlo es lo que evita
 * que dos acciones que tocan las mismas filas en distinto orden queden trabadas
 * esperándose entre sí. `Student` no aparece: el saldo a favor se mueve con
 * `updateMany` condicionales, que son atómicos y no necesitan lock.
 */
function lockPayment(tx: Prisma.TransactionClient, paymentId: string) {
    return tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${paymentId} FOR UPDATE`;
}

function lockEnrollment(tx: Prisma.TransactionClient, enrollmentId: string) {
    return tx.$queryRaw`SELECT id FROM "Enrollment" WHERE id = ${enrollmentId} FOR UPDATE`;
}

/**
 * Margen de las transacciones que toman locks.
 *
 * Los valores por defecto de Prisma (2s esperando conexión, 5s de transacción)
 * quedan justos ahora que una operación puede tener que esperar turno. Pero
 * agrandarlos sin techo no sirve: la función de Vercel tiene su propio límite de
 * duración y muere antes, así que un `timeout` más largo que ese límite no se
 * cumple nunca — sólo cambia quién corta.
 *
 * Con Vercel y Supabase en la misma región la transacción en sí tarda
 * milisegundos; estos segundos son margen para la espera del lock, y la suma de
 * los dos entra dentro del presupuesto de la función.
 */
const COLLECTION_TX_OPTIONS = { maxWait: 3000, timeout: 6000 };

export async function createPaymentAction(formData: FormData) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    const feeId = formData.get("feeId") as string;
    const amountStr = formData.get("amount") as string;
    const surchargeStr = formData.get("surcharge") as string;
    const discountStr = formData.get("discount") as string;
    const method = formData.get("method") as string;
    const notes = formData.get("notes") as string;

    const amount = parseFloat(amountStr);
    const surcharge = parseFloat(surchargeStr) || 0;
    const reason = formData.get("discountReason") as string | null;
    const detail = formData.get("discountDetail") as string | null;
    const discount = parseFloat(discountStr) || 0;

    // $0 puede ser: es el descuento del 100%, y `paymentProblem` decide si lo es.
    if (!feeId || isNaN(amount) || amount < 0 || discount < 0 || surcharge < 0) {
        return { success: false, error: "Datos del pago inválidos" };
    }

    try {
        // La cuota se lee **dentro** de la transacción y con la fila bloqueada: antes
        // se leía afuera, se calculaba en memoria y adentro se escribía el valor
        // absoluto, así que dos cobros simultáneos se pisaban. Ver `lockFee`.
        const result = await prisma.$transaction(async (tx) => {
            await lockFee(tx, feeId);

            // 1. Obtener la Cuota (Fee)
            // El instituto va en el `where`, no en un `if` posterior: así no hay forma
            // de olvidarse el chequeo al tocar esto más adelante. Una cuota de otro
            // instituto simplemente no existe para este usuario.
            const fee = await tx.fee.findFirst({
                where: { id: feeId, instituteId: user.instituteId },
            });

            if (!fee) return { success: false, error: "Cuota no encontrada" } as const;
            // La pantalla de cobro no la ofrece —sólo lista pendientes y parciales—,
            // pero el servidor decide (FIN-33).
            if (fee.status === "CANCELLED") return { success: false, error: "La cuota está anulada: no se puede cobrar." } as const;

            // La misma cuenta, y las mismas reglas, con las que la pantalla anunció
            // cómo queda la cuota.
            const problem = paymentProblem(fee, { amount, discount, surcharge })
                ?? discountReasonProblem({ discount, reason, detail }, { feeType: fee.type, method });
            if (problem) return { success: false, error: problem } as const;
            const outcome = feeAfterPayment(fee, { amount, discount, surcharge });
            const { surplus } = outcome;
            const finalPaidAmountOnFee = outcome.paidAmount;

            // 2. Crear el pago, actualizar la cuota y manejar el saldo a favor
            // Crear el registro de transacción individual con los ajustes
            const payment = await tx.payment.create({
                data: {
                    feeId,
                    amount,
                    surcharge,
                    discount,
                    ...discountReasonData({ discount, reason, detail }),
                    method,
                    notes: surplus > 0 ? `${notes || ""} (Excedente de $${formatCurrency(surplus)} acreditado a saldo)`.trim() : notes,
                    date: new Date()
                }
            });

            // Asiento en el Libro Mayor. El descuento del 100% se asienta en $0: no
            // entró plata, pero queda quién lo hizo y se anula desde Movimientos.
            await tx.transaction.create({
                data: {
                    instituteId: user.instituteId as string,
                    amount: amount, // El pago real que ingresó
                    type: "PAYMENT",
                    method,
                    date: instituteToday(),
                    description: `Pago Cuota/Matrícula - Estudiante ID: ${fee.studentId}`,
                    paymentId: payment.id,
                    operatorId: user.id
                }
            });

            // Determinar nuevo estado (basado en el capital cubierto)
            const newStatus = outcome.settled ? "PAID" : "PARTIAL";

            // Actualizar el "Snapshot" de la cuota
            await tx.fee.update({
                where: { id: feeId },
                data: {
                    paidAmount: finalPaidAmountOnFee,
                    status: newStatus,
                    datePaid: newStatus === "PAID" ? new Date() : fee.datePaid
                }
            });

            // Si hay excedente, lo sumamos al balance del alumno
            if (surplus > 0) {
                await tx.student.update({
                    where: { id: fee.studentId },
                    data: {
                        creditBalance: { increment: surplus }
                    }
                });
            }

            return { success: true, remaining: outcome.remaining, surplus } as const;
        }, COLLECTION_TX_OPTIONS);

        if (!result.success) return result;

        revalidatePath("/payments");
        revalidatePath("/payments/debtors");
        revalidatePath("/students");
        // Cómo quedó la cuota, para que el cartel de éxito lo diga con lo que
        // efectivamente se grabó y no con lo que calculó la pantalla.
        return { success: true, remaining: result.remaining, surplus: result.surplus };
    } catch (e: any) {
        await reportError(e, { action: "cobros.registrar" });
        return { success: false, error: "Error al registrar el pago" };
    }
}

export async function getStudentPendingFeesAction(studentId: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    try {
        const [pending, student] = await Promise.all([
            prisma.fee.findMany({
                where: {
                    studentId,
                    status: { in: ["PENDING", "PARTIAL"] },
                    originalAmount: { gt: 0 },
                    instituteId: user.instituteId as string
                },
                include: {
                    enrollment: {
                        include: { course: { select: { name: true, examDate: true, startDate: true } } }
                    },
                    // La cuota de una salida se nombra con la salida (FEAT-36).
                    outing: { select: { name: true } }
                },
                orderBy: { createdAt: "asc" }
            }),
            // Las cuotas ya filtran por instituto; el saldo también tiene que
            // hacerlo, o se filtra el de un alumno ajeno cuando no hay cuotas.
            prisma.student.findFirst({
                where: { id: studentId, instituteId: user.instituteId },
                select: { creditBalance: true }
            })
        ]);

        // Lo más viejo que se debe va primero y queda elegido; lo que no venció, no (FIN-35).
        const { fees, suggested } = orderForCollection(pending);

        return {
            success: true,
            fees,
            suggestedFeeId: suggested?.id ?? null,
            creditBalance: student?.creditBalance || 0
        };
    } catch (e: any) {
        return { success: false, error: "Error al cargar cuotas pendientes" };
    }
}

export async function getStudentActiveEnrollmentsAction(studentId: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    try {
        const enrollments = await prisma.enrollment.findMany({
            where: {
                studentId,
                status: "ACTIVE",
                course: { instituteId: user.instituteId as string }
            },
            include: {
                course: {
                    select: { id: true, name: true, monthlyPrice: true }
                }
            }
        });
        return { success: true, enrollments };
    } catch (e: any) {
        return { success: false, error: "Error al obtener inscripciones" };
    }
}

export async function registerFullCoursePaymentAction(formData: FormData) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    const studentId = formData.get("studentId") as string;
    const enrollmentId = formData.get("enrollmentId") as string;
    const amountStr = formData.get("amount") as string;
    const discountStr = formData.get("discount") as string;
    const method = formData.get("method") as string;
    const notes = formData.get("notes") as string;

    const reason = formData.get("discountReason") as string | null;
    const detail = formData.get("discountDetail") as string | null;

    const originalAmount = parseFloat(amountStr);
    const discount = parseFloat(discountStr) || 0;
    const paidCapital = Math.max(0, originalAmount - discount);

    if (!studentId || !enrollmentId || isNaN(originalAmount) || originalAmount <= 0) {
        return { success: false, error: "Datos del pago inválidos" };
    }
    const reasonProblem = discountReasonProblem({ discount, reason, detail }, { feeType: "FULL_COURSE", method });
    if (reasonProblem) return { success: false, error: reasonProblem };

    try {
        const result = await prisma.$transaction(async (tx) => {
            // Se bloquea la inscripción, no la cuota: la cuota `FULL_COURSE` puede
            // todavía no existir, y es justamente el caso que hay que serializar. Dos
            // registraciones simultáneas de la misma inscripción creaban dos cuotas.
            await lockEnrollment(tx, enrollmentId);

            const enrollment = await tx.enrollment.findUnique({
                where: { id: enrollmentId },
                include: { course: true }
            });

            if (!enrollment || enrollment.course.instituteId !== user.instituteId) {
                return { success: false, error: "Inscripción no encontrada" } as const;
            }
            // En un borrador no se cobra nada: la cuota quedaría atada a un curso que
            // se puede descartar (FEAT-40).
            if (!isPublishedCourse(enrollment.course.status)) {
                return { success: false, error: DRAFT_NOT_ALLOWED } as const;
            }

            // Regla de negocio (2026-08-10): si la inscripción ya tiene algún pago, el
            // curso completo no se cobra. El caso mixto —pagó tres meses y después quiere
            // el curso entero— abre la pregunta de si el monto que carga la secretaria es
            // el remanente o el precio total; hoy el campo es libre, así que la respuesta
            // depende de quién cargue y el riesgo es cobrar dos veces los mismos meses.
            // Es preferible una limitación explícita a una operación que a veces cobra de
            // más.
            //
            // El filtro va por tipo y no por inscripción a secas: la matrícula y el
            // derecho de examen se cobran aparte del precio del curso, así que pagarlos no
            // tiene por qué impedir este pago. Y **sí llevan `enrollmentId`** cuando las
            // crea `createEnrollmentAction`, así que sin este filtro una matrícula paga
            // bloqueaba la operación.
            const paidFee = await tx.fee.findFirst({
                where: {
                    enrollmentId,
                    payments: { some: { status: "VALID" } },
                    // La cuota del mes que se borró con pagos no cuenta: lo que había
                    // pagado ya está en su saldo a favor (FIN-40).
                    OR: [{ type: "MONTHLY", status: { not: "CANCELLED" } }, { type: "FULL_COURSE" }]
                },
                select: { id: true }
            });

            if (paidFee) {
                return {
                    success: false,
                    error: "Esta inscripción ya tiene cuotas con pagos registrados. Por ahora el curso completo sólo se puede cobrar si todavía no se pagó ninguna cuota."
                } as const;
            }

            const currentYear = instituteMonth().year;

            // La búsqueda de la cuota existente va adentro de la transacción: afuera
            // ahorraba unos milisegundos a cambio de decidir sobre datos viejos.
            const existingFee = await tx.fee.findFirst({
                where: {
                    enrollmentId,
                    type: "FULL_COURSE"
                }
            });

            // Update enrollment to FULL_COURSE
            await tx.enrollment.update({
                where: { id: enrollmentId },
                data: {
                    billingMode: "FULL_COURSE",
                    customFullCoursePrice: originalAmount
                }
            });

            // Las cuotas mensuales que ya se habían generado son la misma deuda que este
            // pago cubre: dejarlas haría figurar como deudor a alguien que acaba de pagar
            // el curso entero. Se borran sólo las que no tienen ningún pago asociado —el
            // mismo criterio de `deleteFeeAction`, y lo único que la clave foránea de
            // `Payment` deja borrar. El control de arriba garantiza que ninguna tenga
            // pagos válidos; si alguna tuviera uno anulado, sobrevive con su historia.
            //
            // De acá en más no se generan nuevas: `generateMonthlyFeesAction` sólo mira
            // las inscripciones con `billingMode: "MONTHLY"`.
            await tx.fee.deleteMany({
                where: { enrollmentId, type: "MONTHLY", payments: { none: {} } }
            });

            let feeId = existingFee?.id;

            if (!feeId) {
                const createdFee = await tx.fee.create({
                    data: {
                        studentId,
                        enrollmentId,
                        type: "FULL_COURSE",
                        originalAmount,
                        paidAmount: originalAmount,
                        status: "PAID",
                        month: instituteMonth().month,
                        year: currentYear,
                        datePaid: new Date(),
                        instituteId: user.instituteId as string
                    }
                });
                feeId = createdFee.id;
            } else {
                await tx.fee.update({
                    where: { id: feeId },
                    data: {
                        originalAmount,
                        paidAmount: originalAmount,
                        status: "PAID",
                        datePaid: new Date()
                    }
                });
            }

            // Create Payment
            const payment = await tx.payment.create({
                data: {
                    feeId,
                    amount: paidCapital,
                    discount,
                    ...discountReasonData({ discount, reason, detail }),
                    surcharge: 0,
                    method,
                    notes: notes || "Pago Único Completo de Curso",
                    date: new Date()
                }
            });

            // Create Transaction in Ledger
            await tx.transaction.create({
                data: {
                    instituteId: user.instituteId as string,
                    amount: paidCapital,
                    type: "PAYMENT",
                    method,
                    date: instituteToday(),
                    description: `Pago Único Curso Completo (${enrollment.course.name}) - Estudiante ID: ${studentId}`,
                    paymentId: payment.id,
                    operatorId: user.id
                }
            });

            return { success: true } as const;
        }, COLLECTION_TX_OPTIONS);

        if (!result.success) return result;

        revalidatePath("/payments");
        revalidatePath("/payments/debtors");
        revalidatePath(`/students/${studentId}`);
        return { success: true };
    } catch (e: any) {
        await reportError(e, { action: "cobros.registrar-pago-unico" });
        return { success: false, error: "Error al registrar el pago único" };
    }
}

export async function createExpenseAction(formData: FormData) {
    // Sólo ADMIN: cubre también los sueldos, que entran por acá con
    // `category === "Payroll"`. Ver SEC-03.
    const user = await getAdminAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    const description = formData.get("description") as string;
    const amountStr = formData.get("amount") as string;
    const category = formData.get("category") as string;
    const dateStr = formData.get("date") as string;
    const ticketNumber = formData.get("ticketNumber") as string;

    const recipientId = formData.get("recipientId") as string;

    const amount = parseFloat(amountStr);

    if (!description || isNaN(amount) || amount <= 0) {
        return { success: false, error: "Descripción y un monto mayor a 0 son obligatorios" };
    }

    // La fecha es opcional; si viene, tiene que ser un día que pueda tener la caja.
    const dateProblem = dateStr ? cashDayProblem(dateStr) : null;
    if (dateProblem) return { success: false, error: dateProblem };

    try {
        await prisma.$transaction(async (tx) => {
            const exp = await tx.expense.create({
                data: {
                    description: description.trim(),
                    amount,
                    category: category || "OTROS",
                    ticketNumber: ticketNumber?.trim() || null,
                    date: dateStr ? dayFromKey(dateStr) : instituteToday(),
                    instituteId: user.instituteId as string,
                    recipientId: recipientId || null
                }
            });

            await tx.transaction.create({
                data: {
                    instituteId: user.instituteId as string,
                    amount: -amount, // Salida de dinero
                    type: category === "Payroll" ? "PAYROLL" : "EXPENSE",
                    method: "EFECTIVO", // Por defecto
                    date: exp.date,
                    description: `Gasto: ${exp.category} ${exp.ticketNumber ? '- Ticket: '+exp.ticketNumber : ''}`,
                    expenseId: exp.id,
                    operatorId: user.id
                }
            });
        });

        revalidatePath("/payments");
        return { success: true };
    } catch (e: any) {
        return { success: false, error: "Error al cargar gasto operativo" };
    }
}

export async function voidExpenseAction(expenseId: string, reason?: string) {
    // Sólo ADMIN, igual que darlo de alta. Ver SEC-03.
    const user = await getAdminAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    try {
        await prisma.$transaction(async (tx) => {
            const expense = await tx.expense.findFirst({
                where: { id: expenseId, instituteId: user.instituteId as string }
            });

            if (!expense) throw new UserError("Gasto no encontrado");
            if (expense.status === "VOIDED") throw new UserError("El gasto ya está anulado");

            // Marcar gasto como anulado
            await tx.expense.update({
                where: { id: expense.id },
                data: { status: "VOIDED" }
            });

            // Marcar transacción original como anulada
            await tx.transaction.updateMany({
                where: { expenseId: expense.id },
                data: { status: "VOIDED" }
            });

            // Generar contra-asiento
            await tx.transaction.create({
                data: {
                    instituteId: user.instituteId as string,
                    amount: expense.amount, // Positivo para compensar el gasto negativo original
                    type: "ADJUSTMENT",
                    method: "EFECTIVO",
                    date: instituteToday(),
                    description: `Anulación de Gasto #${expense.id.slice(-6)}`,
                    expenseId: expense.id,
                    operatorId: user.id
                }
            });

            // Desmarcar lecciones asociadas al expense anulado
            // para que vuelvan a aparecer como pendientes en la próxima liquidación
            await tx.lesson.updateMany({
                where: { expenseId: expense.id },
                data: { expenseId: null }
            });
        });

        revalidatePath("/payments");
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo anular el gasto. Probá de nuevo en un momento.", { action: "caja.anular-gasto" }) };
    }
}

export async function createIncomeAction(formData: FormData) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    const description = formData.get("description") as string;
    const amountStr = formData.get("amount") as string;
    const category = formData.get("category") as string;
    const dateStr = formData.get("date") as string;
    const method = formData.get("method") as string;
    const ticketNumber = formData.get("ticketNumber") as string;
    const studentId = formData.get("studentId") as string;

    const amount = parseFloat(amountStr);

    if (!description || isNaN(amount) || amount <= 0) {
        return { success: false, error: "Descripción y un monto mayor a 0 son obligatorios" };
    }

    const dateProblem = dateStr ? cashDayProblem(dateStr) : null;
    if (dateProblem) return { success: false, error: dateProblem };

    try {
        await prisma.$transaction(async (tx) => {
            const inc = await tx.miscellaneousIncome.create({
                data: {
                    description: description.trim(),
                    amount,
                    category: category || "OTROS",
                    method: method || "EFECTIVO",
                    ticketNumber: ticketNumber?.trim() || null,
                    date: dateStr ? dayFromKey(dateStr) : instituteToday(),
                    instituteId: user.instituteId as string,
                    studentId: studentId || null
                }
            });

            await tx.transaction.create({
                data: {
                    instituteId: user.instituteId as string,
                    amount: amount,
                    type: "MISC_INCOME",
                    method: inc.method,
                    date: inc.date,
                    description: `Ingreso: ${inc.category} ${inc.ticketNumber ? '- '+inc.ticketNumber : ''}`,
                    miscIncomeId: inc.id,
                    operatorId: user.id
                }
            });
        });

        revalidatePath("/payments");
        return { success: true };
    } catch (e: any) {
        await reportError(e, { action: "caja.registrar-ingreso-extra" });
        return { success: false, error: "Error al registrar el ingreso extra" };
    }
}

export async function generateStandaloneEnrollmentFeeAction(formData: FormData) {
    // Tenía su propia variante inline que sólo pedía estar logueado y tener
    // instituto: cualquier usuario del instituto podía emitir una matrícula.
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "Sin permisos" };

    const studentId = formData.get("studentId") as string;
    const year = parseInt(formData.get("year") as string);
    const amount = parseFloat(formData.get("amount") as string);
    const forAnotherCourse = formData.get("anotherCourse") === "1";

    if (!studentId || isNaN(year) || isNaN(amount) || amount <= 0) {
        return { success: false, error: "Datos incompletos" };
    }

    try {
        // Esto emite una matrícula **anticipada**: sin curso asignado todavía, que
        // la primera inscripción del alumno consume (ver `createEnrollmentAction`).
        //
        // Antes rechazaba cualquier matrícula del año, lo que hacía imposible el
        // caso normal desde que la matrícula es por curso: el alumno que hace dos
        // cursos paga dos (FIN-12). Lo único que no tiene sentido duplicar es la
        // anticipada, porque una sola alcanza hasta que se sepa el curso.
        //
        // Pero desde que publicar un curso emite las matrículas (FEAT-40), la mayoría ya
        // la tiene por su curso, y acá se emitía otra sin avisar. Ahora la segunda hay
        // que pedirla: `anotherCourse`, la casilla del formulario (FIN-41).
        //
        // La base no protege de dos clics: estas matrículas van sin `enrollmentId` y en
        // Postgres los NULL no chocan entre sí (FIN-06). Por eso se bloquea al alumno.
        const result = await prisma.$transaction(async (tx) => {
            const student = await tx.$queryRaw<{ id: string }[]>`
                SELECT id FROM "Student" WHERE id = ${studentId} AND "instituteId" = ${user.instituteId} FOR UPDATE`;
            if (student.length === 0) return { success: false, error: "Alumno no encontrado" } as const;

            const existing = await tx.fee.findMany({
                where: {
                    studentId,
                    year,
                    type: "ENROLLMENT",
                    instituteId: user.instituteId,
                    // La que se borró no cuenta: sin esto no se podía volver a cargar.
                    status: { not: "CANCELLED" }
                },
                select: { enrollmentId: true }
            });
            if (existing.some((f) => !f.enrollmentId)) {
                return { success: false, error: `Ya tiene una matrícula ${year} sin curso: se usa sola cuando se lo inscriba.` } as const;
            }
            if (existing.length > 0 && !forAnotherCourse) {
                return { success: false, error: `Ya tiene la matrícula ${year}. Si es para un segundo curso, marcá la casilla.` } as const;
            }

            await tx.fee.create({
                data: {
                    studentId,
                    year,
                    month: ENROLLMENT_FEE_MONTH,
                    type: "ENROLLMENT",
                    originalAmount: amount,
                    paidAmount: 0,
                    status: "PENDING",
                    instituteId: user.instituteId as string
                }
            });
            return { success: true } as const;
        }, COLLECTION_TX_OPTIONS);

        if (!result.success) return result;
        revalidatePath("/payments");
        return { success: true };
    } catch (e) {
        await reportError(e, { action: "matriculas.generar-anticipada" });
        return { success: false, error: "Error al generar la matrícula" };
    }
}

/** Las matrículas que un alumno ya tiene de este año y del que viene, para el formulario. */
export async function getStudentEnrollmentFeesAction(studentId: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" } as const;

    const { year } = instituteMonth();
    try {
        const fees = await prisma.fee.findMany({
            where: {
                studentId,
                instituteId: user.instituteId as string,
                type: "ENROLLMENT",
                year: { in: [year, year + 1] },
                status: { not: "CANCELLED" }
            },
            select: {
                id: true, year: true, status: true, originalAmount: true, paidAmount: true,
                enrollment: { select: { course: { select: { name: true } } } }
            },
            orderBy: { createdAt: "asc" }
        });
        return {
            success: true,
            fees: fees.map((f) => ({
                id: f.id,
                year: f.year,
                course: f.enrollment?.course.name ?? null,
                amount: f.originalAmount,
                owed: f.status === "PAID" ? 0 : f.originalAmount - f.paidAmount
            }))
        } as const;
    } catch (e) {
        await reportError(e, { action: "matriculas.ver-del-alumno" });
        return { success: false, error: "No se pudieron leer sus matrículas" } as const;
    }
}

export async function voidPaymentAction(paymentId: string, reason?: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    try {
        await prisma.$transaction(async (tx) => {
            // Sin el lock del pago, dos anulaciones simultáneas leen `VALID` las dos y
            // se cuentan por duplicado: dos contra-asientos y el saldo tocado dos veces.
            // Sin el de la cuota, un cobro en paralelo deja el `paidAmount` mal.
            await lockPayment(tx, paymentId);

            const payment = await tx.payment.findUnique({ where: { id: paymentId } });

            if (!payment) throw new UserError("Pago no encontrado");
            if (payment.status === "VOIDED") throw new UserError("El pago ya fue anulado");

            // La cuota se lee después de bloquearla, no con un `include` en la consulta
            // anterior: leerla antes del lock es leer un valor que otra transacción
            // todavía puede cambiar.
            await lockFee(tx, payment.feeId);

            const fee = await tx.fee.findUnique({ where: { id: payment.feeId } });

            if (!fee) throw new UserError("Cuota no encontrada");
            if (fee.instituteId !== user.instituteId) throw new UserError("Acceso denegado");

            // El excedente es una propiedad de la cuota entera, no de un pago suelto:
            // `max(0, capital cobrado - importe de la cuota)`. Lo que este pago aportó al
            // saldo a favor es, entonces, cuánto baja ese excedente al sacarlo del medio.
            // Se recalcula desde los pagos VALID en vez de guardarlo en el Payment porque
            // así también sirve para los pagos ya registrados, que no tendrían el dato.
            // De una cuota que se borró con pagos (FIN-40), al saldo había ido todo.
            const remainingPayments = await tx.payment.findMany({
                where: { feeId: payment.feeId, status: "VALID", id: { not: payment.id } },
                select: { amount: true, surcharge: true, discount: true }
            });

            const collectedAfter = collectedOf(remainingPayments);
            const surplusAfter = creditGivenByFee(collectedAfter, fee);
            const surplusBefore = creditGivenByFee(collectedOf([...remainingPayments, payment]), fee);

            // Un pago con método SALDO no fue plata que entró: fue crédito que salió.
            // Anularlo se lo devuelve al alumno.
            const creditReturned = payment.method === "SALDO" ? payment.amount : 0;
            const creditDelta = creditReturned - (surplusBefore - surplusAfter);

            if (creditDelta > 0) {
                const updated = await tx.student.updateMany({
                    where: { id: fee.studentId },
                    data: { creditBalance: { increment: creditDelta } }
                });
                if (updated.count === 0) throw new UserError("Alumno no encontrado");
            } else if (creditDelta < 0) {
                await takeBackCredit(tx, fee.studentId, -creditDelta);
            }

            // Marcar el pago como anulado
            await tx.payment.update({
                where: { id: payment.id },
                data: { status: "VOIDED" }
            });

            // El contra-asiento tiene que espejar lo que se asentó, no lo que dice el pago:
            // una aplicación de saldo se asienta en 0 porque la plata ya había entrado como
            // adelanto. Con `-payment.amount` el libro mayor registraba una salida de caja
            // que nunca ocurrió.
            const originalEntries = await tx.transaction.findMany({
                where: { paymentId: payment.id, status: "VALID" },
                select: { amount: true }
            });
            const reversalAmount = originalEntries.reduce((total, t) => total + t.amount, 0);

            // Marcar transacción original como anulada
            await tx.transaction.updateMany({
                where: { paymentId: payment.id },
                data: { status: "VOIDED" }
            });

            // Contra-asiento
            const adjustmentDescription = reason
                ? `Anulación de Pago de Cuota #${payment.id.slice(-6)} - Motivo: ${reason}`
                : `Anulación de Pago de Cuota #${payment.id.slice(-6)}`;

            await tx.transaction.create({
                data: {
                    instituteId: user.instituteId as string,
                    amount: -reversalAmount,
                    // Un REFUND de $0 sería mentira: no hubo devolución de plata.
                    type: reversalAmount === 0 ? "ADJUSTMENT" : "REFUND",
                    method: payment.method,
                    date: instituteToday(),
                    description: adjustmentDescription,
                    paymentId: payment.id,
                    operatorId: user.id
                }
            });

            // La borrada sigue borrada: anularle un pago no la vuelve a poner como deuda.
            if (fee.status === "CANCELLED") return;

            // Recalcular la cuota desde los pagos que siguen en pie, no restándole el pago
            // al snapshot: el snapshot está topeado en el importe de la cuota, así que si
            // hubo excedente le restaba de más y el alumno quedaba debiendo plata que ya
            // había pagado.
            const newPaidAmount = Math.min(collectedAfter.capital, fee.originalAmount);

            // Mismo medio centavo de tolerancia que arriba, y por lo mismo (FIN-05): con
            // comparaciones exactas una cuota saldada queda `PARTIAL` por un 1e-13 y el
            // alumno figura como deudor de una fracción de centavo, sin forma de saldarla.
            let newStatus: any = "PARTIAL";
            if (newPaidAmount >= fee.originalAmount - 0.005) newStatus = "PAID";
            else if (newPaidAmount <= 0.005) newStatus = "PENDING";

            await tx.fee.update({
                where: { id: payment.feeId },
                data: {
                    paidAmount: newPaidAmount,
                    status: newStatus,
                    datePaid: newStatus === "PAID" ? fee.datePaid : null
                }
            });
        }, COLLECTION_TX_OPTIONS);

        revalidatePath("/payments");
        revalidatePath("/payments/debtors");
        revalidatePath("/students");
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo anular el pago. Probá de nuevo en un momento.", { action: "cobros.anular" }) };
    }
}

export async function voidIncomeAction(incomeId: string, reason?: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    try {
        await prisma.$transaction(async (tx) => {
            const income = await tx.miscellaneousIncome.findFirst({
                where: { id: incomeId, instituteId: user.instituteId as string }
            });

            if (!income) throw new UserError("Ingreso no encontrado");

            // Marcar ingreso como anulado. La condición viaja en el `where`: dos
            // anulaciones a la vez no pueden pasar las dos, que en un adelanto le
            // descontarían el saldo dos veces.
            const voided = await tx.miscellaneousIncome.updateMany({
                where: { id: income.id, status: { not: "VOIDED" } },
                data: { status: "VOIDED" }
            });
            if (voided.count === 0) throw new UserError("El ingreso ya fue anulado");

            // El adelanto le había acreditado saldo a favor al alumno: anularlo se lo
            // saca. Antes sólo se revertía la caja y el saldo quedaba, o sea plata que
            // nunca entró (FIN-36).
            if (income.category === "ADELANTO" && income.studentId) {
                await takeBackCredit(tx, income.studentId, income.amount);
            }

            // Marcar transacción original como anulada
            await tx.transaction.updateMany({
                where: { miscIncomeId: income.id },
                data: { status: "VOIDED" }
            });

            // Generar contra-asiento
            const adjustmentDescription = reason
                ? `Anulación de Ingreso #${income.id.slice(-6)} - Motivo: ${reason}`
                : `Anulación de Ingreso #${income.id.slice(-6)}`;
                
            await tx.transaction.create({
                data: {
                    instituteId: user.instituteId as string,
                    amount: -income.amount, // Negativo para compensar el ingreso original
                    type: "ADJUSTMENT",
                    method: income.method,
                    date: instituteToday(),
                    description: adjustmentDescription,
                    miscIncomeId: income.id,
                    operatorId: user.id
                }
            });
        });

        revalidatePath("/payments");
        revalidatePath("/students");
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo anular el ingreso. Probá de nuevo en un momento.", { action: "caja.anular-ingreso" }) };
    }
}

/**
 * Registra un adelanto de dinero (sin vincular a cuota) directamente al saldo del alumno.
 */
export async function registerAdvanceAction(formData: FormData) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    const studentId = formData.get("studentId") as string;
    const amountStr = formData.get("amount") as string;
    const method = formData.get("method") as string;
    const notes = formData.get("notes") as string;

    const amount = parseFloat(amountStr);

    if (!studentId || isNaN(amount) || amount <= 0) {
        return { success: false, error: "Datos del adelanto inválidos" };
    }

    try {
        // Acredita saldo a favor: sin el instituto, un admin podía cargarle
        // plata a un alumno de otro instituto mandando su ID.
        const student = await prisma.student.findFirst({
            where: { id: studentId, instituteId: user.instituteId },
            select: { name: true }
        });

        if (!student) return { success: false, error: "Alumno no encontrado" };

        await prisma.$transaction(async (tx) => {
            // 1. Crear el registro en MiscellaneousIncome para tener trazabilidad
            const income = await tx.miscellaneousIncome.create({
                data: {
                    description: notes || "Adelanto de Pago - Saldo a Favor",
                    amount,
                    category: "ADELANTO",
                    method: method || "EFECTIVO",
                    date: instituteToday(),
                    instituteId: user.instituteId as string,
                    studentId: studentId,
                    status: "VALID"
                }
            });

            // 2. Crear transacción en el libro mayor
            await tx.transaction.create({
                data: {
                    instituteId: user.instituteId as string,
                    amount: amount,
                    type: "MISC_INCOME",
                    method: income.method,
                    date: instituteToday(),
                    description: `Adelanto - ${student.name}`,
                    miscIncomeId: income.id,
                    operatorId: user.id
                }
            });

            // 3. Incrementar el crédito del alumno
            await tx.student.update({
                where: { id: studentId },
                data: { creditBalance: { increment: amount } }
            });
        });

        revalidatePath("/payments");
        revalidatePath("/students");
        return { success: true };
    } catch (e) {
        await reportError(e, { action: "cobros.registrar-adelanto" });
        return { success: false, error: "Error al registrar el adelanto" };
    }
}

/**
 * Paga una cuota con el saldo a favor del alumno: todo lo que tenga, hasta lo que
 * falta de la cuota.
 *
 * **Cuánto se aplica lo decide el servidor**, con el saldo y la deuda de este
 * momento. Antes lo mandaba la pantalla, calculado con lo que había leído al elegir
 * al alumno: si el saldo había crecido se aplicaba de menos, y si había bajado se
 * rechazaba entero (BUG-11). Devuelve cuánto aplicó y cuánto falta, que es lo que la
 * pantalla dice y con lo que sigue cobrando el resto (FIN-27).
 */
export async function applyCreditToFeeAction(feeId: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" } as const;

    try {
        const result = await prisma.$transaction(async (tx) => {
            await lockFee(tx, feeId);

            const fee = await tx.fee.findFirst({
                where: { id: feeId, instituteId: user.instituteId },
                include: { student: { select: { creditBalance: true } }, outing: { select: { name: true } } }
            });

            if (!fee) return { success: false, error: "Cuota no encontrada" } as const;
            // Una anulada tiene `paidAmount` en 0 y pasaría el control de abajo como
            // si se debiera entera (FIN-33).
            if (fee.status === "CANCELLED") return { success: false, error: "La cuota está anulada." } as const;

            const remainingDebt = fee.originalAmount - fee.paidAmount;

            // Con la cuota bloqueada este valor ya es confiable, así que se puede
            // rechazar el caso sin sentido en vez de aplicar un importe negativo.
            if (remainingDebt <= 0) return { success: false, error: "La cuota no tiene deuda pendiente" } as const;

            if (fee.student.creditBalance <= TOLERANCE) return { success: false, error: "El alumno ya no tiene saldo a favor." } as const;

            const actualApplication = Math.min(fee.student.creditBalance, remainingDebt);

            // 1. Descontar del saldo del alumno
            // El saldo se descuenta con la condición en el `where`: antes se leía, se
            // validaba y después se descontaba, así que dos aplicaciones simultáneas
            // pasaban las dos el control y el balance quedaba negativo.
            const debited = await tx.student.updateMany({
                where: { id: fee.studentId, creditBalance: { gte: actualApplication } },
                data: { creditBalance: { decrement: actualApplication } }
            });

            if (debited.count === 0) return { success: false, error: "El saldo a favor cambió recién. Probá de nuevo." } as const;

            // 2. Crear registro de pago (virtualmente es un pago con método 'SALDO')
            const payment = await tx.payment.create({
                data: {
                    feeId,
                    amount: actualApplication,
                    method: "SALDO",
                    notes: "Pago con saldo a favor",
                    date: new Date()
                }
            });

            // 3. Crear transacción en libro mayor (es un ajuste de balance interno, suma 0 neto a la caja real)
            // Pero lo registramos como ADJUSTMENT para trazabilidad
            await tx.transaction.create({
                data: {
                    instituteId: user.instituteId as string,
                    amount: 0, // No entra dinero real a la caja hoy, ya entró antes
                    type: "ADJUSTMENT",
                    method: "SALDO",
                    date: instituteToday(),
                    // `formatFeeLabel` y no `${fee.month}/${fee.year}`: el mes de una
                    // matrícula es fijo y no significa nada (FIN-12), así que armado
                    // a mano el asiento decía "Cuota 0/2026".
                    description: `Aplicación de Saldo a Favor - ${formatFeeLabel(fee.type, fee.month, fee.year, fee.outing?.name)}`,
                    paymentId: payment.id,
                    operatorId: user.id
                }
            });

            // 4. Actualizar estado de la cuota
            // (el saldo del alumno ya se descontó arriba, junto con su control)
            const newTotalPaid = fee.paidAmount + actualApplication;
            const newStatus = newTotalPaid >= fee.originalAmount - TOLERANCE ? "PAID" : "PARTIAL";

            await tx.fee.update({
                where: { id: feeId },
                data: {
                    paidAmount: newTotalPaid,
                    status: newStatus,
                    datePaid: newStatus === "PAID" ? new Date() : fee.datePaid
                }
            });

            return {
                success: true,
                applied: actualApplication,
                remaining: newStatus === "PAID" ? 0 : fee.originalAmount - newTotalPaid
            } as const;
        }, COLLECTION_TX_OPTIONS);

        if (!result.success) return result;

        revalidatePath("/payments");
        revalidatePath("/payments/debtors");
        revalidatePath("/students");
        return result;
    } catch (e) {
        await reportError(e, { action: "cobros.aplicar-saldo" });
        return { success: false, error: "Error al aplicar el saldo a favor" } as const;
    }
}

// El recibo se mudó a `receiptActions.ts`. No es una acción de caja: la piden
// también el tutor y el alumno, que no pasan por `getAuthAndInstitute()` y no
// tienen que empezar a pasar. Ver BUG-16.
