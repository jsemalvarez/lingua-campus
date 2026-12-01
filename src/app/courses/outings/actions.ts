"use server";

import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/authz";
import { dayFromKey } from "@/lib/dates";
import { formatCurrency } from "@/lib/utils";
import { collectedOf, creditGivenBy, feeAtPrice } from "@/lib/outings";
import { STUDENT_STATUS } from "@/lib/studentStatus";
import { userMessageFor } from "@/lib/errors/report";
import { UserError } from "@/lib/errors/userError";

/**
 * Las salidas son plata que entra: de Dirección y de secretaría, como el cobro
 * (SEC-03). Ninguna de estas acciones saca plata de la caja: lo que se devuelve
 * va al saldo a favor.
 */
async function getAuthAndInstitute() {
    const auth = await requireRole(["ADMIN", "SECRETARY"]);
    if (!auth) return null;
    return { id: auth.userId, instituteId: auth.instituteId as string };
}

/** Mismo lock y mismo orden que el cobro (`payments/actions.ts`): Fee primero. */
function lockFee(tx: Prisma.TransactionClient, feeId: string) {
    return tx.$queryRaw`SELECT id FROM "Fee" WHERE id = ${feeId} FOR UPDATE`;
}

const TX_OPTIONS = { maxWait: 3000, timeout: 15000 };
const NAME_MAX = 120;
const DESCRIPTION_MAX = 1000;
const REASON_MAX = 200;

type OutingInput = { name: string; dateKey: string; price: number; description?: string | null };

function cleanInput(input: OutingInput) {
    const name = (input.name ?? "").trim();
    const description = (input.description ?? "").trim();
    if (!name) throw new UserError("Escribí el nombre de la salida.");
    if (name.length > NAME_MAX) throw new UserError(`El nombre no puede pasar de ${NAME_MAX} caracteres.`);
    if (description.length > DESCRIPTION_MAX) throw new UserError(`La descripción no puede pasar de ${DESCRIPTION_MAX} caracteres.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateKey ?? "")) throw new UserError("Elegí la fecha de la salida.");
    if (!Number.isFinite(input.price) || input.price <= 0) throw new UserError("El precio tiene que ser mayor a $0.");
    return { name, description: description || null, date: dayFromKey(input.dateKey), price: input.price };
}

function revalidateOuting(outingId?: string) {
    revalidatePath("/courses/outings");
    if (outingId) revalidatePath(`/courses/outings/${outingId}`);
    revalidatePath("/payments");
    revalidatePath("/payments/debtors");
    revalidatePath("/students");
}

/**
 * Le saca al alumno saldo a favor que le había dado la cuota de la salida, cuando
 * el precio vuelve a subir. Si ya lo usó, no alcanza: se traba, como al anular un
 * pago (`takeBackCredit`), en vez de dejar el saldo en negativo.
 */
async function takeBackCredit(tx: Prisma.TransactionClient, student: { id: string; name: string }, amount: number) {
    const updated = await tx.student.updateMany({
        where: { id: student.id, creditBalance: { gte: amount - 0.005 } },
        data: { creditBalance: { increment: -amount } }
    });
    if (updated.count > 0) return;
    throw new UserError(
        `No se puede: a ${student.name} habría que descontarle $${formatCurrency(amount)} de saldo a favor ` +
        `que ya usó. Anulá primero, desde su ficha, el pago hecho con ese saldo.`
    );
}

/**
 * Lleva la cuota de la salida a un importe nuevo —el precio, o lo que se cobra
 * igual—, con la regla de `feeAtPrice`: lo pagado de más va al saldo, lo de menos
 * queda debiendo. Toma el lock de la cuota y lee los pagos adentro.
 */
async function repriceFee(
    tx: Prisma.TransactionClient,
    feeId: string,
    price: number,
    extra: Prisma.FeeUpdateInput = {}
) {
    await lockFee(tx, feeId);
    const fee = await tx.fee.findUnique({
        where: { id: feeId },
        include: {
            payments: { where: { status: "VALID" }, select: { amount: true, discount: true, surcharge: true } },
            student: { select: { id: true, name: true } }
        }
    });
    if (!fee) throw new UserError("Cuota no encontrada");

    const collected = collectedOf(fee.payments);
    const after = feeAtPrice(collected, price);
    const creditDelta = after.credit - creditGivenBy(collected, fee.originalAmount);

    if (creditDelta > 0.005) {
        await tx.student.update({ where: { id: fee.studentId }, data: { creditBalance: { increment: creditDelta } } });
    } else if (creditDelta < -0.005) {
        await takeBackCredit(tx, fee.student, -creditDelta);
    }

    await tx.fee.update({
        where: { id: feeId },
        data: {
            originalAmount: after.originalAmount,
            paidAmount: after.paidAmount,
            status: after.status,
            datePaid: after.status === "PAID" ? (fee.datePaid ?? new Date()) : null,
            ...extra
        }
    });
    return after;
}

export async function createOutingAction(input: OutingInput) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" } as const;

    try {
        const data = cleanInput(input);
        const outing = await prisma.outing.create({
            data: { ...data, instituteId: user.instituteId, createdById: user.id }
        });
        revalidateOuting();
        return { success: true, id: outing.id } as const;
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo crear la salida. Probá de nuevo en un momento.", { action: "salidas.crear" }) } as const;
    }
}

/**
 * Edita la salida. **Si cambia el precio, cambia para todos los que van** (decidido
 * el 01/12): a cada uno la cuota le pasa al precio nuevo, con la regla de siempre.
 * Los que no asisten no cambian: lo suyo ya se decidió al sacarlos. Si cambia la
 * fecha, se corre el vencimiento de todas las cuotas.
 */
export async function updateOutingAction(outingId: string, input: OutingInput) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" } as const;

    try {
        const data = cleanInput(input);
        await prisma.$transaction(async (tx) => {
            const outing = await tx.outing.findFirst({ where: { id: outingId, instituteId: user.instituteId } });
            if (!outing) throw new UserError("Salida no encontrada");

            await tx.outing.update({ where: { id: outingId }, data });

            const dateChanged = outing.date.getTime() !== data.date.getTime();
            const priceChanged = Math.abs(outing.price - data.price) > 0.005;
            if (!dateChanged && !priceChanged) return;

            const fees = await tx.fee.findMany({
                where: { outingId, type: "OUTING" },
                select: { id: true, studentId: true },
                orderBy: { id: "asc" }
            });
            const absent = new Set(
                (await tx.outingParticipant.findMany({
                    where: { outingId, absentAt: { not: null } },
                    select: { studentId: true }
                })).map((p) => p.studentId)
            );
            const dateData = dateChanged ? { dueDate: data.date, year: data.date.getUTCFullYear() } : {};

            for (const fee of fees) {
                if (priceChanged && !absent.has(fee.studentId)) {
                    await repriceFee(tx, fee.id, data.price, dateData);
                } else if (dateChanged) {
                    await tx.fee.update({ where: { id: fee.id }, data: dateData });
                }
            }
        }, TX_OPTIONS);

        revalidateOuting(outingId);
        return { success: true } as const;
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo guardar la salida. Probá de nuevo en un momento.", { action: "salidas.editar" }) } as const;
    }
}

/**
 * Suma alumnos a la salida: a cada uno, su cuota por el precio, que vence el día
 * de la salida. El que ya está —vaya o no— se saltea: la única de la base lo
 * impediría igual.
 */
export async function addOutingParticipantsAction(outingId: string, studentIds: string[]) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" } as const;

    try {
        const ids = [...new Set(studentIds)].filter(Boolean);
        if (ids.length === 0) throw new UserError("Elegí a quién sumar.");

        const added = await prisma.$transaction(async (tx) => {
            const outing = await tx.outing.findFirst({ where: { id: outingId, instituteId: user.instituteId } });
            if (!outing) throw new UserError("Salida no encontrada");

            const [students, existing] = await Promise.all([
                tx.student.findMany({
                    where: { id: { in: ids }, instituteId: user.instituteId, status: STUDENT_STATUS.ACTIVE },
                    select: { id: true }
                }),
                tx.outingParticipant.findMany({ where: { outingId, studentId: { in: ids } }, select: { studentId: true } })
            ]);
            if (students.length !== ids.length) {
                throw new UserError("Sólo se pueden sumar alumnos activos del instituto.");
            }
            const already = new Set(existing.map((p) => p.studentId));
            const toAdd = ids.filter((id) => !already.has(id));

            for (const studentId of toAdd) {
                await tx.outingParticipant.create({ data: { outingId, studentId } });
                await tx.fee.create({
                    data: {
                        studentId,
                        instituteId: user.instituteId,
                        type: "OUTING",
                        outingId,
                        originalAmount: outing.price,
                        year: outing.date.getUTCFullYear(),
                        month: 0,
                        dueDate: outing.date
                    }
                });
            }
            return toAdd.length;
        }, TX_OPTIONS);

        revalidateOuting(outingId);
        return { success: true, added } as const;
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudieron sumar los alumnos. Probá de nuevo en un momento.", { action: "salidas.sumar" }) } as const;
    }
}

/**
 * Saca a alguien de la salida. **Cuánto se le cobra igual lo decide Dirección en
 * cada caso** (decidido el 30/11): puede ser el transporte, que no se recupera, o
 * nada. La cuota queda en ese monto: lo pagado de más va al saldo a favor, lo de
 * menos queda debiendo. En $ 0 y sin pagos, la cuota se borra con su foto en
 * `FeeDeletion`, como al borrar una cuota impaga.
 *
 * El alumno queda en la salida como «Sin asistir», con el motivo: la fila no se
 * borra.
 */
export async function removeOutingParticipantAction(outingId: string, studentId: string, charge: number, reason: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" } as const;

    try {
        const cleanReason = (reason ?? "").trim();
        if (!cleanReason) throw new UserError("Escribí el motivo.");
        if (cleanReason.length > REASON_MAX) throw new UserError(`El motivo no puede pasar de ${REASON_MAX} caracteres.`);
        if (!Number.isFinite(charge) || charge < 0) throw new UserError("Lo que se cobra igual no puede ser negativo.");

        await prisma.$transaction(async (tx) => {
            const outing = await tx.outing.findFirst({ where: { id: outingId, instituteId: user.instituteId } });
            if (!outing) throw new UserError("Salida no encontrada");
            if (charge > outing.price + 0.005) {
                throw new UserError(`No puede pasar de $${formatCurrency(outing.price)}, el precio de la salida.`);
            }

            const participant = await tx.outingParticipant.findUnique({
                where: { outingId_studentId: { outingId, studentId } }
            });
            if (!participant) throw new UserError("Ese alumno no está en la salida.");
            if (participant.absentAt) throw new UserError("Ese alumno ya figura como sin asistir.");

            const fee = await tx.fee.findUnique({
                where: { outingId_studentId: { outingId, studentId } },
                include: {
                    payments: { select: { status: true } },
                    student: { select: { name: true } }
                }
            });

            if (fee) {
                const hasValidPayments = fee.payments.some((p) => p.status === "VALID");
                if (charge <= 0.005 && !hasValidPayments) {
                    // Nada que cobrar ni pagado: la cuota se va, como en `deleteFeeAction`.
                    // Con pagos anulados no se puede borrar —los nombran—: se anula.
                    await lockFee(tx, fee.id);
                    if (fee.payments.length > 0) {
                        await tx.fee.update({ where: { id: fee.id }, data: { status: "CANCELLED" } });
                    } else {
                        await tx.fee.delete({ where: { id: fee.id } });
                    }
                    await tx.feeDeletion.create({
                        data: {
                            instituteId: user.instituteId,
                            studentId,
                            studentName: fee.student.name,
                            type: fee.type,
                            year: fee.year,
                            month: fee.month,
                            amount: fee.originalAmount,
                            // La salida no tiene curso: va su nombre, que es como se nombra la cuota.
                            courseName: outing.name,
                            reason: `No asiste a la salida: ${cleanReason}`,
                            deletedById: user.id
                        }
                    });
                } else {
                    await repriceFee(tx, fee.id, charge);
                }
            }

            await tx.outingParticipant.update({
                where: { id: participant.id },
                data: { absentAt: new Date(), absentReason: cleanReason, absentById: user.id, absentCharge: charge }
            });
        }, TX_OPTIONS);

        revalidateOuting(outingId);
        return { success: true } as const;
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo sacar al alumno de la salida. Probá de nuevo en un momento.", { action: "salidas.sacar" }) } as const;
    }
}
