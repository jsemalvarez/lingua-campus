import { Suspense } from "react";
import { familyCourseName } from "@/lib/courseLabel";
import { NOT_DELETED } from "@/lib/studentStatus";
import { headers } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import {
    Users,
    BookOpen,
    DollarSign,
    GraduationCap,
    Clock,
    Plus,
    ClipboardCheck,
    Check
} from "lucide-react";
import prisma from "@/lib/prisma";
import Link from "next/link";
import { formatFeeLabel } from "@/lib/utils";
import { excludeNotYetDueFees } from "@/lib/feeDue";
import { formatDate, formatTime, instituteMonth, instituteToday, isMinorStudent, periodProgress } from "@/lib/dates";
import { StudentsChart } from "./components/StudentsChart";
import { AnnualFinanceChartServer } from "./components/AnnualFinanceChartServer";
import { PlaygroundChartServer } from "./components/PlaygroundChartServer";
import { SeasonStaffHeader } from "@/components/seasons/SeasonStaffHeader";

import { GuardianDashboardView } from "./components/GuardianDashboardView";
import { getActiveRole } from "@/lib/roles";
import { COURSE_MEMBER_STATUSES } from "@/lib/enrollmentStatus";
import { attendanceSince, courseMoment, endedText, notStartedText, startsText } from "@/lib/courseMoment";
import { INSTITUTE_STAFF, requireRole } from "@/lib/authz";
import { StudentDashboardV2View } from "./components/StudentDashboardV2View";
import { BirthdayWidgetServer, BirthdayWidgetTeacherServer } from "./components/BirthdayWidgetServer";
import { GUARDIAN_SECTIONS, recordActivity } from "@/lib/activity";
import { isScheduledPlaceholder } from "@/lib/practice/draft";
import { isPlanComplete } from "@/lib/lessonPlan/plan";

export default async function DashboardPage() {
    const session = await getServerSession(authOptions);

    // El `id` alimenta la búsqueda del alumno en la vista de estudiante; sin él
    // la consulta ni siquiera es válida para Prisma.
    if (!session?.user?.id) {
        redirect("/login");
    }

    const sessionUser = session.user;
    const userRoles = sessionUser.roles ?? [];
    const activeRole = await getActiveRole(userRoles);

    // ─── GUARDIAN View ───
    if (activeRole === "GUARDIAN") {
        const guardianId = sessionUser.id;

        // La portada del tutor. Es `/dashboard` y no `/guardian/dashboard`: el
        // menú del tutor apunta acá (FEAT-11).
        await recordActivity({
            subjectType: "USER",
            subjectId:   guardianId,
            instituteId: sessionUser.instituteId,
            roles:       userRoles,
            section:     GUARDIAN_SECTIONS.HOME,
        });

        const guardianLinks = await prisma.guardianStudentLink.findMany({
            where: { guardianId, student: NOT_DELETED },
            include: {
                student: {
                    select: {
                        id: true,
                        name: true,
                        institute: { select: { name: true } },
                        // También el que terminó: entre un año y el otro, la familia tiene
                        // que seguir leyendo en qué curso estuvo (FEAT-40).
                        enrollments: {
                            where: { status: { in: [...COURSE_MEMBER_STATUSES] } },
                            include: {
                                course: {
                                    select: {
                                        id: true,
                                        name: true,
                                        level: true,
                                        color: true,
                                        startDate: true,
                                        endDate: true,
                                        lessons: {
                                            where: { status: "ACTIVE", date: { gte: instituteToday() } },
                                            orderBy: { date: 'asc' },
                                            take: 5,
                                            select: { id: true, date: true, topic: true }
                                        }
                                    }
                                }
                            }
                        },
                        // Las últimas 10 marcas de cada hijo, sin las de clases borradas,
                        // como en el inicio del alumno y en el hub del tutor (BUG-21).
                        attendances: {
                            where: { lesson: { status: "ACTIVE" } },
                            orderBy: { lesson: { date: 'desc' } },
                            take: 10,
                            include: {
                                lesson: { select: { date: true, topic: true, course: { select: { name: true, level: true, color: true } } } }
                            }
                        },
                        grades: {
                            orderBy: { createdAt: 'desc' },
                            take: 5,
                            include: {
                                lesson: { select: { topic: true, course: { select: { color: true, name: true, level: true } } } }
                            }
                        },
                        // Lo que todavía no venció —examen antes del examen, matrícula antes del curso, meses que no llegaron— no es deuda (`feeDue.ts`).
                        // La anulada tampoco (FIN-33).
                        fees: {
                            where: { status: { notIn: ["PAID", "CANCELLED"] }, ...excludeNotYetDueFees() },
                            select: { originalAmount: true, paidAmount: true }
                        },
                        // Los informes que le toca firmar a este tutor y que todavía
                        // nadie firmó: alcanza con una firma (FEAT-09). Van en la
                        // portada para el que nunca abre Progreso (FEAT-32, B).
                        studentReports: {
                            where: {
                                publishedAt: { lte: new Date() },
                                signers: { some: { userId: guardianId } },
                                signatures: { none: {} }
                            },
                            select: {
                                id: true,
                                year: true,
                                periodIndex: true,
                                publishedAt: true,
                                course: { select: { name: true, level: true } },
                                template: { select: { periodLabels: true } }
                            }
                        }
                    }
                }
            }
        });

        if (guardianLinks.length === 0) {
            // No hay vinculación aún
            return (
                <div className="min-h-screen bg-background">
                    <Navbar currentActiveRole={activeRole} />
                    <main className="container mx-auto px-4 py-20 text-center">
                        <div className="max-w-md mx-auto space-y-4">
                            <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto">
                                <Users className="text-muted-foreground" size={32} />
                            </div>
                            <h2 className="text-2xl font-bold">Portal de Tutores</h2>
                            <p className="text-muted-foreground">
                                Todavía no tenés alumnos asociados a tu cuenta. Por favor, contactate con la secretaría del instituto.
                            </p>
                        </div>
                    </main>
                </div>
            );
        }

        const students = guardianLinks.map(({ student }) => {
            const moment = courseMoment(student.enrollments);
            const course = (moment.current[0] ?? moment.finished)?.course;
            return {
                id: student.id,
                name: student.name,
                institute: student.institute,
                fees: student.fees,
                courseName: course ? familyCourseName(course) : null,
                // «Children 3 empieza el 8 de marzo»
                upcomingText: moment.upcoming
                    ? `${familyCourseName(moment.upcoming.course)} ${startsText(moment.upcoming.course)!.toLowerCase()}`
                    : null,
            };
        });
        const instituteName = students[0]?.institute?.name || "Lingua Campus";

        // Flatten lessons
        const allLessons = guardianLinks.flatMap(l =>
            l.student.enrollments.filter(e => e.status === "ACTIVE").flatMap(e =>
                e.course.lessons.map(lesson => ({
                    ...lesson,
                    color: e.course.color,
                    course: { name: familyCourseName(e.course) },
                    studentName: l.student.name
                }))
            )
        ).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .slice(0, 6);

        // La asistencia va por hijo. Antes se aplanaban las marcas de todos y se
        // tomaban las últimas 10: dos hermanos compartían un solo porcentaje y los
        // renglones no decían de quién era cada clase (BUG-21).
        const attendanceByStudent = guardianLinks.map(l => ({
            studentId: l.student.id,
            studentName: l.student.name,
            attendances: l.student.attendances.map((att: any) => ({
                id: att.id,
                status: att.status,
                date: att.lesson.date,
                topic: att.lesson.topic,
            }))
        }));

        // Flatten grades
        const recentGrades = guardianLinks.flatMap(l =>
            l.student.grades.map((g: any) => ({
                id: g.id,
                score: g.score,
                feedback: g.feedback,
                createdAt: g.createdAt,
                topic: g.lesson.topic,
                courseName: familyCourseName(g.lesson.course),
                courseColor: g.lesson.course.color,
                studentName: l.student.name
            }))
        ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 5);

        // Un renglón por hijo, primero el del informe publicado más tarde; sus
        // períodos, del primero al último. El rótulo del período va sin el
        // paréntesis de meses —«1° Trimestre (Marzo/Abril/Mayo)»—, que en el
        // celular no entra en un botón.
        const currentYear = instituteMonth().year;
        const pendingReports = guardianLinks
            .filter(l => l.student.studentReports.length > 0)
            .map(l => {
                const reports = [...l.student.studentReports]
                    .sort((a, b) => a.year - b.year || a.periodIndex - b.periodIndex);
                const courses = [...new Set(reports.map(r => familyCourseName(r.course)))];
                return {
                    studentId: l.student.id,
                    studentName: l.student.name.trim(),
                    courseLabel: courses.join(" · "),
                    lastPublishedAt: Math.max(...reports.map(r => r.publishedAt!.getTime())),
                    reports: reports.map(r => {
                        const period = (r.template.periodLabels[r.periodIndex] ?? `Período ${r.periodIndex + 1}`)
                            .replace(/\s*\(.*\)\s*$/, "");
                        const course = courses.length > 1 ? `${familyCourseName(r.course)} · ` : "";
                        const year = r.year !== currentYear ? ` ${r.year}` : "";
                        return { id: r.id, label: `${course}${period}${year}` };
                    })
                };
            })
            .sort((a, b) => b.lastPublishedAt - a.lastPublishedAt);

        // Total Debt
        const totalDebt = students.flatMap(s => s.fees)
            .reduce((acc, fee) => acc + (fee.originalAmount - fee.paidAmount), 0);

        return (
            <div className="min-h-screen bg-background pb-20">
                <Navbar currentActiveRole={activeRole} />
                <GuardianDashboardView
                    guardianName={sessionUser.name || "Tutor"}
                    instituteName={instituteName}
                    students={students}
                    upcomingLessons={allLessons}
                    attendanceByStudent={attendanceByStudent}
                    pendingReports={pendingReports}
                    recentGrades={recentGrades}
                    totalDebt={totalDebt}
                />
            </div>
        );
    }

    // ─── STUDENT View ───
    if (activeRole === "STUDENT") {
        const student = await prisma.student.findUnique({
            where: { id: session.user.id },
            select: {
                id: true,
                name: true,
                birthDate: true,
                institute: { select: { name: true } },
                enrollments: {
                    where: { status: { in: [...COURSE_MEMBER_STATUSES] } },
                    include: {
                        course: {
                            include: {
                                teacher: { select: { name: true, avatarUrl: true } },
                                schedules: { orderBy: { dayOfWeek: 'asc' } }
                            }
                        }
                    }
                },
                // Sin las clases borradas: ver el comentario en academics/page.tsx
                attendances: {
                    where: { lesson: { status: "ACTIVE" } },
                    orderBy: { lesson: { date: 'desc' } },
                    take: 20,
                    include: {
                        lesson: {
                            include: {
                                course: { select: { name: true, level: true, color: true } }
                            }
                        }
                    }
                },
                grades: {
                    where: { lesson: { status: "ACTIVE" } },
                    orderBy: { createdAt: 'desc' },
                    take: 10,
                    include: {
                        lesson: { select: { topic: true, course: { select: { name: true, level: true, color: true } } } }
                    }
                }
            }
        });

        if (!student) redirect("/login");

        const courseIds = student.enrollments.filter(e => e.status === "ACTIVE").map(e => e.course.id);

        // Próximas clases de sus cursos
        const today = instituteToday();
        const lessonsFromToday = await prisma.lesson.findMany({
            where: {
                courseId: { in: courseIds },
                status: "ACTIVE",
                date: { gte: today }
            },
            orderBy: { date: 'asc' },
            take: 6,
            include: {
                course: {
                    include: {
                        teacher: { select: { name: true, avatarUrl: true } }
                    }
                },
                schedule: true
            }
        });
        // La de hoy que ya terminó no es «próxima» (BUG-40).
        const nowTime = formatTime(new Date());
        const upcomingLessons = lessonsFromToday.filter(
            l => l.date > today || !l.schedule || l.schedule.endTime > nowTime
        );

        // Estadísticas de asistencia: las del año del curso que se muestra, las mismas
        // que ve la familia (FEAT-40).
        const moment = courseMoment(student.enrollments, today);
        const since = attendanceSince(moment.shown);
        const ofTheYear = { status: "ACTIVE", ...(since ? { date: { gte: since } } : {}) };
        const totalAttendances = await prisma.attendance.count({
            where: { studentId: student.id, lesson: ofTheYear }
        });
        const presentCount = await prisma.attendance.count({
            where: { studentId: student.id, lesson: ofTheYear, status: { in: ["PRESENT", "LATE"] } }
        });

        // Horas totales (clases asistidas)
        let totalMinutes = 0;
        student.attendances.forEach(att => {
            if (att.status === "PRESENT" || att.status === "LATE") {
                const sched = att.lesson.scheduleId ? student.enrollments.flatMap(e => e.course.schedules).find(s => s.id === att.lesson.scheduleId) : null;
                if (sched) {
                    const [h1, m1] = sched.startTime.split(":").map(Number);
                    const [h2, m2] = sched.endTime.split(":").map(Number);
                    totalMinutes += (h2 * 60 + m2) - (h1 * 60 + m1);
                } else {
                    totalMinutes += 60; // Default 1 hour
                }
            }
        });
        const practiceHours = (totalMinutes / 60).toFixed(1);

        // Cuotas pendientes
        const pendingFeesCount = await prisma.fee.count({
            where: { studentId: student.id, status: { in: ["PENDING", "PARTIAL", "OVERDUE"] }, ...excludeNotYetDueFees() }
        });

        // Tareas pendientes
        const pendingTasks = [
            ...(pendingFeesCount > 0 ? [{ id: 'fees', title: `Pagar cuotas pendientes (${pendingFeesCount})`, type: 'FINANCE', dueDate: '' }] : []),
            ...upcomingLessons.filter(l => l.type === 'EXAM').map(l => ({
                id: l.id,
                title: `Examen: ${l.topic}`,
                type: 'ACADEMIC',
                dueDate: formatDate(l.date, "day", "numericFull")
            }))
        ];

        // Calcular edad
        const isMinor = isMinorStudent(student.birthDate);


        // Avance del curso principal: los días que pasaron entre su inicio y su
        // fin. No se mide con las clases: muchas docentes las cargan cuando las
        // dan, así que las dictadas son todas las cargadas y daba 100% (BUG-29).
        //
        // El principal es el que está cursando. Si no cursa ninguno, el que va a
        // empezar, y si tampoco, el que terminó: entre diciembre y marzo leía «En
        // este momento no estás cursando» (FEAT-40).
        const current = moment.current[0]?.course;
        const upcoming = current ? undefined : moment.upcoming?.course;
        const finished = current ? undefined : moment.finished?.course;
        const mainCourse = current ?? upcoming ?? finished ?? null;
        const courseLabel = upcoming ? "Tu próximo curso" : finished ? "Curso terminado" : "Tu Curso Actual";
        const courseNote = upcoming ? startsText(upcoming, today) : finished ? endedText(finished, today) : null;
        const finishedNote = upcoming && finished ? `Terminaste ${familyCourseName(finished)}` : null;

        const coursePercent = periodProgress(current?.startDate, current?.endDate);
        let courseTimeline: { percent: number; text: string } | null = null;
        if (coursePercent !== null && current?.endDate) {
            const end = formatDate(current.endDate, "day", "dayMonthLong");
            courseTimeline = { percent: coursePercent, text: today > current.endDate ? `Terminó el ${end}` : `Termina el ${end}` };
        }

        // Calcular promedio general (GPA)
        const allGrades = await prisma.grade.findMany({
            where: { studentId: student.id },
            select: { score: true }
        });

        const numericGrades = allGrades
            .map(g => parseFloat(g.score || ""))
            .filter(n => !isNaN(n));

        const averageGrade = numericGrades.length > 0
            ? (numericGrades.reduce((acc, curr) => acc + curr, 0) / numericGrades.length).toFixed(1)
            : null;

        return (
            <div className="min-h-screen bg-background pb-20">
                <Navbar currentActiveRole={activeRole} />
                <StudentDashboardV2View
                    student={student}
                    mainCourse={mainCourse}
                    courseLabel={courseLabel}
                    courseNote={courseNote}
                    finishedNote={finishedNote}
                    attendance={{ present: presentCount, total: totalAttendances }}
                    practiceHours={practiceHours}
                    upcomingLessons={upcomingLessons}
                    pendingTasks={pendingTasks}
                    isMinor={isMinor}
                    courseTimeline={courseTimeline}
                    averageGrade={averageGrade}
                />
            </div>
        );
    }

    // Flujo normal para Admin/Teacher
    const auth = await requireRole(INSTITUTE_STAFF);
    if (!auth) redirect("/admin/institutes");

    const user = await prisma.user.findUnique({
        where: { id: auth.userId },
        select: { id: true, name: true, instituteId: true, institute: { select: { name: true } } }
    });

    if (!user?.instituteId) redirect("/admin/institutes");

    const isActiveTeacher = activeRole === "TEACHER";

    const today = instituteToday();

    // ─── TEACHER-specific dashboard ───
    if (isActiveTeacher) {
        // Cursos asignados al profesor con sus horarios
        const teacherCourses = await prisma.course.findMany({
            where: { teacherId: user.id, instituteId: user.instituteId, status: "ACTIVE" },
            include: {
                schedules: {
                    select: { dayOfWeek: true, startTime: true, endTime: true, room: true },
                    orderBy: { dayOfWeek: 'asc' }
                }
            }
        });
        const teacherCourseIds = teacherCourses.map(c => c.id);

        // Estudiantes inscritos en sus cursos
        const myStudentsCount = await prisma.enrollment.count({
            where: {
                courseId: { in: teacherCourseIds },
                status: "ACTIVE",
                student: { status: "ACTIVE" }
            }
        });

        // Próximas clases solo de sus cursos, incluyendo horario y aula
        const myUpcomingLessons = await prisma.lesson.findMany({
            where: {
                courseId: { in: teacherCourseIds },
                status: "ACTIVE",
                date: { gte: today }
            },
            orderBy: { date: 'asc' },
            take: 10,
            include: {
                course: { select: { name: true, level: true, color: true } },
                schedule: { select: { startTime: true, endTime: true, room: true } },
                plan: { select: { chosen: true } },
                practice: { select: { isPublished: true, speakingPhrases: true, listeningText: true, chatScenario: true } }
            }
        });

        // Las clases que todavía no están armadas en sus cuatro momentos (PED-09).
        const lessonsToPrepare = myUpcomingLessons.filter(
            (lesson) => lesson.type === "CLASS" && !isPlanComplete(lesson.plan?.chosen ?? 0)
        ).length;

        const dayNames = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

        const teacherStats = [
            { label: "Mis Cursos", value: teacherCourses.length.toString(), icon: BookOpen, color: "text-purple-600", bg: "bg-purple-50" },
            { label: "Mis Estudiantes", value: myStudentsCount.toString(), icon: Users, color: "text-blue-600", bg: "bg-blue-50" },
        ];

        return (
            <div className="min-h-screen bg-background pb-24">
                <Navbar currentActiveRole={activeRole} />
                <main className="container mx-auto px-4 sm:px-6 py-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <SeasonStaffHeader
                        instituteName={user.institute?.name || "Instituto"}
                        title="Resumen de tus clases"
                        name={user.name.split(" ")[0]}
                    />

                    {/* Stats Grid */}
                    <div className="grid gap-4 md:grid-cols-2">
                        {teacherStats.map((stat, i) => (
                            <Card key={i} className="p-6 hover:shadow-md transition-shadow">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
                                        <h3 className="text-2xl font-bold mt-1">{stat.value}</h3>
                                    </div>
                                    <div className={`${stat.bg} ${stat.color} p-3 rounded-xl`}>
                                        <stat.icon size={24} />
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>

                    {/* Birthday Widget - Teacher */}
                    <Suspense fallback={<div className="h-32 rounded-xl bg-muted/40 animate-pulse" />}>
                        <BirthdayWidgetTeacherServer
                            instituteId={user.instituteId!}
                            courseIds={teacherCourseIds}
                        />
                    </Suspense>

                    <div className="grid gap-6 md:grid-cols-2">
                        {/* Mis Cursos */}
                        <Card className="p-6">
                            <h3 className="font-semibold text-lg flex items-center gap-2 mb-4">
                                <BookOpen className="text-purple-500" size={20} /> Mis Cursos
                            </h3>
                            <div className="space-y-3">
                                {teacherCourses.length === 0 ? (
                                    <p className="text-sm text-muted-foreground italic text-center py-4">No tenés cursos asignados actualmente.</p>
                                ) : teacherCourses.map((course) => (
                                    <Link key={course.id} href={`/courses/${course.id}`} className="block">
                                        <div className="p-3 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <p className="font-semibold text-sm">{course.name}</p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {course.level || "Sin nivel"}
                                                    </p>
                                                    {/* El de marzo figura desde que se publica, al lado de los de ahora (FEAT-40). */}
                                                    {notStartedText(course, today) && (
                                                        <p className="mt-0.5 text-xs font-semibold text-primary">{notStartedText(course, today)}</p>
                                                    )}
                                                </div>
                                            </div>
                                            {course.schedules.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5 mt-2">
                                                    {course.schedules.map((s, i) => (
                                                        <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium flex items-center gap-1">
                                                            <Clock size={10} /> {dayNames[s.dayOfWeek]} {s.startTime}–{s.endTime}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </Card>

                        {/* Próximas Clases del profesor */}
                        <Card className="p-6">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="font-semibold text-lg flex items-center gap-2">
                                    <Clock className="text-blue-500" size={20} /> Mis Próximas Clases
                                </h3>
                                {lessonsToPrepare > 0 && (
                                    <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-400">
                                        {lessonsToPrepare} para preparar
                                    </span>
                                )}
                            </div>
                            <div className="space-y-3">
                                {myUpcomingLessons.length === 0 ? (
                                    <div className="text-center py-8 space-y-3">
                                        <p className="text-sm text-muted-foreground italic">No hay clases programadas próximamente.</p>
                                        <p className="text-xs text-muted-foreground">Si ya configuraste los horarios de tus cursos, asegurate de generar la agenda.</p>
                                        <div className="pt-2">
                                            <Link href="/courses">
                                                <Button variant="outline" size="sm" className="text-xs">
                                                    Ir a mis cursos para generar agenda
                                                </Button>
                                            </Link>
                                        </div>
                                    </div>
                                ) : myUpcomingLessons.map((lesson) => {
                                    // Las clases se abren en su página (PED-09); los TP y
                                    // los exámenes no tienen, y siguen yendo al curso.
                                    const isClass = lesson.type === "CLASS";
                                    const href = isClass
                                        ? `/courses/${lesson.courseId}/lessons/${lesson.id}`
                                        : `/courses/${lesson.courseId}`;
                                    const withoutTopic = isClass && isScheduledPlaceholder(lesson.topic);
                                    const ready = isClass && isPlanComplete(lesson.plan?.chosen ?? 0);
                                    // Igual que el libro de temas: una práctica vaciada no cuenta.
                                    const practice = lesson.practice && (lesson.practice.speakingPhrases.length > 0 || !!lesson.practice.listeningText || !!lesson.practice.chatScenario)
                                        ? lesson.practice
                                        : null;

                                    return (
                                        <div
                                            key={lesson.id}
                                            className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border/50 hover:bg-muted/50 transition-all border-l-4 relative"
                                            style={{ borderLeftColor: lesson.course.color || "#3b82f6" }}
                                        >
                                            <Link href={href} className="flex min-w-0 flex-1 flex-col gap-1">
                                                <span className="flex items-baseline justify-between gap-2">
                                                    <span className="font-bold text-sm text-foreground/90 truncate">{lesson.course.level || lesson.course.name}</span>
                                                    <span className="text-[11px] font-semibold tabular-nums text-muted-foreground whitespace-nowrap">
                                                        {formatDate(lesson.date, "day", "numericDayMonth")}
                                                        {lesson.schedule?.startTime ? ` · ${lesson.schedule.startTime}` : ""}
                                                        {lesson.schedule?.room ? ` · ${lesson.schedule.room}` : ""}
                                                    </span>
                                                </span>
                                                {withoutTopic ? (
                                                    <span className="flex items-center gap-2">
                                                        <span className="text-[12px] italic text-muted-foreground line-clamp-1">Programada, todavía sin tema</span>
                                                        <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-full font-bold bg-muted text-muted-foreground border border-border">Sin tema</span>
                                                    </span>
                                                ) : (
                                                    <span className="text-[12px] text-foreground/80 line-clamp-1">{lesson.topic}</span>
                                                )}
                                                {isClass && !withoutTopic && (
                                                    <span className="flex flex-wrap gap-1.5">
                                                        {ready ? (
                                                            <span className="inline-flex items-center gap-1 rounded-full border border-[#bfe5da] bg-[#ebf7f4] px-2 py-0.5 text-[10.5px] font-bold text-[#1f7360] dark:border-primary/40 dark:bg-primary/10 dark:text-primary">
                                                                <Check size={11} strokeWidth={3} /> Armada
                                                            </span>
                                                        ) : (
                                                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-400">
                                                                Sin armar
                                                            </span>
                                                        )}
                                                        {practice && (
                                                            practice.isPublished ? (
                                                                <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10.5px] font-bold text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-300">
                                                                    Práctica activa
                                                                </span>
                                                            ) : (
                                                                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-400">
                                                                    Práctica en borrador
                                                                </span>
                                                            )
                                                        )}
                                                    </span>
                                                )}
                                            </Link>

                                            <Link href={`/courses/${lesson.courseId}/lessons/${lesson.id}/attendance`} className="shrink-0">
                                                <Button variant="outline" size="sm" className="h-8 px-2 text-[11px] font-bold bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-600 border-emerald-500/20 gap-1.5 flex items-center shadow-sm">
                                                    <ClipboardCheck size={14} /> Asistencia
                                                </Button>
                                            </Link>
                                        </div>
                                    );
                                })}
                            </div>
                        </Card>
                    </div>
                </main>
            </div>
        );
    }

    // ─── ADMIN dashboard (sin cambios) ───

    // 1. Get total students for institute
    const totalStudents = await prisma.student.count({
        where: { instituteId: user.instituteId, status: "ACTIVE" }
    });

    // 2. Total active courses
    const totalCourses = await prisma.course.count({
        where: { instituteId: user.instituteId, status: "ACTIVE" }
    });

    // 3. Teachers count
    const totalTeachers = await prisma.user.count({
        where: {
            instituteId: user.instituteId,
            status: "ACTIVE",
            roles: { has: "TEACHER" }
        }
    });

    // 4. Current month income
    const { year: currentYear, month: currentMonth } = instituteMonth();

    const monthlyFees = await prisma.fee.findMany({
        where: {
            instituteId: user.instituteId,
            status: { in: ["PAID", "PARTIAL"] },
            year: currentYear,
            month: currentMonth
        },
        select: { paidAmount: true }
    });
    const monthlyIncome = monthlyFees.reduce((acc, curr) => acc + curr.paidAmount, 0);

    const isSecretary = activeRole === "SECRETARY";

    // 7. Get all Active Enrollments for context
    const activeEnrollments = await prisma.enrollment.findMany({
        where: {
            course: { instituteId: user.instituteId },
            status: 'ACTIVE',
            student: { status: 'ACTIVE' }
        },
        include: {
            course: { select: { name: true, level: true, color: true } }
        }
    });

    const enrolledStudentIds = new Set<string>();
    activeEnrollments.forEach(enrollment => {
        enrolledStudentIds.add(enrollment.studentId);
    });
    const enrolledStudentsCount = enrolledStudentIds.size;

    const stats = [
        { label: "Estudiantes Activos", value: totalStudents.toString(), icon: Users, color: "text-blue-600", bg: "bg-blue-50" },
        { label: "En Cursos", value: enrolledStudentsCount.toString(), icon: Users, color: "text-emerald-600", bg: "bg-emerald-50" },
        { label: "Cursos Activos", value: totalCourses.toString(), icon: BookOpen, color: "text-purple-600", bg: "bg-purple-50" },
        { label: "Profesores", value: totalTeachers.toString(), icon: GraduationCap, color: "text-orange-600", bg: "bg-orange-50" },
        ...(!isSecretary ? [{ label: "Ingresos del Mes", value: new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(monthlyIncome), icon: DollarSign, color: "text-green-600", bg: "bg-green-50" }] : []),
    ];

    // 5. Fetch upcoming lessons
    const upcomingLessons = await prisma.lesson.findMany({
        where: {
            course: { instituteId: user.instituteId },
            status: "ACTIVE",
            date: { gte: today }
        },
        orderBy: { date: 'asc' },
        take: 3,
        include: {
            course: { select: { name: true, level: true, teacher: { select: { name: true } } } }
        }
    });

    // 6. Fetch recent payments
    // Los pagos, no las cuotas: ordenaba las cuotas por `datePaid`, que las pagadas a
    // medias no tienen, y Postgres pone los vacíos primero. Mostraba siempre las mismas
    // tres cuotas a medio pagar (BUG-35). Los de saldo a favor y los del descuento del
    // 100% quedan afuera: no entró plata.
    const recentPayments = await prisma.payment.findMany({
        where: {
            status: "VALID",
            amount: { gt: 0 },
            method: { not: "SALDO" },
            fee: { instituteId: user.instituteId }
        },
        orderBy: { date: 'desc' },
        take: 3,
        select: {
            id: true,
            amount: true,
            fee: {
                select: {
                    type: true, month: true, year: true,
                    student: { select: { name: true } },
                    // El curso va en la etiqueta: la matrícula es por curso (FIN-19).
                    enrollment: { select: { course: { select: { name: true } } } },
                    // La cuota de una salida se nombra con la salida (FEAT-36).
                    outing: { select: { name: true } }
                }
            }
        }
    });

    const getMonthName = (month: number) => {
        const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
        return months[month - 1] || "";
    };

    // Grouping for chart
    const courseInfo: Record<string, { count: number; color: string }> = {};
    activeEnrollments.forEach(enrollment => {
        const courseName = enrollment.course.level || enrollment.course.name;
        if (!courseInfo[courseName]) {
            courseInfo[courseName] = { count: 0, color: enrollment.course.color || "#3b82f6" };
        }
        courseInfo[courseName].count += 1;
    });

    const chartData = Object.entries(courseInfo).map(([name, info]) => ({
        name,
        studentCount: info.count,
        color: info.color
    }));

    // Find students without any ACTIVE courses
    const studentsWithoutCourses = totalStudents - enrolledStudentIds.size;
    if (studentsWithoutCourses > 0) {
        chartData.push({
            name: "Sin Curso Asignado",
            studentCount: studentsWithoutCourses,
            color: "#9ca3af" // gris neutral (gray-400)
        });
    }

    // Sort by largest to smallest student count for better UI flow
    chartData.sort((a, b) => b.studentCount - a.studentCount);

    return (
        <div className="min-h-screen bg-background">
            <Navbar currentActiveRole={activeRole} />
            <main className="container mx-auto px-4 sm:px-6 py-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {/* «Uso del sistema» es sólo de Dirección (FEAT-11). */}
                <SeasonStaffHeader
                    instituteName={user.institute?.name || "Instituto"}
                    title="Resumen del instituto"
                    name={user.name.split(" ")[0]}
                    showUsage={!isSecretary}
                />

                {/* Stats Grid */}
                <div className={`grid gap-4 md:grid-cols-2 ${stats.length === 3 ? "lg:grid-cols-3" :
                        stats.length === 4 ? "lg:grid-cols-4" :
                            "lg:grid-cols-3 xl:grid-cols-5"
                    }`}>
                    {stats.map((stat, i) => (
                        <Card key={i} className="p-6 hover:shadow-md transition-shadow">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
                                    <h3 className="text-2xl font-bold mt-1">{stat.value}</h3>
                                </div>
                                <div className={`${stat.bg} ${stat.color} p-3 rounded-xl`}>
                                    <stat.icon size={24} />
                                </div>
                            </div>
                        </Card>
                    ))}
                </div>

                {/* Birthday Widget - Admin/Secretary */}
                <Suspense fallback={<div className="h-32 rounded-xl bg-muted/40 animate-pulse" />}>
                    <BirthdayWidgetServer instituteId={user.instituteId!} />
                </Suspense>

                {/* Enhanced Wow-Factor Graphics Section */}
                <div className="mb-6 space-y-6">
                    <StudentsChart data={chartData} totalActive={totalStudents} />
                    {!isSecretary && (
                        <Suspense fallback={<Card className="h-[450px] w-full animate-pulse bg-muted/50 rounded-xl" />}>
                            <AnnualFinanceChartServer instituteId={user.instituteId} />
                        </Suspense>
                    )}
                    <Suspense fallback={<Card className="h-[280px] w-full animate-pulse bg-muted/50 rounded-xl" />}>
                        <PlaygroundChartServer instituteId={user.instituteId} />
                    </Suspense>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                    <Card className="p-6">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="font-semibold text-lg flex items-center gap-2">
                                <Clock className="text-blue-500" size={20} /> Próximas Clases
                            </h3>
                            <Button variant="ghost" size="sm">Ver todo</Button>
                        </div>
                        <div className="space-y-4">
                            {upcomingLessons.length === 0 ? (
                                <p className="text-sm text-muted-foreground italic text-center py-4">No hay próximas clases programadas.</p>
                            ) : upcomingLessons.map((lesson) => (
                                <div key={lesson.id} className="flex items-center justify-between p-3 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors">
                                    <div className="flex flex-col">
                                        <span className="font-medium text-sm">{lesson.course.name}</span>
                                        <span className="text-xs text-muted-foreground">Prof. {lesson.course.teacher?.name || 'N/A'} • {lesson.topic}</span>
                                    </div>
                                    <div className="text-sm font-semibold tabular-nums">
                                        {formatDate(lesson.date, "day", "numericDayMonth")}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>

                    <Card className="p-6">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="font-semibold text-lg flex items-center gap-2">
                                <DollarSign className="text-green-500" size={20} /> Pagos Recientes
                            </h3>
                            <Link href="/payments" className="text-sm font-medium text-blue-600 hover:text-blue-800 transition-colors">Ver todo</Link>
                        </div>
                        <div className="space-y-4">
                            {recentPayments.length === 0 ? (
                                <p className="text-sm text-muted-foreground italic text-center py-4">No hay pagos recientes.</p>
                            ) : recentPayments.map((payment) => (
                                <div key={payment.id} className="flex items-center justify-between p-3 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors">
                                    <div className="flex flex-col">
                                        <span className="font-medium text-sm">{payment.fee.student.name || 'Sin nombre'}</span>
                                        <span className="text-xs text-muted-foreground">{formatFeeLabel(payment.fee.type, payment.fee.month, payment.fee.year, payment.fee.outing?.name ?? payment.fee.enrollment?.course.name)}</span>
                                    </div>
                                    <div className="text-sm font-bold text-green-600">
                                        +{new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(payment.amount)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>
                </div>
            </main>
        </div>
    );
}
