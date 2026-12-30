"use server";

import prisma from "@/lib/prisma";
import { Prisma, type FeeDeletion } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/authz";
import { formatFeeLabel } from "@/lib/utils";
import { amountCorrection, collectedOf, creditGivenByFee, feeWithAmount, TOLERANCE, type FeeMoney } from "@/lib/feeAmount";
import { cleanReason, courseNameOf, feeWithMoney, lockedFee, removeFee, repriceFee, reviveFee, type LockedFee } from "@/lib/feeCorrections";
import { STUDENT_STATUS } from "@/lib/studentStatus";
import { uniqueViolationFields, userMessageFor } from "@/lib/errors/report";
import { UserError } from "@/lib/errors/userError";

/**
 * Corregir lo que vale una cuota (FIN-40), borrarla y reponerla (FEAT-26).
 *
 * **La regla, decidida el 17/12/2026: depende de qué está mal.** Si es lo que vale la
 * cuota, se corrige acá, tenga o no pagos, y los pagos no se tocan. Si es el cobro
 * —otro importe, otro alumno—, se anula el pago (`voidPaymentAction`).
 *
 * Antes, con algo pagado, el lápiz y el tacho de Deudores desaparecían sin explicar
 * por qué, y cuando andaban el cambio de monto no dejaba rastro.
 */

/** Corregir y borrar son de Dirección y de secretaría, como el cobro (SEC-03). */
async function getCollector() {
    const auth = await requireRole(["ADMIN", "SECRETARY"]);
    return auth ? { id: auth.userId, instituteId: auth.instituteId as string } : null;
}

const TX_OPTIONS = { maxWait: 3000, timeout: 8000 };

/** Lo que la ventana mostró. Si al grabar ya no es así, se avisa en vez de grabar otra cosa. */
export type SeenFee = { originalAmount: number; cash: number };

export type FeeToCorrect = FeeMoney & {
    id: string;
    label: string;
    studentName: string;
    courseName: string | null;
};

/** La cuota de este instituto, o un error que se puede leer. La de una salida no se corrige acá. */
function assertCorrectable({ fee }: LockedFee, instituteId: string) {
    if (fee.instituteId !== instituteId) throw new UserError("Cuota no encontrada");
    if (fee.type === "OUTING") throw new UserError("El precio de una salida se cambia desde la salida, para todos los que van.");
    if (fee.status === "CANCELLED") throw new UserError("La cuota ya está borrada.");
}

function assertSame({ fee, collected }: LockedFee, seen: SeenFee) {
    const same = Math.abs(fee.originalAmount - seen.originalAmount) <= TOLERANCE && Math.abs(collected.cash - seen.cash) <= TOLERANCE;
    if (!same) throw new UserError("La cuota cambió mientras la mirabas. Cerrá la ventana y abrila de nuevo.");
}

function revalidateFees() {
    revalidatePath("/payments");
    revalidatePath("/payments/debtors");
    revalidatePath("/payments/exam");
    revalidatePath("/payments/corrections");
    revalidatePath("/students");
    revalidatePath("/students/[id]", "page");
}

/** Los datos de la cuota para la ventana, la misma en Cobros, Deudores, Movimientos y el examen. */
export async function getFeeToCorrectAction(feeId: string) {
    const user = await getCollector();
    if (!user) return { success: false, error: "No autorizado" } as const;

    try {
        const found = await feeWithMoney(prisma, feeId);
        assertCorrectable(found, user.instituteId);
        const { fee, collected } = found;
        const data: FeeToCorrect = {
            id: fee.id,
            label: formatFeeLabel(fee.type, fee.month, fee.year),
            studentName: fee.student.name.trim(),
            courseName: courseNameOf(fee),
            originalAmount: fee.originalAmount,
            ...collected
        };
        return { success: true, fee: data } as const;
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo abrir la cuota. Probá de nuevo en un momento.", { action: "cuotas.abrir-correccion" }) } as const;
    }
}

/**
 * Cambia lo que vale la cuota, tenga o no pagos. Lo pagado de más va al saldo a favor,
 * lo de menos queda debiendo, y el cambio queda en `FeeAmountChange`.
 */
export async function changeFeeAmountAction(feeId: string, amount: number, reason: string, seen: SeenFee) {
    const user = await getCollector();
    if (!user) return { success: false, error: "No autorizado" } as const;

    try {
        const clean = cleanReason(reason);
        if (!Number.isFinite(amount) || amount <= TOLERANCE) {
            throw new UserError("Escribí el monto correcto. Si no hay que cobrarla, usá «Borrar la cuota».");
        }

        await prisma.$transaction(async (tx) => {
            const locked = await lockedFee(tx, feeId);
            assertCorrectable(locked, user.instituteId);
            assertSame(locked, seen);
            const { fee, collected } = locked;

            if (amountCorrection({ originalAmount: fee.originalAmount, ...collected }, amount).unchanged) {
                throw new UserError("Con ese monto la cuota queda igual.");
            }

            const after = await repriceFee(tx, locked, amount);
            await tx.feeAmountChange.create({
                data: {
                    instituteId: fee.instituteId,
                    feeId: fee.id,
                    studentId: fee.studentId,
                    studentName: fee.student.name,
                    type: fee.type,
                    year: fee.year,
                    month: fee.month,
                    courseName: courseNameOf(fee),
                    fromAmount: fee.originalAmount,
                    toAmount: after.originalAmount,
                    credited: Math.abs(after.creditDelta) > TOLERANCE ? after.creditDelta : 0,
                    reason: clean,
                    changedById: user.id
                }
            });
        }, TX_OPTIONS);

        revalidateFees();
        return { success: true } as const;
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo cambiar el monto. Probá de nuevo en un momento.", { action: "cuotas.actualizar" }) } as const;
    }
}

/**
 * Borra una cuota, tenga o no pagos. Lo pagado pasa al saldo a favor y el pago queda
 * como está. **Deja la foto con el motivo**, que es obligatorio: más exigente que el de
 * las anulaciones porque acá no queda la fila original para mirar. Ver `removeFee`.
 */
export async function deleteFeeAction(feeId: string, reason: string, seen: SeenFee) {
    const user = await getCollector();
    if (!user) return { success: false, error: "No autorizado" } as const;

    try {
        const clean = cleanReason(reason);
        await prisma.$transaction(async (tx) => {
            const locked = await lockedFee(tx, feeId);
            assertCorrectable(locked, user.instituteId);
            assertSame(locked, seen);
            await removeFee(tx, locked, { reason: clean, userId: user.id });
        }, TX_OPTIONS);

        revalidateFees();
        return { success: true } as const;
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo borrar la cuota. Probá de nuevo en un momento.", { action: "cuotas.eliminar" }) } as const;
    }
}

// ── Reponer (FEAT-26) ─────────────────────────────────────────────────────────

/** Deshacer un borrado es control del dueño: sólo Dirección, como la pantalla. */
async function getDirector() {
    const auth = await requireRole(["ADMIN"]);
    return auth ? { id: auth.userId, instituteId: auth.instituteId as string } : null;
}

const ALREADY_THERE = "No hace falta reponerla: esa cuota ya está cargada de nuevo.";

/**
 * Adónde vuelve una cuota borrada: a su fila, si tenía pagos y quedó anulada, o a su
 * inscripción, si se había borrado. Cuando no puede volver, dice por qué.
 */
async function restoreTarget(tx: Prisma.TransactionClient, deletion: FeeDeletion) {
    if (deletion.restoredAt) throw new UserError("Esta cuota ya se repuso.");
    if (deletion.type === "OUTING") throw new UserError("Era de una salida: se resuelve desde la salida.");

    if (deletion.feeId) {
        const row = await tx.fee.findUnique({ where: { id: deletion.feeId }, select: { id: true, status: true } });
        if (row && row.status !== "CANCELLED") throw new UserError(ALREADY_THERE);
        if (row) return { feeId: row.id, enrollmentId: deletion.enrollmentId };
    }

    // Las borradas antes del 24/12/2026 no guardaron la inscripción: se busca por el
    // nombre del curso. Sin curso no hay a qué colgarla, y suelta es justo lo que
    // duplica cuotas (FIN-22).
    if (!deletion.enrollmentId && !deletion.courseName) {
        throw new UserError(deletion.type === "ENROLLMENT"
            ? "No tenía curso, así que no hay dónde reponerla. Si hay que cobrarla, emitila de nuevo con «Matrícula», en el Resumen."
            : "No tenía curso, así que no hay dónde reponerla.");
    }
    const enrollments = await tx.enrollment.findMany({
        where: deletion.enrollmentId
            ? { id: deletion.enrollmentId }
            : { studentId: deletion.studentId, course: { name: deletion.courseName ?? "", instituteId: deletion.instituteId } },
        select: { id: true, student: { select: { status: true } } }
    });
    if (enrollments.length === 0) {
        throw new UserError(`${deletion.studentName.trim()} ya no figura en ${deletion.courseName ?? "ese curso"}, así que no hay dónde reponerla.`);
    }
    if (enrollments[0].student.status === STUDENT_STATUS.DELETED) {
        throw new UserError("El alumno está eliminado: no hay a quién cobrarle la cuota.");
    }
    if (enrollments.length > 1) {
        throw new UserError(`${deletion.studentName.trim()} tiene más de un curso llamado ${deletion.courseName}, y no se sabe de cuál era.`);
    }
    const enrollmentId = enrollments[0].id;

    const period = { type: deletion.type, year: deletion.year, month: deletion.month };
    const [own, loose] = await Promise.all([
        tx.fee.findUnique({ where: { enrollmentId_type_year_month: { enrollmentId, ...period } }, select: { id: true, status: true } }),
        tx.fee.findFirst({ where: { studentId: deletion.studentId, enrollmentId: null, status: { not: "CANCELLED" }, ...period }, select: { id: true } })
    ]);
    if (own && own.status !== "CANCELLED") throw new UserError(ALREADY_THERE);
    if (loose) throw new UserError("El alumno ya tiene otra de ese período, sin curso: reponerla le cobraría dos veces.");
    return { feeId: own?.id ?? null, enrollmentId };
}

/** Lo que anuncia la ventana antes de reponer. */
export async function previewRestoreAction(deletionId: string) {
    const user = await getDirector();
    if (!user) return { success: false, error: "No autorizado" } as const;

    try {
        const deletion = await prisma.feeDeletion.findFirst({ where: { id: deletionId, instituteId: user.instituteId } });
        if (!deletion) throw new UserError("Ese registro no existe.");
        const target = await restoreTarget(prisma, deletion);
        const { fee, collected } = target.feeId ? await feeWithMoney(prisma, target.feeId) : { fee: null, collected: collectedOf([]) };
        const after = feeWithAmount(collected, deletion.amount);
        const preview = {
            amount: deletion.amount,
            /** Lo que sale del saldo a favor y vuelve a la cuota. */
            fromCredit: fee ? creditGivenByFee(collected, fee) - after.credit : 0,
            remaining: after.remaining
        };
        return { success: true, preview } as const;
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo abrir el registro. Probá de nuevo en un momento.", { action: "cuotas.abrir-reposicion" }) } as const;
    }
}

/**
 * Repone una cuota borrada **con el importe de entonces, nunca con el de hoy**: el
 * abril que hubo que reponer en septiembre valía $ 61.000 y su curso ya estaba en
 * $ 69.000. Si tenía pagos, lo que había pasado al saldo a favor vuelve a la cuota; si
 * ya se lo gastó, se traba y dice en qué.
 *
 * La foto queda, con quién la repuso y cuándo.
 */
export async function restoreFeeAction(deletionId: string) {
    const user = await getDirector();
    if (!user) return { success: false, error: "No autorizado" } as const;

    try {
        await prisma.$transaction(async (tx) => {
            const deletion = await tx.feeDeletion.findFirst({ where: { id: deletionId, instituteId: user.instituteId } });
            if (!deletion) throw new UserError("Ese registro no existe.");
            const target = await restoreTarget(tx, deletion);

            // La marca va con su condición: dos clics no la reponen dos veces.
            const marked = await tx.feeDeletion.updateMany({
                where: { id: deletion.id, restoredAt: null },
                data: { restoredAt: new Date(), restoredById: user.id }
            });
            if (marked.count === 0) throw new UserError("Esta cuota ya se repuso.");

            if (target.feeId) {
                const locked = await lockedFee(tx, target.feeId);
                if (locked.fee.status !== "CANCELLED") throw new UserError(ALREADY_THERE);
                await reviveFee(tx, locked, deletion.amount);
            } else {
                await tx.fee.create({
                    data: {
                        instituteId: deletion.instituteId,
                        studentId: deletion.studentId,
                        enrollmentId: target.enrollmentId,
                        type: deletion.type,
                        year: deletion.year,
                        month: deletion.month,
                        originalAmount: deletion.amount
                    }
                });
            }

            // El examen repuesto es de alguien que rinde: la llave de su ficha lo dice.
            if (deletion.type === "EXAM" && target.enrollmentId) {
                await tx.enrollment.update({ where: { id: target.enrollmentId }, data: { takesExam: true } });
            }
        }, TX_OPTIONS);

        revalidateFees();
        return { success: true } as const;
    } catch (e) {
        if (uniqueViolationFields(e)) return { success: false, error: ALREADY_THERE } as const;
        return { success: false, error: await userMessageFor(e, "No se pudo reponer la cuota. Probá de nuevo en un momento.", { action: "cuotas.reponer" }) } as const;
    }
}
