import { redirect } from "next/navigation";
import { NOT_DELETED, STUDENT_STATUS } from "@/lib/studentStatus";
import { formatDate, instituteToday } from "@/lib/dates";
import prisma from "@/lib/prisma";
import { Navbar } from "@/components/layout/Navbar";
import { Card } from "@/components/ui/Card";
import Link from "next/link";
import { ArrowLeft, BookOpen, Clock, Users, GraduationCap, MapPin, ClipboardCheck, CalendarRange, AlertTriangle, Eye } from "lucide-react";
import { ScheduleList } from "./ScheduleList";
import { LessonList } from "./lessons/components/LessonList";
import { LessonMonthNav } from "./lessons/components/LessonMonthNav";
import { CoursePracticeMetrics } from "./lessons/components/CoursePracticeMetrics";
import { EditCourseModal } from "../components/EditCourseModal";
import { RemoveStudentButton } from "../components/RemoveStudentButton";
import { DeleteCourseButton } from "../components/DeleteCourseButton";
import { CourseCycleButton } from "../components/CourseCycleButton";
import { CourseExamModal } from "../components/CourseExamModal";
import { ChangeCourseModal } from "@/app/students/[id]/components/ChangeCourseModal";
import { BadgeCheck, Info } from "lucide-react";
import { INSTITUTE_STAFF, requireRole } from "@/lib/authz";
import { getPeerLevels, isPeerCourse } from "@/lib/peers";
import { CourseReportsPanel } from "@/features/courses/CourseReportsPanel";
import { nextCourses } from "@/lib/courseContinuation";
import { courseSchoolYear, DRAFT, isPublishedCourse, upcomingSchoolYear } from "@/lib/courseDraft";
import { whoSeesIt } from "@/lib/courseDraftTexts";
import { feeStateOf, type EnrollmentFeeState } from "@/lib/enrollmentFees";
import { DraftCoursePage } from "./draft/DraftCoursePage";
import { EnrollmentFeeLabel } from "../components/EnrollmentFeeLabel";
import { CourseFinishedCard, NextCourseCard, NextCourseChip } from "../components/NextCourseCard";
import { FinishCourseSection } from "../components/FinishCourseSection";


/**
 * Las fechas de las clases son `@db.Date`, así que Prisma las devuelve a medianoche UTC.
 * Todo el manejo de meses se hace en UTC para no correrse un día por zona horaria.
 */
type MonthKey = string; // "YYYY-MM"

function monthKeyOf(date: Date): MonthKey {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthRange(key: MonthKey): { start: Date; end: Date } {
    const [year, month] = key.split("-").map(Number);
    return {
        start: new Date(Date.UTC(year, month - 1, 1)),
        end: new Date(Date.UTC(year, month, 1)),
    };
}

/**
 * Mes a mostrar por defecto: el de la clase más cercana a hoy.
 *
 * No alcanza con el mes calendario actual: si el curso terminó en noviembre y
 * estamos en enero, ese mes está vacío y el profesor entra a una pantalla en blanco.
 */
function defaultMonthKey(dates: Date[]): MonthKey {
    // El día del instituto: el de UTC ya es mañana a partir de las 21.
    const today = instituteToday().getTime();

    if (dates.length === 0) return monthKeyOf(new Date(today));

    const closest = dates.reduce((best, d) =>
        Math.abs(d.getTime() - today) < Math.abs(best.getTime() - today) ? d : best
    );
    return monthKeyOf(closest);
}

// TODO: Create StudentList component to handle enrollments. For now we will create an empty block
export default async function CourseDetailPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ mes?: string; publicado?: string }>;
}) {
    // Antes esta página sólo pedía tener sesión y un instituto: entraba cualquier
    // usuario del instituto —un tutor incluido— a cualquier curso, y veía la lista
    // de alumnos con sus teléfonos. El listado `/courses` ya exigía ser personal;
    // acá faltaba.
    const auth = await requireRole(INSTITUTE_STAFF);
    if (!auth) redirect("/dashboard");

    const activeRole = auth.activeRole;
    const user = { id: auth.userId, instituteId: auth.instituteId };

    const { id } = await params;

    const course = await prisma.course.findUnique({
        where: { id },
        include: {
            teacher: { select: { id: true, name: true, email: true } },
            classroom: { select: { id: true, name: true } },
            schedules: { orderBy: { dayOfWeek: 'asc' } },
            enrollments: {
                where: { student: NOT_DELETED },
                select: { id: true, status: true, takesExam: true, customExamPrice: true, student: { select: { id: true, name: true, phone: true, status: true, _count: { select: { guardianLinks: true } } } } },
                orderBy: { student: { name: 'asc' } }
            }
        }
    });


    // Validar que el curso existe y pertenece al instituto del usuario actual
    if (!course || course.instituteId !== user.instituteId) {
        redirect("/courses");
    }

    // ── El borrador (FEAT-40) ────────────────────────────────────────────────
    // Mientras se arma, el curso no existe para nadie más que Dirección y
    // secretaría: tampoco para el docente que ya tiene asignado. El descartado no
    // se muestra a nadie.
    const isAdminOrSecretary = activeRole === "ADMIN" || activeRole === "SECRETARY";
    if (course.status === DRAFT && isAdminOrSecretary) return <DraftCoursePage courseId={course.id} auth={auth} />;
    if (!isPublishedCourse(course.status)) redirect("/courses");

    // ── Vista de par (FEAT-07) ───────────────────────────────────────────────
    // Un docente que no dicta este curso entra sólo si el curso es del mismo
    // nivel que alguno de los suyos, y entra a mirar el libro de temas: sin
    // alumnos, sin informes y sin ninguna acción. El que no es par no entra.
    const isCourseTeacher = user.id === course.teacherId;
    let isPeerView = false;

    if (activeRole === "TEACHER" && !isCourseTeacher) {
        const peerLevels = await getPeerLevels(user.id, user.instituteId);
        if (!isPeerCourse(course, user.id, peerLevels)) {
            redirect("/courses");
        }
        isPeerView = true;
    }

    // Fetch available teachers for this institute (for admin teacher-edit dropdown)
    const instituteTeachers = (activeRole === "ADMIN" || activeRole === "SECRETARY") ? await prisma.user.findMany({
        where: { 
            instituteId: user.instituteId,
            roles: { has: "TEACHER" }
        },
        select: { id: true, name: true, email: true },
        orderBy: { name: 'asc' }
    }) : [];

    const levels = await prisma.level.findMany({
        where: { instituteId: user.instituteId },
        orderBy: { name: 'asc' }
    });

    const classrooms = await prisma.classroom.findMany({
        where: { instituteId: user.instituteId },
        orderBy: { name: 'asc' }
    });

    const isTeacherOrAdmin = activeRole === "ADMIN" || activeRole === "SECRETARY" || isCourseTeacher;
    const isFinished = course.status === "FINISHED";

    // Los cursos a los que se puede pasar un alumno desde la lista: los que siguen
    // dictándose. Es la misma ventana de «Cambiar curso» de la ficha del alumno.
    const activeCourses = (activeRole === "ADMIN" || activeRole === "SECRETARY") && !isFinished
        ? await prisma.course.findMany({
            where: { instituteId: user.instituteId, status: "ACTIVE" },
            select: { id: true, name: true, level: true },
            orderBy: { name: 'asc' }
        })
        : [];

    // ── Navegación por mes del libro de temas ────────────────────────────────
    // Traemos sólo las fechas (payload mínimo) para armar el navegador de meses.
    const allLessonDates = await prisma.lesson.findMany({
        where: { courseId: course.id, status: "ACTIVE" },
        select: { date: true },
        orderBy: { date: 'asc' }
    });

    const monthCounts = new Map<MonthKey, number>();
    for (const { date } of allLessonDates) {
        const key = monthKeyOf(date);
        monthCounts.set(key, (monthCounts.get(key) ?? 0) + 1);
    }
    const availableMonths = [...monthCounts.entries()]
        .map(([key, count]) => ({ key, count }))
        .sort((a, b) => a.key.localeCompare(b.key));

    const { mes, publicado } = await searchParams;
    const requestedMonth = mes && monthCounts.has(mes) ? mes : null;
    const selectedMonth = requestedMonth ?? defaultMonthKey(allLessonDates.map(l => l.date));
    const { start: monthStart, end: monthEnd } = monthRange(selectedMonth);

    // El atajo "Hoy" sólo tiene sentido si el mes actual tiene clases cargadas
    const currentMonthKey = monthKeyOf(instituteToday());
    const todayMonth = monthCounts.has(currentMonthKey) ? currentMonthKey : null;

    // Sólo las clases del mes seleccionado: es lo que evita traer un curso anual entero
    const lessons = await prisma.lesson.findMany({
        where: { courseId: course.id, status: "ACTIVE", date: { gte: monthStart, lt: monthEnd } },
        orderBy: { date: 'asc' },
        include: {
            practice: {
                select: {
                    speakingPhrases: true,
                    listeningText: true,
                    chatScenario: true,
                    isPublished: true,
                }
            },
            plan: { select: { chosen: true } }
        }
    });

    // ── Practice metrics (only for teacher/admin view) ───────────────────────
    // Alcance de curso completo a propósito: el panel muestra promedios generales
    // y "la clase más difícil", que perderían sentido acotados a un mes.
    const publishedLessons = isTeacherOrAdmin
        ? await prisma.lesson.findMany({
            where: { courseId: course.id, status: "ACTIVE", practice: { is: { isPublished: true } } },
            select: { id: true, topic: true, date: true },
            orderBy: { date: 'asc' }
        })
        : [];
    const publishedLessonIds = publishedLessons.map(l => l.id);

    const practiceSessions = isTeacherOrAdmin && publishedLessonIds.length > 0
        ? await prisma.practiceSession.findMany({
            where: { lessonId: { in: publishedLessonIds } },
            select: { lessonId: true, studentId: true, accuracyPct: true, type: true }
        })
        : [];

    // Group by lesson
    const practiceByLesson = publishedLessons.map(lesson => {
        const sessions = practiceSessions.filter(s => s.lessonId === lesson.id);
        const uniqueStudents = new Set(sessions.map(s => s.studentId)).size;
        // La conversación no se corrige: cuenta como sesión pero no entra al promedio.
        const graded = sessions.filter(s => s.type !== "CHAT");
        const avgAcc = graded.length > 0
            ? Math.round(graded.reduce((s, x) => s + x.accuracyPct, 0) / graded.length)
            : null;
        return {
            lessonId: lesson.id,
            lessonTopic: lesson.topic,
            lessonDate: lesson.date.toISOString(),
            sessionCount: sessions.length,
            studentCount: uniqueStudents,
            avgAccuracy: avgAcc,
        };
    });

    const totalEnrolled = course.enrollments.filter(e => e.status === "ACTIVE").length;

    // El listado es el de los que cursan o terminaron, como el parte y las notas.
    // El que dejó el curso (`INCOMPLETE`) va aparte, en un desplegable: no se
    // esconde del todo porque desde acá marcarlo incompleto no tiene vuelta, y
    // quien se equivocó de alumno tiene que poder ver qué hizo. Su deuda sigue a
    // la vista en Deudores. Ver FEAT-18.
    const listedEnrollments = course.enrollments.filter(e => e.status !== "INCOMPLETE");
    const leftEnrollments = course.enrollments.filter(e => e.status === "INCOMPLETE");
    // Los que cambian al finalizar o al reabrir, para que la confirmación lo diga (FIN-37).
    const activeCount = course.enrollments.filter(e => e.status === "ACTIVE").length;
    const finishedCount = course.enrollments.filter(e => e.status === "FINISHED").length;

    // ── El curso que sigue (FEAT-40) ─────────────────────────────────────────
    // Cuentan los que lo terminaron y siguen en el instituto: el que se archivó no
    // es alguien que falte pasar.
    const courseYear = courseSchoolYear(course);
    const upcomingYear = upcomingSchoolYear();
    const continuing = course.enrollments.filter(e => e.status === "FINISHED" && e.student.status === STUDENT_STATUS.ACTIVE).map(e => e.student.id);
    const next = isAdminOrSecretary && isFinished ? await nextCourses(course, continuing) : null;
    // A un curso de hace dos años ya no se le ofrece armar el siguiente.
    const showsNext = !!next && (next.courses.length > 0 || upcomingYear - courseYear <= 1);
    const nextYear = next?.courses[0]?.year === courseYear ? null : next?.courses[0]?.year ?? null;
    const nextCount = new Map<string, number>();
    for (const c of next?.byStudent.values() ?? []) nextCount.set(c.id, (nextCount.get(c.id) ?? 0) + 1);

    // ── Recién publicado ─────────────────────────────────────────────────────
    const justPublished = publicado === "1" && isAdminOrSecretary && course.status === "ACTIVE";
    const publishedFees = new Map<string, EnrollmentFeeState>();
    if (justPublished) {
        const fees = await prisma.fee.findMany({
            where: { type: "ENROLLMENT", year: courseYear, enrollment: { courseId: course.id } },
            select: { studentId: true, status: true, paidAmount: true, originalAmount: true },
        });
        for (const fee of fees) publishedFees.set(fee.studentId, feeStateOf(fee));
    }

    return (
        <div className="min-h-screen bg-background text-foreground">
            <Navbar currentActiveRole={activeRole} />

            <main className="container mx-auto px-4 sm:px-6 py-8 space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">

                {/* ── Encabezado Principal ── */}
                <header className="space-y-4 mb-4">
                    <Link
                        href="/courses"
                        className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
                    >
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Volver a Cursos
                    </Link>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="h-12 w-12 shrink-0 rounded-2xl flex items-center justify-center shadow-md text-white" style={{ backgroundColor: course.color || "#3b82f6" }}>
                                <BookOpen size={24} />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                                        {course.name}
                                    </h1>
                                    {(activeRole === "ADMIN" || activeRole === "SECRETARY") && !isFinished && (
                                        <EditCourseModal
                                            courseId={course.id}
                                            currentName={course.name}
                                            currentLevel={course.level}
                                            levels={levels}
                                            currentClassroomId={course.classroomId}
                                            classrooms={classrooms}
                                            currentTeacherId={course.teacher?.id || null}
                                            teachers={instituteTeachers}
                                            currentColor={course.color}
                                            currentStartDate={course.startDate}
                                            currentEndDate={course.endDate}
                                            currentMonthlyPrice={course.monthlyPrice}
                                            currentEnrollmentPrice={course.enrollmentPrice}
                                            currentExamPrice={course.examPrice}
                                            currentExamDate={course.examDate}
                                        />
                                    )}
                                </div>
                                <p className="text-sm font-semibold mt-0.5 text-muted-foreground flex items-center gap-2 flex-wrap">
                                    Nivel: <span className="text-primary">{course.level || "General"}</span>
                                    <span className="text-border">•</span>
                                    {course.startDate && (
                                        <>
                                            <span className="text-muted-foreground">Vigencia: </span>
                                            <span className="text-primary font-bold">{formatDate(course.startDate, "day", "numericFull")}</span>
                                            {course.endDate ? (
                                                <> - <span className="text-primary font-bold">{formatDate(course.endDate, "day", "numericFull")}</span></>
                                            ) : (
                                                " en adelante"
                                            )}
                                            <span className="text-border">•</span>
                                        </>
                                    )}
                                    Aula: <span className="text-emerald-600 dark:text-emerald-400">{course.classroom?.name || "No asignada"}</span>
                                    <span className="text-border">•</span>
                                    <GraduationCap size={14} className="ml-1" /> Prof. {course.teacher?.name || "Sin Asignar"}
                                    {isFinished && (
                                        <>
                                            <span className="text-border">•</span>
                                            <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-full text-[10px] uppercase font-bold border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                                                <BadgeCheck size={10} /> Finalizado
                                            </span>
                                        </>
                                    )}
                                </p>
                            </div>
                        </div>
                    </div>

                </header>

                {isPeerView && (
                    <div className="flex items-start gap-3 p-4 rounded-2xl border border-border/60 bg-muted/30">
                        <Eye size={18} className="text-muted-foreground shrink-0 mt-0.5" />
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            Estás viendo el <strong className="text-foreground">libro de temas</strong> de un curso
                            de tu mismo nivel que dicta {course.teacher?.name || "otro docente"}. Es sólo lectura:
                            no se muestran los alumnos ni se pueden registrar asistencias, notas ni cambios.
                        </p>
                    </div>
                )}

                <div className="space-y-6 lg:space-y-8">

                    {justPublished && (
                        <Card className="p-5 sm:p-6 rounded-2xl border-primary/45 shadow-md flex items-center gap-4">
                            <span className="h-11 w-11 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center" aria-hidden="true"><BadgeCheck size={24} /></span>
                            <div>
                                <h2 className="text-xl font-extrabold tracking-tight">Curso publicado</h2>
                                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                                    Ya lo {whoSeesIt({
                                        students: activeCount,
                                        hasFamilies: course.enrollments.some(e => e.status === "ACTIVE" && e.student._count.guardianLinks > 0),
                                        teacher: course.teacher?.name ?? "el docente",
                                    })}.
                                </p>
                            </div>
                        </Card>
                    )}

                    {next && showsNext && (
                        <NextCourseCard
                            courseId={course.id}
                            courseYear={courseYear}
                            year={upcomingYear}
                            total={continuing.length}
                            next={next.byStudent.size}
                            courses={next.courses}
                            countByCourse={nextCount}
                        />
                    )}

                    {/* FILA SUPERIOR: Horarios */}
                    <Card className="p-6 shadow-md border-border/40 overflow-hidden bg-card/60 backdrop-blur-sm">
                        <ScheduleList
                            courseId={course.id}
                            schedules={course.schedules}
                            isTeacherOrAdmin={isTeacherOrAdmin && !isFinished}
                        />
                    </Card>

                    {/* FILA INFERIOR: Clases vs Alumnos (50/50 estricto) */}
                    <div className={`grid grid-cols-1 gap-6 lg:gap-8 items-stretch ${isPeerView ? "" : "lg:grid-cols-2"}`}>

                        {/* COLUMNA IZQUIERDA: Libro de Clases (Lessons) */}
                        <Card className="p-6 shadow-md border-border/40 overflow-hidden flex flex-col h-full bg-card/60 backdrop-blur-sm">
                            <div className="mb-4 shrink-0">
                                <h2 className="text-lg font-bold flex items-center gap-2">
                                    <CalendarRange size={20} className="text-blue-500" />
                                    Libro de Temas (Clases)
                                </h2>
                                <p className="text-sm text-muted-foreground mt-1">
                                    Registro de sesiones dictadas y asistencia.
                                </p>
                            </div>
                            <div className="flex-1 min-h-0">
                                <LessonMonthNav
                                    courseId={course.id}
                                    months={availableMonths}
                                    selectedMonth={selectedMonth}
                                    todayMonth={todayMonth}
                                />
                                <LessonList
                                    courseId={course.id}
                                    lessons={lessons}
                                    schedules={course.schedules}
                                    isTeacherOrAdmin={isTeacherOrAdmin && !isFinished}
                                    showFullContent={isPeerView}
                                    courseStatus={course.status}
                                    startDate={course.startDate || undefined}
                                    endDate={course.endDate || undefined}
                                    emptyMessage={
                                        allLessonDates.length > 0
                                            ? "No hay clases cargadas en este mes."
                                            : undefined
                                    }
                                />
                            </div>
                        </Card>

                        {/* COLUMNA DERECHA: Alumnos Inscritos.
                            El par no la ve: los alumnos —con sus teléfonos y el acceso a su
                            ficha— son del curso de otro docente, y no hacen a "por dónde va". */}
                        <div className={`flex-col gap-6 lg:gap-8 min-h-0 ${isPeerView ? "hidden" : "flex"}`}>
                            <Card className="p-6 shadow-md border-border/40 overflow-hidden flex flex-col h-full bg-card/60 backdrop-blur-sm">
                                <div className="space-y-4 flex-1 flex flex-col min-h-0">
                                    <div className="flex items-center justify-between shrink-0">
                                        <div>
                                            <h2 className="text-lg font-bold flex items-center gap-2">
                                                <Users size={20} className="text-blue-500" />
                                                Alumnos Inscritos ({listedEnrollments.length})
                                            </h2>
                                            <p className="text-sm text-muted-foreground mt-1">
                                                {isFinished
                                                    ? "Los que terminaron el curso con este grupo."
                                                    : "Listado oficial de estudiantes activos en este grupo."}
                                            </p>
                                        </div>
                                        {!isFinished && (
                                            <div className="flex flex-col sm:flex-row gap-2">
                                                {(activeRole === "ADMIN" || activeRole === "SECRETARY") && totalEnrolled > 0 && (
                                                    <CourseExamModal
                                                        courseId={course.id}
                                                        examPrice={course.examPrice}
                                                        examDate={course.examDate ? course.examDate.toISOString().slice(0, 10) : null}
                                                        enrollments={course.enrollments
                                                            .filter(e => e.status === "ACTIVE")
                                                            .map(e => ({
                                                                id: e.id,
                                                                studentName: e.student.name,
                                                                takesExam: e.takesExam,
                                                                customExamPrice: e.customExamPrice,
                                                            }))}
                                                    />
                                                )}
                                                <Link href={`/enrollments/new?course=${course.id}`}>
                                                    <div className="px-4 py-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-semibold text-sm rounded-lg transition-colors cursor-pointer text-center whitespace-nowrap">
                                                        Inscribir Alumno
                                                    </div>
                                                </Link>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar min-h-[300px]">
                                        {listedEnrollments.length === 0 ? (
                                            <div className="text-center p-10 border border-dashed rounded-xl border-border/50 text-muted-foreground text-sm flex flex-col items-center justify-center h-full">
                                                <Users size={32} className="mb-3 opacity-30" />
                                                {leftEnrollments.length > 0
                                                    ? "Ningún alumno sigue cursando este curso."
                                                    : "Todavía no hay ningún estudiante registrado en este curso."}
                                            </div>
                                        ) : (
                                            <div className="space-y-3 mt-4">
                                                {listedEnrollments.map((enrol) => (
                                                    // `flex-wrap`: con «Cambiar curso» las acciones no entran al
                                                    // lado del nombre en el celular, y bajan a un segundo renglón.
                                                    <div key={enrol.student.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 p-3 rounded-lg border border-border/50 hover:bg-muted/30 transition-colors group">
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <div className="h-9 w-9 bg-primary/10 text-primary font-bold rounded-full flex items-center justify-center text-sm">
                                                                {enrol.student.name.charAt(0).toUpperCase()}
                                                            </div>
                                                            <div>
                                                                {/*
                                                                 * NAVEGACIÓN CONTEXTUAL (?from= pattern)
                                                                 * ─────────────────────────────────────────
                                                                 * Pasamos la URL actual como query param `from` al navegar
                                                                 * al perfil del alumno. Esto permite que la página destino
                                                                 * muestre un botón "Volver" dinámico que lleve de regreso
                                                                 * al curso correcto, en lugar de ir siempre a /students.
                                                                 *
                                                                 * Para implementar este patrón en otro flujo:
                                                                 *   1. Aquí (origen): agregar `?from=<ruta-actual>` al href.
                                                                 *   2. En la página destino: leer `searchParams.from`,
                                                                 *      validarlo con isValidBackUrl() y usarlo como href
                                                                 *      del botón "Volver". Ver students/[id]/page.tsx.
                                                                 */}
                                                                <Link 
                                                                    href={`/students/${enrol.student.id}?from=/courses/${id}`}
                                                                    className="font-semibold text-sm hover:text-primary transition-colors cursor-pointer"
                                                                >
                                                                    {enrol.student.name}
                                                                </Link>
                                                                <p className="text-xs text-muted-foreground">{enrol.student.phone || "Sin teléfono"}</p>
                                                                {/* Acá y no con los botones: en el celular quedaba partida en tres renglones. */}
                                                                {publishedFees.has(enrol.student.id) && (
                                                                    <p className="mt-0.5"><EnrollmentFeeLabel state={publishedFees.get(enrol.student.id)!} year={courseYear} issued /></p>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2 ml-auto">
                                                            {enrol.status === "FINISHED" && next && next.courses.length > 0 && enrol.student.status === STUDENT_STATUS.ACTIVE ? (
                                                                <NextCourseChip next={next.byStudent.get(enrol.student.id)} year={nextYear} />
                                                            ) : enrol.status === "FINISHED" && (
                                                                <div className="px-2 py-1 rounded border border-emerald-500/30 text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 uppercase tracking-tighter">
                                                                    Finalizado
                                                                </div>
                                                            )}
                                                            {enrol.status === "INCOMPLETE" && (
                                                                <div className="px-2 py-1 rounded border border-amber-500/30 text-[10px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/20 uppercase tracking-tighter">
                                                                    Incompleto
                                                                </div>
                                                            )}
                                                            {enrol.status === "ACTIVE" && (
                                                                <div className="px-2 py-1 rounded border border-blue-500/20 text-[10px] font-bold text-blue-500 bg-blue-50/50 dark:bg-blue-950/10 uppercase tracking-tighter">
                                                                    Activo
                                                                </div>
                                                            )}
                                                            {(activeRole === "ADMIN" || activeRole === "SECRETARY") && enrol.status === "ACTIVE" && !isFinished && (
                                                                <>
                                                                    {/* Con texto y siempre a la vista, al lado de los íconos:
                                                                        es el camino que se lleva las cuotas. Eliminar y volver
                                                                        a inscribir se las suelta (FIN-23). */}
                                                                    <ChangeCourseModal
                                                                        enrollmentId={enrol.id}
                                                                        currentCourseId={course.id}
                                                                        currentCourseName={course.name}
                                                                        availableCourses={activeCourses}
                                                                    />
                                                                    <RemoveStudentButton
                                                                        enrollmentId={enrol.id}
                                                                        courseId={course.id}
                                                                        studentName={enrol.student.name}
                                                                    />
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {leftEnrollments.length > 0 && (
                                            <details className="mt-4">
                                                <summary className="cursor-pointer select-none px-1 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors">
                                                    {leftEnrollments.length === 1 ? "1 dejó el curso" : `${leftEnrollments.length} dejaron el curso`}
                                                </summary>
                                                <div className="space-y-2 mt-2">
                                                    {leftEnrollments.map((enrol) => (
                                                        <div key={enrol.student.id} className="flex items-center justify-between p-3 rounded-lg border border-dashed border-border/60">
                                                            <div className="flex items-center gap-3">
                                                                <div className="h-9 w-9 bg-muted text-muted-foreground font-bold rounded-full flex items-center justify-center text-sm">
                                                                    {enrol.student.name.charAt(0).toUpperCase()}
                                                                </div>
                                                                <div>
                                                                    <Link
                                                                        href={`/students/${enrol.student.id}?from=/courses/${id}`}
                                                                        className="font-semibold text-sm text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                                                                    >
                                                                        {enrol.student.name}
                                                                    </Link>
                                                                    <p className="text-xs text-muted-foreground">{enrol.student.phone || "Sin teléfono"}</p>
                                                                </div>
                                                            </div>
                                                            <div className="px-2 py-1 rounded border border-amber-500/30 text-[10px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/20 uppercase tracking-tighter">
                                                                Incompleto
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </details>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        </div>
                    </div>

                    {/* ── PRACTICE METRICS (teacher/admin) ── */}
                    {isTeacherOrAdmin && (
                        <Card className="p-6 shadow-md border-border/40 bg-card/60 backdrop-blur-sm">
                            <CoursePracticeMetrics
                                totalEnrolled={totalEnrolled}
                                byLesson={practiceByLesson}
                            />
                        </Card>
                    )}

                    {/* ── SECCIÓN DE INFORMES ACADÉMICOS (Fase 1) ── */}
                    {/* Los boletines son evaluación de alumnos ajenos: fuera de la vista del par. */}
                    {!isPeerView && <CourseReportsPanel courseId={course.id} userRole={activeRole} />}

                    {/* ── SECCIÓN DE GESTIÓN Y PELIGRO (ANCHO COMPLETO) ── */}
                    <div className="space-y-6 lg:space-y-8 mt-12 pt-8 border-t border-border/40">
                        {/* GESTIÓN DE CICLO (WARNING) */}
                        {(activeRole === "ADMIN" || activeRole === "SECRETARY") && (
                            <FinishCourseSection
                                isFinished={isFinished}
                                finished={next && (
                                    <CourseFinishedCard
                                        courseId={course.id}
                                        courseYear={courseYear}
                                        year={upcomingYear}
                                        finished={finishedCount}
                                        total={continuing.length}
                                        courses={next.courses}
                                        offersNext={showsNext}
                                    />
                                )}
                            >
                                <Card className="border-amber-500/30 bg-amber-500/5 overflow-hidden">
                                    <div className="p-6 sm:p-8">
                                        <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400 mb-6">
                                            <div className="p-2 bg-amber-100 dark:bg-amber-900/30 rounded-lg">
                                                <AlertTriangle size={24} />
                                            </div>
                                            <div>
                                                <h3 className="text-xl font-bold">Gestión de Ciclo Académico</h3>
                                                <p className="text-sm text-amber-700/70 dark:text-amber-400/70">Esta acción afecta a todos los alumnos del curso</p>
                                            </div>
                                        </div>
                                    
                                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                                            <div className="max-w-3xl">
                                                <h4 className="font-bold text-foreground text-lg">Finalizar Ciclo del Curso</h4>
                                                {/* Sin «se archivará»: archivar es lo que se hace con un alumno (ARQ-20). */}
                                                <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                                                    Al finalizar el curso, el grupo pasa a <strong>"Finalizado"</strong> y sus alumnos activos también.
                                                    Deja de emitir cuotas, y la asistencia y las notas quedan de sólo lectura; los boletines se pueden seguir cargando.
                                                    Es para cerrar el año o un nivel. Si se finaliza por error, Dirección lo puede reabrir.
                                                </p>
                                            </div>
                                            <div className="shrink-0">
                                                <CourseCycleButton mode="finish" courseId={course.id} courseName={course.name} studentCount={activeCount} />
                                            </div>
                                        </div>
                                    </div>
                                </Card>
                            </FinishCourseSection>
                        )}

                        {/* REABRIR (FIN-37): deshace el clic equivocado. Sólo Dirección. */}
                        {activeRole === "ADMIN" && isFinished && (
                            <Card className="border-border/60 bg-muted/20 overflow-hidden">
                                <div className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                                    <div className="max-w-3xl">
                                        <h4 className="font-bold text-foreground text-lg">Reabrir el curso</h4>
                                        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                                            Si se finalizó por error, el curso y los alumnos que lo terminaron vuelven a estar activos.
                                        </p>
                                    </div>
                                    <div className="shrink-0">
                                        <CourseCycleButton mode="reopen" courseId={course.id} courseName={course.name} studentCount={finishedCount} />
                                    </div>
                                </div>
                            </Card>
                        )}

                        {/* DANGER ZONE (ANCHO COMPLETO) */}
                        {(activeRole === "ADMIN" || activeRole === "SECRETARY") && (
                            <Card className="border-red-500/30 bg-red-500/5 overflow-hidden">
                                <div className="p-6 sm:p-8">
                                    <div className="flex items-center gap-3 text-red-600 mb-6">
                                        <div className="p-2 bg-red-100 dark:bg-red-900/30 rounded-lg">
                                            <AlertTriangle size={24} />
                                        </div>
                                        <div>
                                            <h3 className="text-xl font-bold">Zona de Peligro</h3>
                                            <p className="text-sm text-red-600/70">Acciones irreversibles y críticas</p>
                                        </div>
                                    </div>

                                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                                        <div className="max-w-3xl">
                                            <h4 className="font-bold text-foreground text-lg">Eliminar Curso por Completo</h4>
                                            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                                                Esta acción <strong>borrará de forma irreversible</strong> todos los registros asociados: horarios, clases dictadas (asistencias/temas) e inscripciones. 
                                                Los estudiantes NO serán borrados del sistema, pero su historial vinculado a este curso desaparecerá para siempre. Solo usa esto si el curso fue creado por error.
                                            </p>
                                        </div>
                                        <div className="shrink-0">
                                            <DeleteCourseButton id={course.id} />
                                        </div>
                                    </div>
                                </div>
                            </Card>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
