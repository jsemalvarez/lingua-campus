import { Prisma } from "@prisma/client";
import { dayKey, instituteMonth } from "@/lib/dates";
import { monthlyFeesToIssue } from "@/lib/monthlyFees";
import { ENROLLMENT_FEE_MONTH } from "@/lib/utils";

/**
 * Qué pasa con la matrícula cuando un alumno entra a un curso.
 *
 * **Una sola regla para los caminos que inscriben**: el alta de una inscripción,
 * sumar alumnos a un curso ya publicado y publicar un borrador (FEAT-40). Salió de
 * `createEnrollmentAction`, donde vivía sola. La pantalla de publicar cuenta con
 * esta misma función lo que después hace, así que no puede prometer otro número.
 *
 * La matrícula es anual y por curso (FIN-12): cada inscripción lleva la suya.
 *
 * - **Si el alumno tiene una suelta de ese año, se ata.** Es la anticipada: la
 *   seña que se cobró antes de saber a qué curso iba. La aprovecha la primera
 *   inscripción; la segunda paga la suya. Se ata aunque el curso no cobre
 *   matrícula (FIN-18): ya está cobrada y es de este alumno. Lo que depende del
 *   precio es emitir una nueva, no atar la que hay. Conserva **su** año.
 * - **Si no, y el curso cobra matrícula, se emite**, al precio propio de la
 *   inscripción o al del curso.
 * - **Si la inscripción ya tiene la de ese año, nada.** Pasa al reactivar una
 *   inscripción cerrada: la pagó cuando entró.
 *
 * El año lo da la fecha de inicio del curso. Si no la tiene no se sabe de qué
 * ciclo es, y se acepta también la suelta del año siguiente, prefiriendo la más
 * vieja: es cobrar la seña de 2027 en diciembre y armar el curso en diciembre. Un
 * curso publicado desde un borrador siempre tiene la fecha.
 *
 * Una suelta anulada ocupa el lugar igual que en la corrida anual —no se emite
 * otra encima—, pero si el alumno tiene también una viva, se ata la viva.
 */
export interface EnrollmentFeesPlan {
    /** El año lectivo del curso. */
    year: number;
    /** Las sueltas que quedan atadas a su inscripción. */
    link: { feeId: string; enrollmentId: string; studentId: string }[];
    /** Las que se emiten: filas listas para `fee.createMany`. */
    issue: (Prisma.FeeCreateManyInput & { enrollmentId: string })[];
}

interface CourseForFees {
    id: string;
    instituteId: string;
    startDate: Date | null;
    enrollmentPrice: number;
}

interface EnrollmentForFees {
    id: string;
    studentId: string;
    customEnrollmentPrice: number | null;
}

export async function planEnrollmentFees(
    db: Prisma.TransactionClient,
    course: CourseForFees,
    enrollments: EnrollmentForFees[]
): Promise<EnrollmentFeesPlan> {
    const year = course.startDate ? Number(dayKey(course.startDate).slice(0, 4)) : instituteMonth().year;
    const plan: EnrollmentFeesPlan = { year, link: [], issue: [] };
    if (enrollments.length === 0) return plan;

    const looseYears = course.startDate ? [year] : [year, year + 1];
    const fees = await db.fee.findMany({
        where: {
            type: "ENROLLMENT",
            OR: [
                { enrollmentId: { in: enrollments.map((e) => e.id) }, year },
                {
                    enrollmentId: null,
                    studentId: { in: enrollments.map((e) => e.studentId) },
                    year: { in: looseYears },
                },
            ],
        },
        select: { id: true, studentId: true, enrollmentId: true, status: true },
        orderBy: [{ year: "asc" }, { createdAt: "asc" }],
    });

    const covered = new Set(fees.map((f) => f.enrollmentId).filter(Boolean));
    const looseByStudent = new Map<string, typeof fees>();
    for (const fee of fees) {
        if (fee.enrollmentId) continue;
        looseByStudent.set(fee.studentId, [...(looseByStudent.get(fee.studentId) ?? []), fee]);
    }

    for (const enrollment of enrollments) {
        if (covered.has(enrollment.id)) continue;

        const loose = looseByStudent.get(enrollment.studentId) ?? [];
        const own = loose.find((f) => f.status !== "CANCELLED") ?? loose[0];
        if (own) {
            plan.link.push({ feeId: own.id, enrollmentId: enrollment.id, studentId: enrollment.studentId });
            continue;
        }

        const price = enrollment.customEnrollmentPrice ?? course.enrollmentPrice;
        if (price <= 0) continue;
        plan.issue.push({
            studentId: enrollment.studentId,
            enrollmentId: enrollment.id,
            type: "ENROLLMENT",
            originalAmount: price,
            paidAmount: 0,
            status: "PENDING",
            month: ENROLLMENT_FEE_MONTH,
            year,
            instituteId: course.instituteId,
        });
    }

    return plan;
}

/**
 * Lo que se cobra al entrar a un curso: la matrícula y la cuota del mes en curso.
 *
 * La cuota del mes (FIN-29): la corrida del botón la emite para los que ya estaban
 * inscriptos; el que entra después no la tenía, y como no había fila, tampoco
 * figuraba en deudores. Se cobra entera, sin importar el día del mes, con la misma
 * regla de la corrida. A un curso que empieza en marzo no le emite nada antes.
 *
 * Escribe en pocas sentencias, sin importar cuántos alumnos sean: la base está a
 * un viaje de ida y vuelta, y uno por alumno sería lento.
 */
export async function chargeOnEnroll(
    db: Prisma.TransactionClient,
    course: CourseForFees,
    enrollments: EnrollmentForFees[]
): Promise<{ plan: EnrollmentFeesPlan; monthly: { month: number; year: number; fees: Prisma.FeeCreateManyInput[] } }> {
    const plan = await planEnrollmentFees(db, course, enrollments);

    if (plan.link.length > 0) {
        const values = Prisma.join(
            plan.link.map((l) => Prisma.sql`(${l.feeId}::text, ${l.enrollmentId}::text)`)
        );
        await db.$executeRaw`
            UPDATE "Fee" f
               SET "enrollmentId" = v."enrollmentId",
                   "month" = ${ENROLLMENT_FEE_MONTH},
                   "updatedAt" = NOW()
              FROM (VALUES ${values}) AS v("feeId", "enrollmentId")
             WHERE f."id" = v."feeId"
               AND f."enrollmentId" IS NULL
        `;
    }
    if (plan.issue.length > 0) {
        await db.fee.createMany({ data: plan.issue, skipDuplicates: true });
    }

    const period = instituteMonth();
    const { fees } = await monthlyFeesToIssue(db, {
        instituteId: course.instituteId,
        month: period.month,
        year: period.year,
        enrollmentIds: enrollments.map((e) => e.id),
    });
    if (fees.length > 0) {
        await db.fee.createMany({ data: fees, skipDuplicates: true });
    }

    return { plan, monthly: { ...period, fees } };
}

/**
 * Cómo está la matrícula de un año para alumnos que todavía no entraron al curso.
 * Es lo que se ve al lado de cada nombre mientras se arma un borrador.
 *
 * - `paid`, `partial`, `pending`: tiene una suelta de ese año, y cuánto pagó. Es la
 *   que queda atada al curso cuando se publica.
 * - `cancelled`: tenía una suelta y el instituto la anuló.
 * - `elsewhere`: la de ese año ya está en otro curso. Para éste paga la suya.
 * - `none`: no tiene. Se le emite al publicar.
 */
export type EnrollmentFeeState =
    | { kind: "paid" | "partial" | "pending"; paid: number; amount: number }
    | { kind: "cancelled" | "elsewhere" | "none" };

/** El estado de una matrícula, por lo que se pagó. */
export function feeStateOf(fee: { status: string; paidAmount: number; originalAmount: number }): EnrollmentFeeState {
    if (fee.status === "CANCELLED") return { kind: "cancelled" };
    return {
        kind: fee.status === "PAID" ? "paid" : fee.paidAmount > 0 ? "partial" : "pending",
        paid: fee.paidAmount,
        amount: fee.originalAmount,
    };
}

export async function enrollmentFeeStates(
    db: Prisma.TransactionClient,
    { instituteId, studentIds, year }: { instituteId: string; studentIds: string[]; year: number }
): Promise<Map<string, EnrollmentFeeState>> {
    const fees = studentIds.length === 0 ? [] : await db.fee.findMany({
        where: { instituteId, type: "ENROLLMENT", year, studentId: { in: studentIds } },
        select: { studentId: true, enrollmentId: true, status: true, paidAmount: true, originalAmount: true },
        orderBy: { createdAt: "asc" },
    });

    const states = new Map<string, EnrollmentFeeState>();
    for (const studentId of studentIds) {
        const own = fees.filter((f) => f.studentId === studentId);
        const loose = own.find((f) => !f.enrollmentId && f.status !== "CANCELLED");
        if (loose) {
            states.set(studentId, feeStateOf(loose));
        } else if (own.some((f) => !f.enrollmentId)) {
            states.set(studentId, { kind: "cancelled" });
        } else if (own.some((f) => f.status !== "CANCELLED")) {
            states.set(studentId, { kind: "elsewhere" });
        } else {
            states.set(studentId, { kind: "none" });
        }
    }
    return states;
}

/** Lo que se cobra de matrícula ese año: el monto que más se repite entre las emitidas. */
export async function usualEnrollmentPrice(
    db: Prisma.TransactionClient,
    { instituteId, year }: { instituteId: string; year: number }
): Promise<number | null> {
    const amounts = await db.fee.groupBy({
        by: ["originalAmount"],
        where: { instituteId, type: "ENROLLMENT", year, status: { not: "CANCELLED" }, originalAmount: { gt: 0 } },
        _count: { _all: true },
    });
    // Con dos montos empatados, el más alto: el precio sube, no baja.
    amounts.sort((a, b) => b._count._all - a._count._all || b.originalAmount - a.originalAmount);
    return amounts[0]?.originalAmount ?? null;
}
