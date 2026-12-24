import { getServerSession } from "next-auth";
import { familyCourseName } from "@/lib/courseLabel";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { excludeNotYetDueFees } from "@/lib/feeDue";
import { formatDate, instituteToday, isMinorStudent } from "@/lib/dates";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { getActiveRole } from "@/lib/roles";
import { SeasonTitle } from "@/components/seasons/SeasonSticker";
import { StudentAcademicsView } from "../dashboard/components/StudentAcademicsView";
import { withSignatureLines } from "@/lib/reports/batchSignatureQuery";
import { COURSE_MEMBER_STATUSES } from "@/lib/enrollmentStatus";
import { attendanceSince, courseMoment } from "@/lib/courseMoment";

export default async function StudentAcademicsPage() {
    const session = await getServerSession(authOptions);
    // El `id` alimenta la búsqueda del alumno; sin él la consulta ni siquiera es
    // válida para Prisma.
    if (!session?.user?.id) redirect("/login");

    const sessionUser = session.user;
    const userRoles = sessionUser.roles ?? [];
    const activeRole = await getActiveRole(userRoles);

    if (activeRole !== "STUDENT") redirect("/dashboard");

    const student = await prisma.student.findUnique({
        where: { id: session.user.id },
        select: {
            id: true,
            name: true,
            birthDate: true,
            institute: { select: { name: true } },
            enrollments: {
                // Sin los borradores: el alumno no se entera hasta que se publica (FEAT-40).
                where: { status: { in: [...COURSE_MEMBER_STATUSES] } },
                include: {
                    course: {
                        include: {
                            teacher: { select: { name: true, avatarUrl: true } },
                            schedules: { orderBy: { dayOfWeek: "asc" } }
                        }
                    }
                }
            },
            // La asistencia y las notas de una clase borrada no se muestran.
            // Antes desaparecían solas: la clase se borraba físicamente y ambas
            // tenían cascade. Con borrado lógico la fila queda —se puede
            // recuperar—, pero en el legajo del alumno figuraría un "presente"
            // de una clase que ya no existe.
            attendances: {
                where: { lesson: { status: "ACTIVE" } },
                orderBy: { lesson: { date: "desc" } },
                take: 50,
                include: {
                    lesson: {
                        include: { course: { select: { name: true, level: true, color: true } } }
                    }
                }
            },
            grades: {
                where: { lesson: { status: "ACTIVE" } },
                orderBy: { createdAt: "desc" },
                take: 20,
                include: {
                    lesson: { select: { topic: true, course: { select: { name: true, level: true, color: true } } } }
                }
            },
            studentReports: {
                where: {
                    publishedAt: { lte: new Date() }
                },
                include: {
                    template: {
                        include: {
                            categories: { orderBy: { order: "asc" } }
                        }
                    },
                    entries: true,
                    course: { select: { id: true, name: true, level: true, color: true, teacher: { select: { name: true } } } },
                    // Firma de conformidad (FEAT-09): el alumno de 20 o más
                    // firma su propio informe y nadie más puede hacerlo por él.
                    signers: { select: { userId: true, studentId: true } },
                    signatures: { select: { userId: true, studentId: true, signedAt: true } }
                },
                orderBy: [{ year: "desc" }, { periodIndex: "asc" }]
            }
        }
    });

    if (!student) redirect("/login");

    // El que está cursando; entre un año y el otro, el que terminó, que es del que hay
    // clases y notas para mostrar. Antes era la primera inscripción, en cualquier orden.
    const moment = courseMoment(student.enrollments);
    const mainCourse = moment.shown[0]?.course ?? null;

    const courseIds = student.enrollments.filter(e => e.status === "ACTIVE").map(e => e.course.id);

    // Próximas clases
    const upcomingLessons = await prisma.lesson.findMany({
        where: { courseId: { in: courseIds }, status: "ACTIVE", date: { gte: instituteToday() } },
        orderBy: { date: "asc" },
        take: 5,
        include: {
            course: { include: { teacher: { select: { name: true, avatarUrl: true } } } },
            schedule: true
        }
    });

    // Tareas pendientes
    const pendingFeesCount = await prisma.fee.count({
        where: { studentId: student.id, status: { in: ["PENDING", "PARTIAL", "OVERDUE"] }, ...excludeNotYetDueFees() }
    });

    const pendingTasks = [
        ...(pendingFeesCount > 0 ? [{ id: "fees", title: `Pagar cuotas pendientes (${pendingFeesCount})`, type: "FINANCE", dueDate: "" }] : []),
        ...upcomingLessons.filter(l => l.type === "EXAM").map(l => ({
            id: l.id, title: `Examen: ${l.topic}`, type: "ACADEMIC",
            dueDate: formatDate(l.date, "day", "numericFull")
        }))
    ];

    // Estadísticas académicas
    let academicStats = { totalLessons: 0, passedLessons: 0, presentsCount: 0, absentsCount: 0 };

    if (mainCourse) {
        const mainCourseId = mainCourse.id;
        // La asistencia es la del año de ese curso: en marzo empieza de cero.
        const since = attendanceSince(moment.shown);
        const ofTheYear = { status: "ACTIVE", ...(since ? { date: { gte: since } } : {}) };
        academicStats.totalLessons = await prisma.lesson.count({ where: { courseId: mainCourseId, status: "ACTIVE" } });
        academicStats.passedLessons = await prisma.lesson.count({ where: { courseId: mainCourseId, status: "ACTIVE", date: { lt: instituteToday() } } });
        academicStats.presentsCount = await prisma.attendance.count({ where: { studentId: student.id, lesson: ofTheYear, status: { in: ["PRESENT", "LATE"] } } });
        academicStats.absentsCount = await prisma.attendance.count({ where: { studentId: student.id, lesson: ofTheYear, status: "ABSENT" } });
    }

    // ── Métricas de práctica ──────────────────────────────────────────────────
    const rawSessions = await prisma.practiceSession.findMany({
        where: { studentId: student.id },
        include: {
            lesson: { select: { topic: true, course: { select: { name: true, level: true, color: true } } } }
        },
        orderBy: { completedAt: "desc" },
        take: 20
    });

    const practiceSessions = rawSessions.map(s => ({
        id: s.id,
        type: s.type as string,
        accuracyPct: s.accuracyPct,
        phrasesAttempted: s.phrasesAttempted,
        phrasesCorrect: s.phrasesCorrect,
        durationSeconds: s.durationSeconds,
        weakArea: s.weakArea,
        completedAt: s.completedAt.toISOString(),
        lessonTopic: s.lesson.topic,
        courseName: familyCourseName(s.lesson.course),
        courseColor: s.lesson.course.color,
    }));

    // La conversación no se corrige: cuenta como sesión y como tiempo, no en la precisión.
    const gradedSessions = practiceSessions.filter(s => s.type !== "CHAT");
    const practiceMetrics = {
        totalSessions: practiceSessions.length,
        avgAccuracy: gradedSessions.length > 0
            ? Math.round(gradedSessions.reduce((s, x) => s + x.accuracyPct, 0) / gradedSessions.length)
            : null,
        totalMinutesPracticed: Math.round(
            practiceSessions.reduce((s, x) => s + x.durationSeconds, 0) / 60
        ),
        recentSessions: practiceSessions.slice(0, 8),
    };

    // Edad
    const isMinor = isMinorStudent(student.birthDate);

    // Las firmas del instituto que salen impresas en el boletín (FEAT-21).
    const reports = await withSignatureLines(student.studentReports);

    // Su propia firma de referencia, para mostrársela mientras firma (FEAT-09).
    const signatureReference = await prisma.signatureReference.findUnique({
        where: { studentId: student.id },
        select: { strokeData: true }
    });

    return (
        <div className="min-h-screen bg-background pb-20">
            <Navbar currentActiveRole={activeRole} />
            {/* Va afuera del `main`, que es a quien la barra de la izquierda le hace lugar. */}
            <div className="container mx-auto px-6 md:pl-20 pt-12">
                <h1 className="text-3xl font-black italic uppercase tracking-tight"><SeasonTitle text="Hub de Progreso" /></h1>
                <p className="text-muted-foreground font-medium">Análisis detallado de tu trayectoria académica.</p>
            </div>
            <StudentAcademicsView
                student={student}
                enrolledCourse={mainCourse}
                upcomingLessons={upcomingLessons}
                pendingTasks={pendingTasks}
                isMinor={isMinor}
                recentGrades={student.grades}
                academicStats={academicStats}
                practiceMetrics={practiceMetrics}
                reports={reports}
                signatureReference={signatureReference?.strokeData ?? null}
            />
        </div>
    );
}
