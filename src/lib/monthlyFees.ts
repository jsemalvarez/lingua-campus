import { Prisma } from "@prisma/client";
import { monthDays, type YearMonth } from "@/lib/dates";

/**
 * A quién le corresponde la cuota mensual de un período (FIN-29).
 *
 * **Una sola regla para los caminos que emiten cuotas mensuales**: la corrida
 * del botón *Generar Cuotas*, que la pide para todo el instituto, inscribir —de a
 * uno, o a los que entran juntos al publicar un curso (FEAT-40)—, que la pide para
 * esas inscripciones, y reabrir un curso finalizado, que la pide para las de ese
 * curso (FIN-37). Antes sólo emitía la corrida, y el que
 * se inscribía después de apretar el botón se quedaba sin la cuota de ese mes —
 * sin fila, así que tampoco figuraba en deudores. Las reglas viven acá y en ningún
 * otro lado: si se copiaran, la próxima se agregaría en uno solo de los dos, que
 * es exactamente como nació FIN-16.
 *
 * La cuota va **entera**, sin importar qué día del mes se inscribió el alumno:
 * así cobra el instituto (decidido el 2026-10-22). Si hace un descuento por
 * anotarse tarde, lo carga al cobrar.
 *
 * Le corresponde a una inscripción cuando:
 *
 * - está activa y se cobra por mes (`FULL_COURSE` no lleva mensuales, FIN-07);
 * - el alumno está activo (FIN-16) y el curso está activo;
 * - tiene precio: el propio de la inscripción, o si no hay, el del curso;
 * - todavía no tiene la cuota del período (la restricción única de FIN-06 lo
 *   sostiene igual si dos pedidos se cruzan) — tampoco anulada (FIN-33);
 * - **el curso se dicta ese mes** (FIN-16): el mes toca el período que va de su
 *   inicio a su fin. Un curso que termina en diciembre no recibe enero, y uno
 *   que empieza en marzo no recibe nada antes de marzo, aunque se inscriba al
 *   alumno en diciembre. Un curso de verano cobra enero y febrero porque esas son
 *   sus fechas. Sin fecha de fin, ese lado no limita;
 * - el alumno no tiene una cuota **suelta** del período, sin inscripción (FIN-22);
 * - y **el instituto no le borró la cuota de ese período** (FEAT-10). Borrar es
 *   una decisión —«baja», «becada», «receso invernal»— y volver a apretar el botón
 *   no la puede deshacer. Antes la corrida la deshacía: emitía de nuevo, al precio
 *   de hoy, todo lo que se había borrado. Si se borró por error, el camino es
 *   reponerla (FEAT-26), no regenerar el mes.
 *
 * El borrado se registra por alumno y período, no por inscripción
 * (`FeeDeletion` no guarda `enrollmentId`). Así que al alumno que cursa dos cursos
 * y le borraron la cuota de uno, tampoco se le emite la del otro ese mes. Es raro,
 * queda contado en `skippedDeleted` y se ve.
 *
 * Lo que **no** mira, a propósito: la fecha de alta de la inscripción. En
 * producción hay 91 cuotas pagas de meses anteriores al alta de su inscripción
 * (medido el 2026-11-30), así que el alta no dice cuándo empezó a cursar el
 * alumno, y limitar por ella dejaría sin cobrar meses que se dictaron.
 *
 * Las 26 cuotas pagas de meses anteriores al inicio de su curso, de dos cursos
 * de adultos a los que les corrieron la fecha a agosto, no se tocan: la regla
 * sólo decide qué se emite de acá en más. Desde 2027 cada período es un curso
 * nuevo (decidido el 2026-11-30), y la fecha de inicio dice cuándo empieza.
 */
export interface MonthlyFeesToIssue {
    /** Las filas listas para `fee.createMany`. */
    fees: Prisma.FeeCreateManyInput[];
    /** Alumnos que quedaron afuera por tener una cuota suelta del período (FIN-22). */
    skippedLoose: number;
    /** Alumnos que quedaron afuera porque el instituto les borró la cuota del período. */
    skippedDeleted: number;
    /**
     * Alumnos que quedaron afuera porque su curso no se dicta ese mes (FIN-16), y
     * de cuántos cursos. Sólo los que se habrían cobrado: los que ya tienen la
     * cuota o no tienen precio no se cuentan.
     */
    outOfPeriod: { students: number; courses: number };
}

/**
 * Si el curso se dicta en el mes: el mes toca el período que va del inicio al
 * fin del curso, los dos incluidos. Las fechas son días (`@db.Date`) y se
 * comparan con los días del mes, a medianoche UTC (ver `docs/FECHAS.md`). Sin
 * una de las dos fechas, ese lado no limita.
 */
export function courseRunsInMonth(
    course: { startDate: Date | null; endDate: Date | null },
    period: YearMonth
): boolean {
    const { first, last } = monthDays(period);
    if (course.startDate && course.startDate > last) return false;
    if (course.endDate && course.endDate < first) return false;
    return true;
}

export async function monthlyFeesToIssue(
    db: Prisma.TransactionClient,
    {
        instituteId,
        month,
        year,
        enrollmentIds,
        courseId,
    }: {
        instituteId: string;
        month: number;
        year: number;
        /** Para el alta: sólo estas inscripciones. Sin él, todo el instituto. */
        enrollmentIds?: string[];
        /** Para reabrir un curso finalizado: sólo las de ese curso (FIN-37). */
        courseId?: string;
    }
): Promise<MonthlyFeesToIssue> {
    const enrollments = await db.enrollment.findMany({
        where: {
            ...(enrollmentIds ? { id: { in: enrollmentIds } } : {}),
            ...(courseId ? { courseId } : {}),
            status: "ACTIVE",
            billingMode: "MONTHLY",
            student: { status: "ACTIVE" },
            course: { instituteId, status: "ACTIVE" },
        },
        select: {
            id: true,
            studentId: true,
            customMonthlyPrice: true,
            course: { select: { id: true, monthlyPrice: true, startDate: true, endDate: true } },
        },
    });

    const none = { students: 0, courses: 0 };
    if (enrollments.length === 0) return { fees: [], skippedLoose: 0, skippedDeleted: 0, outOfPeriod: none };

    const reachedIds = enrollments.map(e => e.id);
    const studentIds = [...new Set(enrollments.map(e => e.studentId))];
    const period = { instituteId, type: "MONTHLY" as const, month, year };

    // Tres lecturas del período, independientes entre sí: lo ya emitido por
    // inscripción, lo emitido suelto y lo borrado.
    const [existingFees, looseFees, deletions] = await Promise.all([
        db.fee.findMany({
            where: { ...period, enrollmentId: { in: reachedIds } },
            select: { enrollmentId: true, status: true },
        }),
        // Las sueltas no están en el `in` de arriba, y el índice único tampoco las
        // alcanza: Postgres no considera iguales dos NULL (FIN-22).
        db.fee.findMany({
            where: { ...period, enrollmentId: null, studentId: { in: studentIds } },
            select: { studentId: true },
        }),
        db.feeDeletion.findMany({
            // La que se repuso ya no está borrada (FEAT-26).
            where: { ...period, studentId: { in: studentIds }, restoredAt: null },
            select: { studentId: true },
        }),
    ]);

    // La anulada (FIN-33) también ocupa el período —no se vuelve a emitir—, pero
    // se cuenta con las borradas: para quien regenera, es una cuota que se sacó.
    const issued = new Set(existingFees.filter(f => f.status !== "CANCELLED").map(f => f.enrollmentId));
    const cancelled = new Set(existingFees.filter(f => f.status === "CANCELLED").map(f => f.enrollmentId));
    const withLooseFee = new Set(looseFees.map(f => f.studentId));
    const withDeletedFee = new Set(deletions.map(d => d.studentId));

    // Alumnos, no inscripciones: es el número que el operador tiene que ir a
    // mirar. Si uno tuviera dos inscripciones, sigue siendo un solo caso.
    const skippedLoose = new Set<string>();
    const skippedDeleted = new Set<string>();
    const outOfPeriodStudents = new Set<string>();
    const outOfPeriodCourses = new Set<string>();
    const fees: Prisma.FeeCreateManyInput[] = [];

    for (const enrollment of enrollments) {
        if (issued.has(enrollment.id)) continue;

        if (cancelled.has(enrollment.id)) {
            skippedDeleted.add(enrollment.studentId);
            continue;
        }

        const price = enrollment.customMonthlyPrice ?? enrollment.course.monthlyPrice;

        // El curso no se dicta ese mes (FIN-16). Va antes que la suelta y la
        // borrada: si el curso no se dicta, esas no son la razón.
        if (!courseRunsInMonth(enrollment.course, { year, month })) {
            if (price > 0) {
                outOfPeriodStudents.add(enrollment.studentId);
                outOfPeriodCourses.add(enrollment.course.id);
            }
            continue;
        }

        // La cuota suelta es la buena, pero no sabemos de qué inscripción es: ni
        // se emite otra ni se la vincula acá (FIN-22). Se revisa a mano.
        if (withLooseFee.has(enrollment.studentId)) {
            skippedLoose.add(enrollment.studentId);
            continue;
        }

        if (withDeletedFee.has(enrollment.studentId)) {
            skippedDeleted.add(enrollment.studentId);
            continue;
        }

        if (price <= 0) continue;

        fees.push({
            studentId: enrollment.studentId,
            enrollmentId: enrollment.id,
            type: "MONTHLY",
            originalAmount: price,
            paidAmount: 0,
            status: "PENDING",
            month,
            year,
            instituteId,
        });
    }

    return {
        fees,
        skippedLoose: skippedLoose.size,
        skippedDeleted: skippedDeleted.size,
        outOfPeriod: { students: outOfPeriodStudents.size, courses: outOfPeriodCourses.size },
    };
}
