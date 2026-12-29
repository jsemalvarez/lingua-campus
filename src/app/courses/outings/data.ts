import prisma from "@/lib/prisma";
import { collectedOf, creditGivenBy } from "@/lib/feeAmount";

// Medio centavo, por los montos en Float (FIN-05).
const TOLERANCE = 0.005;

/** Lo que la pantalla de una salida necesita de la base. */
export const outingInclude = {
    participants: {
        include: {
            student: {
                select: {
                    id: true,
                    name: true,
                    // El curso que cursa, para decir de dónde viene: la salida mezcla cursos.
                    enrollments: {
                        where: { status: "ACTIVE" },
                        select: { course: { select: { name: true } } },
                        orderBy: { enrolledAt: "desc" as const }
                    }
                }
            }
        }
    },
    fees: {
        include: {
            payments: { where: { status: "VALID" as const }, select: { amount: true, discount: true, surcharge: true } }
        }
    }
};

type OutingWithData = NonNullable<Awaited<ReturnType<typeof loadOuting>>>;

export function loadOuting(outingId: string, instituteId: string) {
    return prisma.outing.findFirst({ where: { id: outingId, instituteId }, include: outingInclude });
}

/** Una persona de la salida, con su plata ya repartida. */
export type ParticipantRow = {
    studentId: string;
    name: string;
    course: string;
    absent: boolean;
    reason: string | null;
    charge: number | null;
    feeId: string | null;
    /** La cuota ya no está: se borró al sacarlo, o se anuló. */
    feeGone: boolean;
    originalAmount: number;
    capital: number;
    cash: number;
    discount: number;
    /** Lo que falta cobrarle. */
    remaining: number;
    /** El saldo a favor que le dio la cuota. */
    credit: number;
    /** Lo que se cobró para la salida: la plata que entró, sin lo que pasó al saldo. */
    collected: number;
};

/**
 * Reparte la salida en sus números: cuántos van, cuánto se cobró y cuánto falta,
 * contando también a los que no asisten y deben (decidido el 01/12).
 */
export function summarize(outing: OutingWithData) {
    const feeByStudent = new Map(outing.fees.map((f) => [f.studentId, f]));

    const rows: ParticipantRow[] = outing.participants.map((p) => {
        const fee = feeByStudent.get(p.studentId);
        const live = fee && fee.status !== "CANCELLED" ? fee : null;
        const money = collectedOf(live?.payments ?? []);
        const originalAmount = live?.originalAmount ?? 0;
        const credit = live ? creditGivenBy(money, originalAmount) : 0;
        const courses = [...new Set(p.student.enrollments.map((e) => e.course.name))];
        return {
            studentId: p.studentId,
            name: p.student.name.trim(),
            course: courses.join(" · ") || "Sin curso activo",
            absent: p.absentAt !== null,
            reason: p.absentReason,
            charge: p.absentCharge,
            feeId: live?.id ?? null,
            feeGone: !live,
            originalAmount,
            capital: money.capital,
            cash: money.cash,
            discount: money.discount,
            remaining: live ? Math.max(0, live.originalAmount - live.paidAmount) : 0,
            credit,
            collected: Math.max(0, money.cash - credit),
        };
    }).sort((a, b) => a.name.localeCompare(b.name, "es"));

    const going = rows.filter((r) => !r.absent);
    const absent = rows.filter((r) => r.absent);
    const owes = (r: ParticipantRow) => r.remaining > TOLERANCE;

    const goingPaid = going.filter((r) => !owes(r));
    const goingPartial = going.filter((r) => owes(r) && r.capital > TOLERANCE);
    const goingUnpaid = going.filter((r) => owes(r) && r.capital <= TOLERANCE);

    // La plata: todos los que tienen cuota, también los que no asisten.
    const owed = [...going.filter(owes), ...absent.filter(owes)];
    const paid = [
        ...going.filter((r) => !owes(r) && r.capital > TOLERANCE),
        ...absent.filter((r) => !owes(r) && r.collected > TOLERANCE)
    ];

    return {
        rows,
        going,
        absent,
        owed,
        paid,
        courseCount: new Set(going.flatMap((r) => (r.course === "Sin curso activo" ? [] : r.course.split(" · ")))).size,
        goingPaidCount: goingPaid.length,
        goingPartialCount: goingPartial.length,
        goingUnpaidCount: goingUnpaid.length,
        collectedTotal: rows.reduce((t, r) => t + r.collected, 0),
        discountTotal: rows.reduce((t, r) => t + r.discount, 0),
        owedTotal: owed.reduce((t, r) => t + r.remaining, 0),
        absentOwedTotal: absent.reduce((t, r) => t + r.remaining, 0),
    };
}
