import { Prisma } from "@prisma/client";
import { instituteToday } from "@/lib/dates";

/**
 * Cuándo una cuota es deuda. Dos cosas emitidas todavía no lo son: el derecho de
 * examen antes del examen, y la cuota de un mes que no llegó.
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
 * Lo mismo que `feeStanding`, como filtro de Prisma: se suma al `where` de una
 * consulta de cuotas para dejar afuera lo que todavía no es deuda.
 *
 * - el derecho de examen que no venció (`UPCOMING`);
 * - la cuota de una salida que todavía no pasó (`UPCOMING`, FEAT-36);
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
 * - `UPCOMING`: derecho de examen que todavía no venció, o cuota de una salida que
 *   todavía no pasó. Pago futuro.
 * - `OVERDUE`: de un mes anterior al actual, o de una salida que ya pasó. Deuda.
 * - `CURRENT`: del mes en curso.
 * - `LATER`: cuota de un mes que todavía no llegó, ya emitida. No es deuda.
 *
 * `Fee.month` va de 1 a 12 —0 para matrículas y exámenes—, y el mes actual se
 * cuenta igual. Antes estas pantallas lo comparaban con `dayjs().month()`, que va
 * de 0 a 11: la cuota impaga del mes anterior figuraba como «del mes en curso» y
 * la del mes en curso no entraba en ninguno de los dos totales.
 */
export type FeeStanding = "UPCOMING" | "OVERDUE" | "CURRENT" | "LATER";

export function feeStanding(
    fee: {
        type: string;
        month: number;
        year: number;
        dueDate?: Date | null;
        enrollment?: { course?: { examDate?: Date | null } | null } | null;
    },
    today: Date = instituteToday()
): FeeStanding {
    if (isUpcomingExamFee(fee, fee.enrollment?.course?.examDate, today)) return "UPCOMING";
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
 * **Lo que todavía no es deuda no se elige solo** —la cuota de un mes que no llegó y
 * el derecho de examen, que se va pagando de a partes—. Si el alumno está al día,
 * quien cobra dice qué está cobrando. Dos de esos cuatro cobros anulados se hicieron
 * menos de un minuto después de cobrar noviembre: no era un problema de orden.
 */
export function orderForCollection<
    T extends {
        type: string;
        month: number;
        year: number;
        dueDate?: Date | null;
        enrollment?: { course?: { examDate?: Date | null } | null } | null;
    }
>(fees: T[], today: Date = instituteToday()): { fees: T[]; suggested: T | null } {
    const rank: Record<FeeStanding, number> = { OVERDUE: 0, CURRENT: 0, LATER: 1, UPCOMING: 2 };
    // Cuándo vence, contado en meses. La cuota, desde que empieza su mes. La matrícula va
    // con mes 0: antes que las cuotas de su año. El derecho de examen también tiene mes 0,
    // pero vence el día del examen: después que la cuota de ese mes. La salida, igual,
    // el día de la salida.
    const due = (fee: T) => {
        const examDate = fee.type === "EXAM" ? fee.enrollment?.course?.examDate
            : fee.type === "OUTING" ? fee.dueDate
            : null;
        return examDate
            ? examDate.getUTCFullYear() * 12 + examDate.getUTCMonth() + 1 + examDate.getUTCDate() / 32
            : fee.year * 12 + fee.month;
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
