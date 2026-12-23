import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import prisma from "@/lib/prisma";
import type { StaffContext } from "@/lib/authz";
import { Navbar } from "@/components/layout/Navbar";
import { courseSchoolYear, DRAFT, sameWeekdayInYear, schedulesInWords } from "@/lib/courseDraft";
import { dayFromKey, dayKey, formatDate } from "@/lib/dates";
import { enrollmentFeeStates, usualEnrollmentPrice } from "@/lib/enrollmentFees";
import { STUDENT_STATUS } from "@/lib/studentStatus";
import { formatCurrency } from "@/lib/utils";
import { DraftEditor, type PreviousCourse } from "./DraftEditor";

/**
 * La pantalla de un curso en borrador (FEAT-40), en la misma dirección que después
 * tiene el curso. La abren sólo Dirección y secretaría: lo decide la página del
 * curso, que es quien la dibuja.
 *
 * Lo del curso anterior —los días, la docente, el aula, las fechas— se muestra al
 * lado de cada campo y se carga con «Usar». Nada viene puesto: si viniera, parecería
 * definido.
 */
export async function DraftCoursePage({ courseId, auth }: { courseId: string; auth: StaffContext }) {
    const course = await prisma.course.findUnique({
        where: { id: courseId },
        include: {
            schedules: { select: { id: true, dayOfWeek: true, startTime: true, endTime: true } },
            enrollments: {
                where: { status: DRAFT, student: { status: STUDENT_STATUS.ACTIVE } },
                select: { id: true, student: { select: { id: true, name: true } } },
                orderBy: { student: { name: "asc" } },
            },
            previousCourse: {
                select: {
                    id: true, name: true, startDate: true, endDate: true, createdAt: true, monthlyPrice: true, enrollmentPrice: true,
                    teacher: { select: { id: true, name: true } },
                    classroom: { select: { id: true, name: true } },
                    schedules: { select: { dayOfWeek: true, startTime: true, endTime: true } },
                },
            },
        },
    });
    if (!course || course.instituteId !== auth.instituteId || course.status !== DRAFT) redirect("/courses?tab=drafts");

    const instituteId = auth.instituteId;
    const year = courseSchoolYear(course);

    const [teachers, classrooms, levels, students, fees, usualPrice] = await Promise.all([
        prisma.user.findMany({
            where: { instituteId, status: "ACTIVE", roles: { has: "TEACHER" } },
            select: { id: true, name: true },
            orderBy: { name: "asc" },
        }),
        prisma.classroom.findMany({ where: { instituteId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
        prisma.level.findMany({ where: { instituteId }, select: { name: true }, orderBy: { name: "asc" } }),
        prisma.student.findMany({
            where: { instituteId, status: STUDENT_STATUS.ACTIVE },
            select: {
                id: true,
                name: true,
                enrollments: {
                    where: { status: { in: ["ACTIVE", "FINISHED"] } },
                    select: { course: { select: { name: true } } },
                    orderBy: { enrolledAt: "desc" },
                    take: 1,
                },
            },
            orderBy: { name: "asc" },
        }),
        enrollmentFeeStates(prisma, { instituteId, studentIds: course.enrollments.map((e) => e.student.id), year }),
        usualEnrollmentPrice(prisma, { instituteId, year }),
    ]);

    // El docente que se dio de baja mientras tanto cuenta como sin definir.
    const teacherId = teachers.some((t) => t.id === course.teacherId) ? course.teacherId : null;
    const inCourse = new Set(course.enrollments.map((e) => e.student.id));

    return (
        <div className="min-h-screen bg-background text-foreground">
            <Navbar currentActiveRole={auth.activeRole} />

            <main className="container mx-auto px-4 sm:px-6 py-8 pb-20 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Link href="/courses?tab=drafts" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Volver a Borradores
                </Link>

                <DraftEditor
                    course={{
                        id: course.id,
                        name: course.name,
                        level: course.level,
                        color: course.color,
                        teacherId,
                        classroomId: course.classroomId,
                        startDate: course.startDate ? dayKey(course.startDate) : null,
                        endDate: course.endDate ? dayKey(course.endDate) : null,
                        monthlyPrice: course.monthlyPrice,
                        enrollmentPrice: course.enrollmentPrice,
                    }}
                    year={year}
                    schedules={course.schedules}
                    previous={previousOf(course.previousCourse, year, new Set(teachers.map((t) => t.id)))}
                    enrollmentHint={enrollmentHint(course, usualPrice, year)}
                    teachers={teachers}
                    classrooms={classrooms}
                    levels={levels.map((l) => l.name)}
                    students={course.enrollments.map((e) => ({
                        enrollmentId: e.id,
                        id: e.student.id,
                        name: e.student.name,
                        fee: fees.get(e.student.id) ?? { kind: "none" as const },
                    }))}
                    candidates={students
                        .filter((s) => !inCourse.has(s.id))
                        .map((s) => ({ id: s.id, name: s.name, course: s.enrollments[0]?.course.name ?? "" }))}
                />
            </main>
        </div>
    );
}

interface PreviousRow {
    id: string;
    name: string;
    startDate: Date | null;
    endDate: Date | null;
    createdAt: Date;
    monthlyPrice: number;
    teacher: { id: string; name: string } | null;
    classroom: { id: string; name: string } | null;
    schedules: { dayOfWeek: number; startTime: string; endTime: string }[];
}

/** Lo del curso anterior, ya escrito como se lee al lado de cada campo. */
function previousOf(previous: PreviousRow | null, year: number, activeTeachers: Set<string>): PreviousCourse | null {
    if (!previous) return null;
    const previousYear = courseSchoolYear(previous);

    // «En 2026: 9 de marzo», y para usar, el mismo día de la semana un año después.
    const day = (date: Date | null) => {
        if (!date) return null;
        const suggested = previousYear < year ? sameWeekdayInYear(date, year) : null;
        return {
            was: formatDate(date, "day", "dayMonthLong"),
            suggested: !suggested ? null : {
                key: suggested,
                label: formatDate(dayFromKey(suggested), "day", "numericFull"),
                spoken: `${formatDate(dayFromKey(suggested), "day", "weekdayDayMonth")} de ${year}`,
            },
        };
    };

    return {
        id: previous.id,
        name: previous.name,
        year: previousYear,
        schedules: schedulesInWords(previous.schedules),
        // La que ya no trabaja en el instituto se nombra, pero no se ofrece.
        teacher: previous.teacher && { ...previous.teacher, available: activeTeachers.has(previous.teacher.id) },
        classroom: previous.classroom,
        start: day(previous.startDate),
        end: day(previous.endDate),
        monthlyPrice: previous.monthlyPrice,
    };
}

function enrollmentHint(
    course: { enrollmentPrice: number; previousCourse: { enrollmentPrice: number; startDate: Date | null; createdAt: Date } | null },
    usual: number | null,
    year: number
): string {
    if (usual !== null) {
        return usual === course.enrollmentPrice
            ? `La que se está cobrando para ${year}.`
            : `Para ${year} se está cobrando $${formatCurrency(usual)}.`;
    }
    const previous = course.previousCourse;
    if (previous && previous.enrollmentPrice > 0) {
        return `En ${courseSchoolYear(previous)}: $${formatCurrency(previous.enrollmentPrice)}`;
    }
    return "Si el curso no la cobra, dejala vacía.";
}
