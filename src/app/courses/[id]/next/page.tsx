import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import prisma from "@/lib/prisma";
import { INSTITUTE_ADMINS, requireRole } from "@/lib/authz";
import { Navbar } from "@/components/layout/Navbar";
import { nextCourses } from "@/lib/courseContinuation";
import { courseSchoolYear, DRAFT, nextLevel, suggestedCourseName, upcomingSchoolYear } from "@/lib/courseDraft";
import { instituteToday } from "@/lib/dates";
import { enrollmentFeeStates } from "@/lib/enrollmentFees";
import { STUDENT_STATUS } from "@/lib/studentStatus";
import { NextCourseForm } from "./NextCourseForm";

/**
 * «El curso que sigue» (FEAT-40): de un curso terminado, a qué curso pasan sus
 * alumnos y quiénes. Crea el borrador del año que viene o los suma a uno que ya
 * está, que es como se juntan dos grupos.
 */
export default async function NextCoursePage({ params, searchParams }: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ a?: string }>;
}) {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) redirect("/courses");

    const { id } = await params;
    const { a: target } = await searchParams;

    const course = await prisma.course.findUnique({
        where: { id },
        select: {
            id: true, name: true, level: true, status: true, instituteId: true, startDate: true, endDate: true, createdAt: true, enrollmentPrice: true,
            enrollments: {
                where: { status: "FINISHED", student: { status: STUDENT_STATUS.ACTIVE } },
                select: { student: { select: { id: true, name: true, _count: { select: { guardianLinks: true } } } } },
                orderBy: { student: { name: "asc" } },
            },
        },
    });
    if (!course || course.instituteId !== auth.instituteId) redirect("/courses");
    if (course.status !== "FINISHED") redirect(`/courses/${id}`);

    const year = upcomingSchoolYear();
    const studentIds = course.enrollments.map((e) => e.student.id);

    const [levels, open, fees, next] = await Promise.all([
        prisma.level.findMany({
            where: { instituteId: auth.instituteId },
            select: { id: true, name: true, nextLevelId: true },
            orderBy: { name: "asc" },
        }),
        prisma.course.findMany({
            where: { instituteId: auth.instituteId, status: { in: [DRAFT, "ACTIVE"] } },
            select: {
                id: true, name: true, level: true, status: true, startDate: true, createdAt: true, enrollmentPrice: true,
                _count: { select: { enrollments: { where: { status: { in: [DRAFT, "ACTIVE"] }, student: { status: STUDENT_STATUS.ACTIVE } } } } },
                enrollments: { where: { studentId: { in: studentIds }, status: { in: [DRAFT, "ACTIVE"] } }, select: { studentId: true, status: true } },
            },
            orderBy: { name: "asc" },
        }),
        enrollmentFeeStates(prisma, { instituteId: auth.instituteId, studentIds, year }),
        nextCourses(course, studentIds),
    ]);

    const suggestion = nextLevel(levels, course.level);
    // Los cursos de ese año: los borradores, y los publicados que empiezan ese año.
    const existing = open.filter((c) => c.status === DRAFT || courseSchoolYear(c) === year);

    return (
        <div className="min-h-screen bg-background text-foreground">
            <Navbar currentActiveRole={auth.activeRole} />

            <main className="container mx-auto px-4 sm:px-6 py-8 pb-20 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Link href={`/courses/${id}`} className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Volver a {course.name}
                </Link>

                <NextCourseForm
                    course={{ id: course.id, name: course.name, level: course.level, year: courseSchoolYear(course) }}
                    year={year}
                    levels={levels.map((l) => l.name)}
                    suggestion={suggestion ? { level: suggestion.level.name, source: suggestion.source } : null}
                    suggestedNames={Object.fromEntries(levels.map((l) => [l.name, suggestedCourseName(course.name, course.level, l.name)]))}
                    existing={existing.map((c) => ({
                        id: c.id,
                        name: c.name,
                        level: c.level,
                        isDraft: c.status === DRAFT,
                        students: c._count.enrollments,
                        // Los de este curso que ya están ahí: con el mismo criterio con que se los suma.
                        members: c.enrollments.filter((e) => e.status === c.status).map((e) => e.studentId),
                        enrollmentPrice: c.enrollmentPrice,
                        started: !!c.startDate && c.startDate <= instituteToday(),
                    }))}
                    hasFamilies={course.enrollments.some((e) => e.student._count.guardianLinks > 0)}
                    initialTarget={existing.some((c) => c.id === target) ? target! : null}
                    students={course.enrollments.map(({ student }) => ({
                        id: student.id,
                        name: student.name,
                        fee: fees.get(student.id) ?? { kind: "none" as const },
                        already: next.byStudent.get(student.id)?.name ?? null,
                    }))}
                />
            </main>
        </div>
    );
}
