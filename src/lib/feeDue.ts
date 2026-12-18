import { Prisma } from "@prisma/client";
import { instituteToday } from "@/lib/dates";

/**
 * Cuándo una cuota es deuda. Lo emitido que todavía no lo es: el derecho de examen
 * antes del examen, la cuota de una salida antes de la salida, la matrícula antes de
 * que empiece el curso y la cuota de un mes que no llegó.
 *
 * El derecho de examen:
 *
 * Vence el día del examen final de su curso (`Course.examDate`). Hasta ese día
 * —incluido— es un **pago futuro**: las familias lo van pagando de a partes
 * durante el año para llegar con el examen cubierto, y mostrarlo como deuda
 * morosa desde que se emite era decirles que debían algo que todavía no debían.
 * Si el curso no tiene fecha cargada, tampoco es deuda: no hay de qué vencer.
 *
 * La regla vive acá y en ningún otro lado. Cada pantalla que suma deuda —el
 * portal de las familias, el campus del alumno, Finanzas, Deudores— la toma de
 * este módulo, para que ninguna diga que debe lo que otra dice que no.
 *
 * Un derecho de examen sin inscripción no tiene curso del que leer la fecha, y
 * queda como estaba: deuda. Hoy no hay ninguno.
 */
export function isUpcomingExamFee(
    fee: { type: string },
    examDate: Date | null | undefined,
    today: Date = instituteToday()
): boolean {
    if (fee.type !== "EXAM") return false;
    if (!examDate) return true;
    return examDate.getTime() >= today.getTime();
}

/**
 * La cuota de una salida (FEAT-36) es lo mismo que el derecho de examen: un pago
 * futuro hasta el día de la salida —incluido—, que lleva en `Fee.dueDate`. Al día
 * siguiente, si sigue impaga, es deuda en todos lados.
 */
export function isUpcomingOutingFee(
    fee: { type: string; dueDate?: Date | null },
    today: Date = instituteToday()
): boolean {
    if (fee.type !== "OUTING") return false;
    if (!fee.dueDate) return true;
    return fee.dueDate.getTime() >= today.getTime();
}

/**
 * La matrícula es un pago futuro hasta que empieza el curso, y **el día que empieza
 * ya es deuda** (FIN-38). En eso no es como el examen, que es futuro hasta su día
 * incluido. La del año que viene se paga por adelantado y de a partes; antes pasaba
 * sola a deuda morosa el 1° de enero, con el curso empezando en marzo.
 *
 * - **Sin curso** —la anticipada, que se ata al inscribir al alumno— no hay fecha de
 *   la que vencer, igual que el examen sin fecha. Tampoco si el curso no la tiene.
 * - **La de un año que no llegó** no es deuda aunque su curso ya haya empezado. No
 *   debería darse: la matrícula se ata a cursos que empiezan en su año (FIN-14).
 */
export function isUpcomingEnrollmentFee(
    fee: { type: string; year: number },
    courseStart: Date | null | undefined,
    today: Date = instituteToday()
): boolean {
    if (fee.type !== "ENROLLMENT") return false;
    if (!courseStart) return true;
    return fee.year > today.getUTCFullYear() || courseStart.getTime() > today.getTime();
}

/**
 * De una cuota, lo que hace falta para saber cuándo deja de ser un pago futuro. Las
 * dos fechas del curso son obligatorias a propósito: a la consulta que no las traiga,
 * la matrícula le daría siempre pago futuro, y así no compila.
 */
interface FeeWithDueDate {
    type: string;
    month: number;
    year: number;
    dueDate: Date | null;
    enrollment: { course: { examDate: Date | null; startDate: Date | null } } | null;
}

/**
 * La fecha que se le muestra a la familia en un pago futuro: el día del examen, el de
 * la salida o el que empieza el curso. `null` si todavía no hay, y también si la
 * matrícula del año que viene es de un curso que ya empezó: esa fecha ya pasó.
 */
export function upcomingFeeDate(fee: FeeWithDueDate, today: Date = instituteToday()): Date | null {
    if (fee.type === "OUTING") return fee.dueDate;
    if (fee.type === "EXAM") return fee.enrollment?.course.examDate ?? null;
    if (fee.type !== "ENROLLMENT") return null;
    const start = fee.enrollment?.course.startDate;
    return start && start.getTime() > today.getTime() ? start : null;
}

/**
 * Lo mismo que `feeStanding`, como filtro de Prisma: se suma al `where` de una
 * consulta de cuotas para dejar afuera lo que todavía no es deuda.
 *
 * - el derecho de examen que no venció (`UPCOMING`);
 * - la cuota de una salida que todavía no pasó (`UPCOMING`, FEAT-36);
 * - la matrícula de un curso que no empezó, o sin curso (`UPCOMING`, FIN-38);
 * - la cuota de un mes que todavía no llegó (`LATER`). Patricia puede generar
 *   noviembre y diciembre por adelantado, y eso no es deber noviembre en octubre.
 *
 * Las condiciones son el espejo exacto de `feeStanding`: si se toca una, se toca
 * la otra.
 */
export function excludeNotYetDueFees(today: Date = instituteToday()): Prisma.FeeWhereInput {
    const currentYear = today.getUTCFullYear();
    const currentMonth = today.getUTCMonth() + 1;

    return {
        AND: [
            {
                NOT: {
                    type: "EXAM",
                    enrollment: {
                        course: { OR: [{ examDate: null }, { examDate: { gte: today } }] }
                    }
                }
            },
            {
                NOT: {
                    type: "OUTING",
                    OR: [{ dueDate: null }, { dueDate: { gte: today } }]
                }
            },
            {
                NOT: {
                    type: "ENROLLMENT",
                    OR: [
                        { enrollmentId: null },
                        { year: { gt: currentYear } },
                        { enrollment: { course: { OR: [{ startDate: null }, { startDate: { gt: today } }] } } }
                    ]
                }
            },
            {
                NOT: {
                    OR: [
                        { year: { gt: currentYear } },
                        { year: currentYear, month: { gt: currentMonth } }
                    ]
                }
            }
        ]
    };
}

/**
 * Dónde cae una cuota impaga en el estado de cuenta que ven las familias y los
 * alumnos adultos:
 *
 * - `UPCOMING`: derecho de examen que todavía no venció, cuota de una salida que
 *   todavía no pasó, o matrícula de un curso que todavía no empezó. Pago futuro.
 * - `OVERDUE`: de un mes anterior al actual, de una salida que ya pasó, o matrícula
 *   de un curso que ya empezó. Deuda.
 * - `CURRENT`: del mes en curso.
 * - `LATER`: cuota de un mes que todavía no llegó, ya emitida. No es deuda.
 *
 * `Fee.month` va de 1 a 12 —0 para matrículas y exámenes—, y el mes actual se
 * cuenta igual. Antes estas pantallas lo comparaban con `dayjs().month()`, que va
 * de 0 a 11: la cuota impaga del mes anterior figuraba como «del mes en curso» y
 * la del mes en curso no entraba en ninguno de los dos totales.
 */
export type FeeStanding = "UPCOMING" | "OVERDUE" | "CURRENT" | "LATER";

export function feeStanding(fee: FeeWithDueDate, today: Date = instituteToday()): FeeStanding {
    if (isUpcomingExamFee(fee, fee.enrollment?.course.examDate, today)) return "UPCOMING";
    if (isUpcomingEnrollmentFee(fee, fee.enrollment?.course.startDate, today)) return "UPCOMING";
    if (fee.type === "OUTING") return isUpcomingOutingFee(fee, today) ? "UPCOMING" : "OVERDUE";

    const currentYear = today.getUTCFullYear();
    const currentMonth = today.getUTCMonth() + 1;
    if (fee.year < currentYear || (fee.year === currentYear && fee.month < currentMonth)) return "OVERDUE";
    if (fee.year === currentYear && fee.month === currentMonth) return "CURRENT";
    return "LATER";
}

/**
 * En qué orden se ofrecen las cuotas al cobrar, y cuál queda elegida sola.
 *
 * **Primero lo que se debe, de lo más viejo a lo más nuevo.** Antes iba al revés, y
 * con diciembre generado por adelantado el formulario se abría en diciembre con
 * noviembre impago: de los cinco cobros de diciembre hechos del 7 al 19/11, cuatro
 * se anularon (FIN-35).
 *
 * **Lo que todavía no es deuda no se elige solo** —la cuota de un mes que no llegó, el
 * derecho de examen y la matrícula adelantada, que se van pagando de a partes—. Si el
 * alumno está al día, quien cobra dice qué está cobrando. Dos de esos cuatro cobros
 * anulados se hicieron menos de un minuto después de cobrar noviembre: no era un
 * problema de orden.
 */
export function orderForCollection<T extends FeeWithDueDate>(
    fees: T[],
    today: Date = instituteToday()
): { fees: T[]; suggested: T | null } {
    const rank: Record<FeeStanding, number> = { OVERDUE: 0, CURRENT: 0, LATER: 1, UPCOMING: 2 };
    // Cuándo vence, contado en meses. La cuota, desde que empieza su mes. La matrícula va
    // con mes 0: antes que las cuotas de su año. El derecho de examen también tiene mes 0,
    // pero vence el día del examen: después que la cuota de ese mes. La salida, igual,
    // el día de la salida, y la matrícula adelantada, el día que empieza el curso; si
    // todavía no tiene curso, cuenta desde enero de su año.
    const due = (fee: T) => {
        const date = upcomingFeeDate(fee, today);
        if (date) return date.getUTCFullYear() * 12 + date.getUTCMonth() + 1 + date.getUTCDate() / 32;
        const noDate = isUpcomingEnrollmentFee(fee, fee.enrollment?.course.startDate, today);
        return fee.year * 12 + (noDate ? 1 : fee.month);
    };

    const sorted = [...fees].sort(
        (a, b) => rank[feeStanding(a, today)] - rank[feeStanding(b, today)] || due(a) - due(b)
    );
    const first = sorted[0];
    return { fees: sorted, suggested: first && rank[feeStanding(first, today)] === 0 ? first : null };
}

/**
 * Deja la clase del examen final del curso en la fecha del examen.
 *
 * Sin fecha no hace nada: antes la clase se creaba con el día en que se cargaba
 * el examen, que no es cuándo se rinde. Con fecha, la crea si no está o la mueve
 * si cambió. Se identifica por `finalExam` y no por el tipo, porque las
 * evaluaciones de unidad también son `EXAM`.
 */
export async function syncFinalExamLesson(
    tx: Prisma.TransactionClient,
    courseId: string,
    examDate: Date | null
): Promise<void> {
    for (const write of await finalExamLessonWrites(tx, courseId, examDate)) {
        await write;
    }
}

/**
 * Lo mismo que `syncFinalExamLesson`, pero lee ahora y devuelve la escritura sin
 * ejecutarla —ninguna o una—, para sumarla a un lote de `$transaction([...])`.
 * Va en un arreglo y no suelta porque una consulta de Prisma es un *thenable*:
 * devuelta directo desde una función `async`, se ejecutaría al resolverse.
 */
export async function finalExamLessonWrites(
    db: Prisma.TransactionClient,
    courseId: string,
    examDate: Date | null
): Promise<Prisma.PrismaPromise<unknown>[]> {
    if (!examDate) return [];

    const lesson = await db.lesson.findFirst({
        where: { courseId, finalExam: true, status: "ACTIVE" }
    });

    if (!lesson) {
        return [db.lesson.create({
            data: {
                courseId,
                type: "EXAM",
                finalExam: true,
                date: examDate,
                topic: "Examen Final",
                content: "Generado automáticamente por el registro de exámenes finales."
            }
        })];
    }
    if (lesson.date.getTime() !== examDate.getTime()) {
        return [db.lesson.update({ where: { id: lesson.id }, data: { date: examDate } })];
    }
    return [];
}
