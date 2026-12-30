import { Prisma } from "@prisma/client";
import { formatCurrency, formatFeeLabel } from "@/lib/utils";
import { UserError } from "@/lib/errors/userError";
import { collectedOf, creditGivenByFee, feeAtPrice, feeWithAmount, TOLERANCE } from "@/lib/feeAmount";

/**
 * Cambiar lo que vale una cuota, borrarla y volverla a poner, del lado de la base.
 * Es una sola forma para las salidas, la corrección de una cuota (FIN-40), el examen
 * y la reposición (FEAT-26). Todas corren adentro de la transacción de quien llama.
 *
 * La cuenta es la de `feeAmount.ts`. **Los pagos no se tocan nunca:** lo que se
 * mueve es el importe de la cuota y el saldo a favor del alumno.
 */

/** El mismo orden de locks que el cobro (`payments/actions.ts`): Payment → Fee → Enrollment. */
export function lockFee(tx: Prisma.TransactionClient, feeId: string) {
    return tx.$queryRaw`SELECT id FROM "Fee" WHERE id = ${feeId} FOR UPDATE`;
}

/** Tope del motivo, igual en la ventana y en el servidor. */
export const REASON_MAX = 200;

export function cleanReason(reason: string | null | undefined): string {
    const clean = (reason ?? "").trim();
    if (!clean) throw new UserError("Escribí el motivo: sin él queda una fecha, no un rastro.");
    if (clean.length > REASON_MAX) throw new UserError(`El motivo no puede pasar de ${REASON_MAX} caracteres.`);
    return clean;
}

/**
 * Le saca al alumno un saldo a favor que se le había acreditado: el excedente de un
 * cobro o un adelanto que se anulan (FIN-36), o lo que le había dado una cuota que
 * vuelve a valer más.
 *
 * **El saldo no puede quedar negativo**: sería una deuda que la UI no muestra en
 * ningún lado. Si ya se consumió, se traba hasta que se anulen los pagos que lo
 * gastaron.
 *
 * La condición viaja en el `where` en lugar de chequearse antes: así el control y el
 * descuento son una sola operación atómica y dos operaciones simultáneas sobre el
 * mismo alumno no pueden pasar las dos.
 *
 * La tolerancia de medio centavo es por los montos en Float, que arrastran ruido
 * binario (FIN-05): sin ella un 1e-13 traba una anulación legítima.
 */
export async function takeBackCredit(tx: Prisma.TransactionClient, studentId: string, amount: number) {
    const updated = await tx.student.updateMany({
        where: { id: studentId, creditBalance: { gte: amount - TOLERANCE } },
        data: { creditBalance: { increment: -amount } }
    });
    if (updated.count > 0) return;

    const student = await tx.student.findUnique({
        where: { id: studentId },
        select: { name: true, creditBalance: true }
    });

    if (!student) throw new UserError("Alumno no encontrado");

    // Decir "anulá primero los pagos hechos con ese saldo" sin decir cuáles
    // deja al operador buscándolos, y no están en el libro mayor: el asiento
    // de una aplicación de saldo es de $0 y la tabla filtra los $0 (FIN-11).
    // Nombrar las cuotas lo manda derecho al bloque de la ficha del alumno. La cuota
    // borrada queda afuera: el saldo con que se había pagado ya volvió.
    const creditPayments = await tx.payment.findMany({
        where: {
            method: "SALDO",
            status: "VALID",
            fee: { studentId, status: { not: "CANCELLED" } }
        },
        select: { fee: { select: { type: true, month: true, year: true, outing: { select: { name: true } } } } }
    });

    // Dos aplicaciones sobre la misma cuota son un solo nombre para quien lee.
    const heldBy = [...new Set(
        creditPayments.map(p => formatFeeLabel(p.fee.type, p.fee.month, p.fee.year, p.fee.outing?.name))
    )];

    throw new UserError(
        `No se puede: a ${student.name.trim()} habría que descontarle $${formatCurrency(amount)} de saldo a favor ` +
        `y tiene $${formatCurrency(student.creditBalance)}. ` +
        (heldBy.length > 0
            ? `Anulá primero, desde su ficha, los pagos hechos con ese saldo: ${heldBy.join(", ")}.`
            : `Anulá primero, desde su ficha, los pagos hechos con ese saldo.`)
    );
}

/** Suma o resta saldo a favor. Restar puede trabarse (`takeBackCredit`). */
async function moveCredit(tx: Prisma.TransactionClient, studentId: string, delta: number) {
    if (delta > TOLERANCE) {
        await tx.student.update({ where: { id: studentId }, data: { creditBalance: { increment: delta } } });
    } else if (delta < -TOLERANCE) {
        await takeBackCredit(tx, studentId, -delta);
    }
}

const correctionInclude = {
    payments: { select: { status: true, amount: true, discount: true, surcharge: true } },
    student: { select: { id: true, name: true } },
    enrollment: { select: { course: { select: { name: true } } } },
    outing: { select: { name: true } }
} satisfies Prisma.FeeInclude;

/** La cuota con lo que se le cobró, sólo para mostrar. */
export async function feeWithMoney(db: Prisma.TransactionClient, feeId: string) {
    const fee = await db.fee.findUnique({ where: { id: feeId }, include: correctionInclude });
    if (!fee) throw new UserError("Cuota no encontrada");
    return { fee, collected: collectedOf(fee.payments.filter((p) => p.status === "VALID")) };
}

/** Lo mismo, bloqueada: nadie la cobra ni la cambia hasta el final de la transacción. */
export async function lockedFee(tx: Prisma.TransactionClient, feeId: string) {
    await lockFee(tx, feeId);
    return feeWithMoney(tx, feeId);
}

export type LockedFee = Awaited<ReturnType<typeof lockedFee>>;

/** Cómo se nombra en los registros: el curso, o la salida, que no tiene. */
export function courseNameOf(fee: LockedFee["fee"]) {
    return fee.enrollment?.course.name ?? fee.outing?.name ?? null;
}

/**
 * Lleva la cuota a un importe nuevo con la regla de `feeAtPrice`: lo pagado de más
 * va al saldo, lo de menos queda debiendo. Si estaba borrada con pagos vuelve a estar
 * en pie con ese precio: es el examen que se prende de nuevo. Para reponerla con el
 * importe que tenía, `reviveFee`.
 */
export function repriceFee(
    tx: Prisma.TransactionClient,
    locked: LockedFee,
    amount: number,
    extra: Prisma.FeeUpdateInput = {}
) {
    return settleFee(tx, locked, feeAtPrice(locked.collected, amount), extra);
}

/**
 * Pone de nuevo en pie una cuota borrada con pagos, **igual que estaba**: con el
 * importe que tenía, que ya incluye sus descuentos (`feeWithAmount`), y con la plata
 * que había pasado al saldo de vuelta en la cuota.
 */
export function reviveFee(tx: Prisma.TransactionClient, locked: LockedFee, originalAmount: number) {
    return settleFee(tx, locked, feeWithAmount(locked.collected, originalAmount));
}

/** Graba cómo queda la cuota y mueve el saldo a favor por la diferencia. */
async function settleFee(
    tx: Prisma.TransactionClient,
    { fee, collected }: LockedFee,
    after: ReturnType<typeof feeWithAmount>,
    extra: Prisma.FeeUpdateInput = {}
) {
    const creditDelta = after.credit - creditGivenByFee(collected, fee);
    await moveCredit(tx, fee.studentId, creditDelta);

    await tx.fee.update({
        where: { id: fee.id },
        data: {
            originalAmount: after.originalAmount,
            paidAmount: after.paidAmount,
            status: after.status,
            datePaid: after.status === "PAID" ? (fee.datePaid ?? new Date()) : null,
            ...extra
        }
    });
    return { ...after, creditDelta };
}

/**
 * Borra la cuota y deja su foto con el motivo en `FeeDeletion` (FEAT-10).
 *
 * - **Sin pagos**, la fila se borra.
 * - **Con pagos**, válidos o anulados, no se puede —los pagos y sus asientos la
 *   nombran, y son la historia de la caja—: queda en `CANCELLED`, el estado que
 *   ninguna pantalla cuenta como deuda ni como pagada (FIN-33). Conserva su importe,
 *   así el recibo que ya se dio sigue diciendo lo mismo.
 * - **Lo que había pagado pasa al saldo a favor** (decidido el 17/12): la plata sin
 *   el recargo ni el descuento. No sale nada de la caja.
 */
export async function removeFee(
    tx: Prisma.TransactionClient,
    { fee, collected }: LockedFee,
    { reason, userId }: { reason: string; userId: string }
) {
    if (fee.status === "CANCELLED") throw new UserError("La cuota ya está borrada.");

    const credited = Math.max(0, collected.cash - creditGivenByFee(collected, fee));
    await moveCredit(tx, fee.studentId, credited);

    const keepsRow = fee.payments.length > 0;
    if (keepsRow) {
        await tx.fee.update({ where: { id: fee.id }, data: { status: "CANCELLED", paidAmount: 0, datePaid: null } });
    } else {
        await tx.fee.delete({ where: { id: fee.id } });
    }

    await tx.feeDeletion.create({
        data: {
            instituteId: fee.instituteId,
            studentId: fee.studentId,
            studentName: fee.student.name,
            type: fee.type,
            year: fee.year,
            month: fee.month,
            amount: fee.originalAmount,
            courseName: courseNameOf(fee),
            reason,
            deletedById: userId,
            feeId: keepsRow ? fee.id : null,
            enrollmentId: fee.enrollmentId,
            credited
        }
    });
    return { credited };
}

/**
 * Anota que una cuota borrada volvió, cuando vuelve por otro camino que «Reponer»:
 * prender de nuevo el examen. Sin esto el registro la seguiría dando por borrada.
 */
export function markRestored(
    tx: Prisma.TransactionClient,
    fee: { enrollmentId: string; type: Prisma.FeeDeletionWhereInput["type"]; year: number; month: number },
    userId: string
) {
    return tx.feeDeletion.updateMany({
        where: { ...fee, restoredAt: null },
        data: { restoredAt: new Date(), restoredById: userId }
    });
}
