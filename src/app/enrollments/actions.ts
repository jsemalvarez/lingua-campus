"use server";

import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { INSTITUTE_ADMINS, INSTITUTE_STAFF, requireRole } from "@/lib/authz";
import { EXAM_FEE_MONTH } from "@/lib/utils";
import { finalExamLessonWrites, syncFinalExamLesson } from "@/lib/feeDue";
import { instituteMonth } from "@/lib/dates";
import { DRAFT } from "@/lib/courseDraft";
import { chargeOnEnroll } from "@/lib/enrollmentFees";
import { reportError, userMessageFor } from "@/lib/errors/report";
import { lockedFee, markRestored, repriceFee } from "@/lib/feeCorrections";
import { STUDENT_STATUS } from "@/lib/studentStatus";

export async function createEnrollmentAction(formData: FormData) {
    const user = await requireRole(INSTITUTE_STAFF);
    if (!user) return { success: false, error: "Sin permisos" };

    const studentId = formData.get("studentId") as string;
    const courseId = formData.get("courseId") as string;

    if (!studentId || !courseId) {
        return { success: false, error: "Debe seleccionar un alumno y un curso" };
    }

    try {
        // **Sólo un alumno activo se inscribe, y sólo en un curso que se dicta**
        // (BUG-08, parte 2). La pantalla lista sólo activos y cursos activos, pero
        // eso no alcanza: una pestaña vieja manda a alguien que entretanto se
        // archivó, y cualquier camino nuevo —inscribir desde Pre-inscriptos, digamos—
        // heredaría el hueco. Los generadores no le facturan al que no es activo
        // (FIN-22): inscripto así, ocupa lugar en el curso sin que se le cobre nada
        // y nadie se entera. Vale también para reactivar una inscripción cerrada.
        const [student, course] = await Promise.all([
            prisma.student.findUnique({ where: { id: studentId }, select: { instituteId: true, status: true } }),
            prisma.course.findUnique({ where: { id: courseId }, select: { instituteId: true, status: true } }),
        ]);

        if (!student || student.instituteId !== user.instituteId || student.status === STUDENT_STATUS.DELETED) {
            return { success: false, error: "No se encontró el alumno." };
        }
        if (student.status === STUDENT_STATUS.PRE_INSCRIBED) {
            return { success: false, error: "Todavía es preinscripto. Activalo primero desde Pre-inscriptos para poder inscribirlo." };
        }
        if (student.status === STUDENT_STATUS.ARCHIVED) {
            return { success: false, error: "Está archivado. Restauralo desde Archivados para poder inscribirlo." };
        }
        if (student.status !== STUDENT_STATUS.ACTIVE) {
            return { success: false, error: "Sólo se inscribe a un alumno activo." };
        }
        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "No se encontró el curso." };
        }
        if (course.status === DRAFT) {
            return { success: false, error: "Ese curso todavía está en borrador. Sumá al alumno desde el borrador." };
        }
        if (course.status !== "ACTIVE") {
            return { success: false, error: "Ese curso ya está finalizado. Elegí uno que se esté dictando." };
        }

        // Validación extra: Verificar si ya existe esta inscripción concreta en el mundo real
        const existing = await prisma.enrollment.findUnique({
            where: { studentId_courseId: { studentId, courseId } }
        });

        if (existing && existing.status === "ACTIVE") {
            return { success: false, error: "El estudiante ya se encuentra inscripto en este curso" };
        }

        // Si existe pero está cerrada, se **reactiva** en vez de crear otra.
        //
        // Hace falta desde FIN-23: antes, sacar a un alumno de un curso borraba la
        // fila, así que volver a inscribirlo era crear una nueva y el índice único
        // `[studentId, courseId]` nunca se cruzaba. Ahora la inscripción se conserva,
        // y sin esto el alumno que dejó un curso no podría volver nunca a ese curso.
        //
        // Reactivar es además lo correcto y no un rodeo: mismo alumno y mismo curso
        // es la misma inscripción, y así se queda con sus cuotas, su precio propio y
        // su modalidad de cobro en lugar de empezar de cero.
        const enrollment = existing
            ? await prisma.enrollment.update({
                where: { id: existing.id },
                data: { status: "ACTIVE" },
                include: { course: true }
            })
            : await prisma.enrollment.create({
                data: {
                    studentId,
                    courseId,
                    status: "ACTIVE",
                },
                include: {
                    course: true
                }
            });

        // La matrícula —atar la anticipada o emitir la del curso— y la cuota del mes en
        // curso. La regla vive en `enrollmentFees.ts`: es la misma que usa publicar un
        // borrador y sumar alumnos a un curso publicado (FEAT-40).
        const { monthly } = await chargeOnEnroll(prisma, enrollment.course, [enrollment]);

        // Revalidamos las pantallas afectadas
        revalidatePath(`/courses/${courseId}`);
        revalidatePath("/courses");
        revalidatePath("/students");
        revalidatePath("/payments");
        return {
            success: true,
            // Para que la pantalla diga qué se le emitió: quien inscribe es quien
            // después cobra, y tiene que saber que ese mes ya está en la cuenta.
            monthlyFee: monthly.fees.length > 0
                ? { month: monthly.month, year: monthly.year, amount: monthly.fees[0].originalAmount }
                : null
        };
    } catch (e: any) {
        // Error de Prisma si falla la constraint única u otro
        return { success: false, error: "Error al inscribir al estudiante. Verifica su estado." };
    }
}

export async function toggleExamRegistrationAction(enrollmentId: string, takesExam: boolean) {
    // Emite o saca una cuota: es de Dirección y secretaría, como en la pantalla.
    const user = await requireRole(INSTITUTE_ADMINS);
    if (!user) return { success: false, error: "Sin permisos" };

    try {
        const enrollment = await prisma.enrollment.findUnique({
            where: { id: enrollmentId },
            include: { course: true }
        });

        if (!enrollment || enrollment.course.instituteId !== user.instituteId) {
            return { success: false, error: "Inscripción no encontrada" };
        }

        const currentYear = instituteMonth().year;

        const { paidFeeId } = await prisma.$transaction((tx) =>
            applyExamRegistration(tx, enrollment, enrollment.course, takesExam, currentYear, user.instituteId as string, user.userId)
        );
        // Ya pagó algo del examen: no se apaga en silencio dejando la cuota puesta, como
        // antes. La ficha abre la ventana de corregir, que dice adónde va la plata (FIN-40).
        if (paidFeeId) return { success: false, paidFeeId } as const;

        revalidatePath(`/students/${enrollment.studentId}`);
        revalidatePath(`/courses/${enrollment.courseId}`);
        return { success: true } as const;
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "Error al registrar para examen", { action: "matriculas.examen-de-un-alumno" }) } as const;
    }
}

/**
 * Carga el examen final para todo el curso de una vez.
 *
 * Rinden casi todos, así que la pantalla arranca con todos tildados y la
 * secretaria destilda a los que no rinden; antes era entrar a la ficha de cada
 * alumno y prender el interruptor. `takingEnrollmentIds` son los que rinden: el
 * resto de las inscripciones activas queda sin examen. Cada alumno pasa por la
 * misma regla que el interruptor de su ficha, que sigue sirviendo para los casos
 * sueltos.
 *
 * Va en sentencias masivas, no en un bucle por alumno dentro de una transacción
 * interactiva: así estaba y falló en producción con Children 4 L-M, 12 alumnos,
 * el mismo umbral de tamaño que tiró la publicación de boletines (BUG-23 y
 * BUG-25). Las lecturas van antes y las escrituras en un solo lote, así que
 * la cantidad de sentencias no depende del tamaño del curso.
 *
 * Con la cuota del examen ya tocada a mano no decide por su cuenta (FIN-40):
 * - **Al que ya pagó algo no lo saca.** Devuelve quiénes son (`kept`), y se resuelve
 *   desde su ficha, donde se ve adónde va lo pagado.
 * - **Al que rinde y le borraron la cuota no se la vuelve a emitir**, como la cuota del
 *   mes (FIN-29): se borró con un motivo, y se repone desde «Correcciones».
 */
export async function setCourseExamRegistrationsAction(courseId: string, takingEnrollmentIds: string[]) {
    // Emite o saca una cuota: es de Dirección y secretaría, como en la pantalla.
    const user = await requireRole(INSTITUTE_ADMINS);
    if (!user) return { success: false, error: "Sin permisos" };

    try {
        const course = await prisma.course.findUnique({
            where: { id: courseId },
            include: { enrollments: { where: { status: "ACTIVE" }, include: { student: { select: { name: true } } } } }
        });

        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "Curso no encontrado" };
        }

        const taking = new Set(takingEnrollmentIds);
        const currentYear = instituteMonth().year;
        const takers = course.enrollments.filter((e) => taking.has(e.id));
        // El que no rinde y nunca rindió no tiene nada que deshacer.
        const leavers = course.enrollments.filter((e) => !taking.has(e.id) && e.takesExam);
        const takerIds = takers.map((e) => e.id);
        const everyoneIds = [...takers, ...leavers].map((e) => e.id);

        // El derecho de examen es uno por año: se busca por inscripción y año,
        // ignorando el mes, igual que `applyExamRegistration`.
        const [examFees, deletions, lessonWrites] = await Promise.all([
            prisma.fee.findMany({
                where: { enrollmentId: { in: everyoneIds }, type: "EXAM", year: currentYear },
                select: { id: true, enrollmentId: true, status: true, payments: { where: { status: "VALID" }, select: { id: true } } }
            }),
            prisma.feeDeletion.findMany({
                where: { enrollmentId: { in: takerIds }, type: "EXAM", year: currentYear, restoredAt: null },
                select: { enrollmentId: true }
            }),
            takers.length > 0 ? finalExamLessonWrites(prisma, courseId, course.examDate) : Promise.resolve([]),
        ]);

        const feeOf = new Map(examFees.map((f) => [f.enrollmentId, f]));
        const erased = new Set(deletions.map((d) => d.enrollmentId));

        const hasPaid = (id: string) => {
            const fee = feeOf.get(id);
            return !!fee && fee.status !== "CANCELLED" && fee.payments.length > 0;
        };
        const kept = leavers.filter((e) => hasPaid(e.id));
        const leaverIds = leavers.filter((e) => !hasPaid(e.id)).map((e) => e.id);

        const priceOf = (e: (typeof takers)[number]) => e.customExamPrice ?? course.examPrice;
        // Al que se vuelve a anotar y tenía la cuota anulada, se le levanta la misma: la
        // restricción única no deja emitir otra.
        const toRevive = takers.filter((e) => !e.takesExam && feeOf.get(e.id)?.status === "CANCELLED" && priceOf(e) > 0);

        const newFees = takers.flatMap((e) => {
            const price = priceOf(e);
            if (price <= 0 || feeOf.has(e.id)) return [];
            if (e.takesExam && erased.has(e.id)) return [];
            return [{
                studentId: e.studentId,
                enrollmentId: e.id,
                type: "EXAM" as const,
                originalAmount: price,
                paidAmount: 0,
                status: "PENDING" as const,
                month: EXAM_FEE_MONTH,
                year: currentYear,
                instituteId: user.instituteId as string
            }];
        });

        const [, , created] = await prisma.$transaction([
            prisma.enrollment.updateMany({ where: { id: { in: takerIds } }, data: { takesExam: true } }),
            prisma.enrollment.updateMany({ where: { id: { in: leaverIds } }, data: { takesExam: false } }),
            // `skipDuplicates` cubre el doble clic: la restricción única ya
            // dice "uno por inscripción y año" desde FIN-17.
            prisma.fee.createMany({ data: newFees, skipDuplicates: true }),
            // Se saca la cuota sólo si está impaga. La condición va en la
            // sentencia y no en una lectura previa, por si entró un pago en el
            // medio. La que tiene pagos anulados no se puede borrar: se anula.
            prisma.fee.deleteMany({
                where: { enrollmentId: { in: leaverIds }, type: "EXAM", year: currentYear, paidAmount: 0, status: "PENDING", payments: { none: {} } }
            }),
            prisma.fee.updateMany({
                where: { enrollmentId: { in: leaverIds }, type: "EXAM", year: currentYear, status: "PENDING", payments: { some: {}, none: { status: "VALID" } } },
                data: { status: "CANCELLED" }
            }),
            // El que vuelve a rendir y tenía la cuota borrada: el registro dice que volvió.
            prisma.feeDeletion.updateMany({
                where: { enrollmentId: { in: newFees.map((f) => f.enrollmentId) }, type: "EXAM", year: currentYear, restoredAt: null },
                data: { restoredAt: new Date(), restoredById: user.userId }
            }),
            ...lessonWrites,
        ]);

        // Casi nunca hay ninguno, y si lo hay es uno o dos: van de a uno porque mueven saldo.
        const notRevived: string[] = [];
        for (const e of toRevive) {
            try {
                await prisma.$transaction(async (tx) => {
                    await applyExamRegistration(tx, e, course, true, currentYear, user.instituteId as string, user.userId);
                });
            } catch (error) {
                notRevived.push(await userMessageFor(error, `No se le pudo volver a cargar el examen a ${e.student.name.trim()}.`, { action: "matriculas.cargar-examen-final", context: { courseId } }));
            }
        }

        revalidatePath(`/courses/${courseId}`);
        revalidatePath("/students/[id]", "page");
        revalidatePath("/payments");
        return {
            success: true,
            registered: takers.length,
            feesCreated: (created as Prisma.BatchPayload).count,
            kept: kept.map((e) => e.student.name.trim()),
            notRevived
        };
    } catch (e: any) {
        // El detalle queda en el log de Vercel; antes se perdía y no había cómo
        // saber por qué había fallado.
        await reportError(e, { action: "matriculas.cargar-examen-final", context: { courseId } });
        return { success: false, error: "Error al cargar el examen final del curso" };
    }
}

/**
 * Deja una inscripción rindiendo o sin rendir el examen final del año, con su
 * cuota y la clase de examen del curso.
 *
 * Si se lo quiere sacar y ya pagó algo, no cambia nada y devuelve esa cuota
 * (`paidFeeId`): quien llama decide qué hacer con la plata.
 */
async function applyExamRegistration(
    tx: Prisma.TransactionClient,
    enrollment: { id: string; studentId: string; courseId: string; customExamPrice: number | null },
    course: { examPrice: number; examDate: Date | null },
    takesExam: boolean,
    currentYear: number,
    instituteId: string,
    userId: string
): Promise<{ paidFeeId: string | null }> {
    const existingFee = await tx.fee.findFirst({
        where: { studentId: enrollment.studentId, enrollmentId: enrollment.id, type: "EXAM", year: currentYear },
        select: { id: true, status: true, payments: { select: { status: true } } }
    });

    if (!takesExam && existingFee && existingFee.status !== "CANCELLED" && existingFee.payments.some((p) => p.status === "VALID")) {
        return { paidFeeId: existingFee.id };
    }

    await tx.enrollment.update({
        where: { id: enrollment.id },
        data: { takesExam }
    });

    if (takesExam) {
        const finalExamPrice = enrollment.customExamPrice !== null
            ? enrollment.customExamPrice
            : course.examPrice;

        if (finalExamPrice > 0) {
            // El chequeo previo busca por inscripción y año, **ignorando el
            // mes**, que es lo correcto: el derecho de examen es uno por año.
            // Hasta FIN-17 esa regla vivía sólo acá —la restricción única
            // incluye el mes, y la cuota se guardaba con el mes en que se
            // tocaba el interruptor, así que dos meses distintos no chocaban—.
            // Con `EXAM_FEE_MONTH` la base dice lo mismo que esta consulta.
            if (!existingFee) {
                await tx.fee.create({
                    data: {
                        studentId: enrollment.studentId,
                        enrollmentId: enrollment.id,
                        type: "EXAM",
                        originalAmount: finalExamPrice,
                        paidAmount: 0,
                        status: "PENDING",
                        month: EXAM_FEE_MONTH,
                        year: currentYear,
                        instituteId
                    }
                });
            } else if (existingFee.status === "CANCELLED") {
                // Se lo habían sacado y vuelve a rendir. La fila ocupa el año, así que se
                // levanta la misma, con el precio de hoy. Lo que había pagado está en su
                // saldo a favor y vuelve a la cuota (FIN-40).
                await repriceFee(tx, await lockedFee(tx, existingFee.id), finalExamPrice);
            }
            await markRestored(tx, { enrollmentId: enrollment.id, type: "EXAM", year: currentYear, month: EXAM_FEE_MONTH }, userId);
        }

        // La clase del examen final, en la fecha del examen. Sin fecha todavía no
        // va: aparece cuando se carga en el curso (`updateCourseAction`).
        await syncFinalExamLesson(tx, enrollment.courseId, course.examDate);
    } else {
        // Se saca la cuota, que está impaga: el que pagó algo salió arriba. Con pagos
        // anulados no se puede borrar, porque la nombran: se anula (FIN-33).
        if (existingFee && existingFee.status !== "CANCELLED") {
            if (existingFee.payments.length > 0) {
                await tx.fee.update({ where: { id: existingFee.id }, data: { status: "CANCELLED", paidAmount: 0, datePaid: null } });
            } else {
                await tx.fee.delete({ where: { id: existingFee.id } });
            }
        }
    }

    return { paidFeeId: null };
}
