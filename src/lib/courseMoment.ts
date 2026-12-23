import { dateParts, dayFromKey, formatDate, instituteToday } from "@/lib/dates";
import { familyCourseName } from "@/lib/courseLabel";

/**
 * En qué curso está un alumno, para lo que ven él y su familia (FEAT-40).
 *
 * Entre diciembre y marzo un alumno puede tener dos inscripciones a la vez: la del
 * curso que terminó y la del que empieza en marzo, que ya figura activa. Tomar la
 * primera activa hacía que la familia leyera «Curso Activo: Children 3» tres meses
 * antes de la primera clase, y nada si el siguiente todavía no estaba.
 *
 * - `current`: los que está cursando. Un curso sin fecha de inicio cuenta como en
 *   curso: no hay con qué decir que es del futuro.
 * - `finished`: el último que terminó.
 * - `upcoming`: el próximo a empezar.
 *
 * Recibe sólo inscripciones de cursos publicados (`COURSE_MEMBER_STATUSES`): los
 * borradores no llegan hasta acá.
 */
interface MomentCourse {
    name: string;
    level?: string | null;
    startDate: Date | null;
    endDate: Date | null;
}

export interface CourseMoment<E> {
    current: E[];
    finished: E | null;
    upcoming: E | null;
    /**
     * De los que se habla al mostrar cómo le va: los que cursa; si no, el que terminó;
     * y si es nuevo, el que va a empezar. Vacío si no tuvo ninguno.
     */
    shown: E[];
}

export function courseMoment<E extends { status: string; course: MomentCourse }>(
    enrollments: E[],
    today: Date = instituteToday()
): CourseMoment<E> {
    const time = (d: Date | null) => d?.getTime() ?? 0;
    const active = enrollments.filter((e) => e.status === "ACTIVE");
    const notStarted = (e: E) => e.course.startDate !== null && e.course.startDate > today;

    const current = active.filter((e) => !notStarted(e));
    const finished = enrollments
        .filter((e) => e.status === "FINISHED")
        .sort((a, b) => time(b.course.endDate ?? b.course.startDate) - time(a.course.endDate ?? a.course.startDate))[0] ?? null;
    const upcoming = active
        .filter(notStarted)
        .sort((a, b) => time(a.course.startDate) - time(b.course.startDate))[0] ?? null;
    const shown = current.length > 0 ? current : [finished ?? upcoming].filter((e): e is E => e !== null);

    return { current, finished, upcoming, shown };
}

/**
 * Desde cuándo se cuenta la asistencia: el 1 de enero del año de los cursos que se
 * muestran. En marzo empieza de cero y no arrastra la del año anterior.
 *
 * Va por año y no por curso: al que cambia de curso a mitad de año las clases que ya
 * tomó le quedan en el curso viejo, y filtrando por curso su familia dejaría de verlas.
 * Sin fecha de inicio no hay con qué cortar, y se cuenta todo.
 */
export function attendanceSince(shown: { course: MomentCourse }[]): Date | null {
    const years = shown.map((e) => (e.course.startDate ? dateParts(e.course.startDate, "day").year : null));
    if (years.length === 0 || years.some((y) => y === null)) return null;
    return dayFromKey(`${Math.min(...(years as number[]))}-01-01`);
}

/** «8 de marzo», y con el año si no es el de hoy ni el que viene enseguida. */
function dayInWords(date: Date, today: Date): string {
    const near = Math.abs(date.getTime() - today.getTime()) < 200 * 24 * 60 * 60 * 1000;
    return formatDate(date, "day", near ? "dayMonthLong" : "long");
}

/** «Empieza el 8 de marzo». */
export function startsText(course: MomentCourse, today: Date = instituteToday()): string | null {
    return course.startDate ? `Empieza el ${dayInWords(course.startDate, today)}` : null;
}

/**
 * Lo mismo, pero sólo si todavía no empezó. Para el personal: desde que el curso de
 * marzo se publica en diciembre, figura en la lista al lado de los que se están dictando.
 */
export function notStartedText(course: MomentCourse, today: Date = instituteToday()): string | null {
    return course.startDate && course.startDate > today ? startsText(course, today) : null;
}

/** «Terminó el 18 de diciembre». Si se cerró antes de su fecha de fin, no se dice ninguna. */
export function endedText(course: MomentCourse, today: Date = instituteToday()): string | null {
    return course.endDate && course.endDate <= today ? `Terminó el ${dayInWords(course.endDate, today)}` : null;
}

/** «En 2027 sigue en Children 3», o «Sigue en Children 3» si es dentro del mismo año. */
export function continuesText(from: MomentCourse | null, to: MomentCourse): string {
    const year = (c: MomentCourse | null) => (c?.startDate ? dateParts(c.startDate, "day").year : null);
    const next = year(to);
    return next !== null && next !== year(from) ? `En ${next} sigue en ${familyCourseName(to)}` : `Sigue en ${familyCourseName(to)}`;
}
