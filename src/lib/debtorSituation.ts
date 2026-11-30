/**
 * La situación de un alumno con deuda, para Deudores (FIN-09, decidido el 26/11).
 *
 * Deudores mira la situación **del alumno**, no el curso de cada cuota: la cuota
 * del que terminó el curso en 2026 y vuelve a cursar en 2027 es de un curso
 * terminado, pero él está cursando. Lo único que saca su deuda de la vista por
 * defecto es que el instituto lo archive.
 *
 * El sistema dice lo que sabe. Del que terminó y no se volvió a inscribir no dice
 * que no vuelve —eso no lo sabe—: cuando empieza el año siguiente dice que no
 * tiene curso este año.
 */

export type DebtorSituation = {
    label: string;
    tone: "active" | "neutral" | "warning";
};

type SituationEnrollment = {
    status: string;
    enrolledAt: Date;
    course: { startDate: Date | null; endDate: Date | null };
};

/** El año del curso: el de su fin y, si no lo tiene, el de su inicio. */
function courseYear(course: SituationEnrollment["course"]): number | null {
    const date = course.endDate ?? course.startDate;
    return date ? date.getUTCFullYear() : null;
}

export function debtorSituation(
    student: { status: string; enrollments: SituationEnrollment[] },
    currentYear: number
): DebtorSituation {
    if (student.status === "ARCHIVED") return { label: "Archivado", tone: "neutral" };

    if (student.enrollments.some((e) => e.status === "ACTIVE")) {
        return { label: "Cursando", tone: "active" };
    }

    // La última inscripción que terminó, sea porque cerró el curso o porque lo dejó.
    const last = student.enrollments
        .filter((e) => e.status === "FINISHED" || e.status === "INCOMPLETE")
        .sort((a, b) => b.enrolledAt.getTime() - a.enrolledAt.getTime())[0];

    if (!last) return { label: "Sin curso", tone: "neutral" };

    const base = last.status === "FINISHED" ? "Terminó el curso" : "Dejó el curso";
    const year = courseYear(last.course);
    if (year !== null && year < currentYear) {
        return { label: `${base} y no tiene curso este año`, tone: "warning" };
    }
    return { label: base, tone: "neutral" };
}
