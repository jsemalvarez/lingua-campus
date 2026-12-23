import prisma from "@/lib/prisma";
import { courseSchoolYear, DRAFT, PUBLISHED_COURSE_STATUSES } from "@/lib/courseDraft";

/**
 * A dónde siguió cada alumno de un curso terminado (FEAT-40).
 *
 * Se lee de sus inscripciones y no de un vínculo guardado: al alumno se lo puede
 * pasar a otro grupo, sumar a uno que venía de otro curso o anotar a mano, y todas
 * son formas de seguir. Es la que vale para el instituto: está o no está en un curso
 * del año que viene.
 *
 * Un curso «sigue» a otro si es un borrador o si empieza después de que el otro
 * terminó. Así el que hace dos cursos en el mismo año no figura como que ya siguió.
 */
export interface NextCourse {
    id: string;
    name: string;
    level: string | null;
    status: string;
    year: number;
    startDate: Date | null;
}

export async function nextCourses(
    course: { id: string; instituteId: string; startDate: Date | null; endDate: Date | null },
    studentIds: string[]
): Promise<{ byStudent: Map<string, NextCourse>; courses: NextCourse[] }> {
    const after = course.endDate ?? course.startDate;
    const isNext = {
        id: { not: course.id },
        instituteId: course.instituteId,
        OR: [
            { status: DRAFT },
            ...(after ? [{ status: { in: [...PUBLISHED_COURSE_STATUSES] }, startDate: { gt: after } }] : []),
        ],
    };
    const select = { id: true, name: true, level: true, status: true, startDate: true, createdAt: true, previousCourseId: true };

    const [enrollments, own] = await Promise.all([
        prisma.enrollment.findMany({
            where: { studentId: { in: studentIds }, status: { in: [DRAFT, ...PUBLISHED_COURSE_STATUSES] }, course: isNext },
            select: { studentId: true, course: { select } },
        }),
        // El que salió de este curso aparece aunque todavía no tenga a nadie.
        prisma.course.findMany({ where: { ...isNext, previousCourseId: course.id }, select }),
    ]);

    const toNext = (c: (typeof own)[number]): NextCourse => ({
        id: c.id, name: c.name, level: c.level, status: c.status, startDate: c.startDate, year: courseSchoolYear(c),
    });

    // Si un alumno está en más de uno, manda el que salió de este curso y, si no, el que empieza antes.
    const ranked = [...enrollments].sort((a, b) =>
        Number(b.course.previousCourseId === course.id) - Number(a.course.previousCourseId === course.id)
        || (a.course.startDate?.getTime() ?? Infinity) - (b.course.startDate?.getTime() ?? Infinity)
    );
    const byStudent = new Map<string, NextCourse>();
    for (const e of ranked) if (!byStudent.has(e.studentId)) byStudent.set(e.studentId, toNext(e.course));

    const courses = new Map<string, NextCourse>(own.map((c) => [c.id, toNext(c)]));
    for (const c of byStudent.values()) courses.set(c.id, c);
    return { byStudent, courses: [...courses.values()].sort((a, b) => a.name.localeCompare(b.name, "es")) };
}
