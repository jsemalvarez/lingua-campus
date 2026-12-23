import { getServerSession } from "next-auth";
import { NOT_DELETED } from "@/lib/studentStatus";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { Navbar } from "@/components/layout/Navbar";
import { getActiveRole } from "@/lib/roles";
import { GuardianAcademicsView } from "./components/GuardianAcademicsView";
import { GUARDIAN_SECTIONS, recordActivity } from "@/lib/activity";
import { instituteToday } from "@/lib/dates";
import { signatureLinesByReport } from "@/lib/reports/batchSignatureQuery";
import { COURSE_MEMBER_STATUSES } from "@/lib/enrollmentStatus";
import { attendanceSince, continuesText, courseMoment, startsText } from "@/lib/courseMoment";
import { familyCourseName } from "@/lib/courseLabel";

/**
 * Qué curso muestra Progreso (FEAT-40): el que está cursando; si no, el que terminó,
 * con el que sigue al lado si ya se publicó; y si es alumno nuevo, el que va a
 * empezar. La asistencia y las faltas son las de ese año: en marzo empiezan de cero y
 * no arrastran las del anterior.
 */
function courseView<
    E extends { status: string; course: { id: string; name: string; level: string | null; startDate: Date | null; endDate: Date | null; lessons: unknown[] } },
    A extends { lesson: { date: Date } }
>(student: { enrollments: E[]; attendances: A[] }) {
    const { current, finished, upcoming, shown } = courseMoment(student.enrollments);
    const main = shown[0]?.course ?? null;
    const label: "current" | "finished" | "upcoming" = current.length > 0 ? "current" : finished ? "finished" : "upcoming";
    const since = attendanceSince(shown);
    const next = upcoming && label !== "upcoming" ? upcoming.course : null;
    const lessonsOf = label === "finished" && upcoming ? upcoming.course : main;

    return {
        course: main,
        courseLabel: label,
        startsText: label === "upcoming" && main ? startsText(main) : null,
        next: next && { text: continuesText(main, next), startsText: startsText(next) },
        lessons: lessonsOf?.lessons ?? [],
        // «en Children 2»; con dos cursos a la vez, el porcentaje es de los dos.
        attendanceOf: shown.length > 1 ? "sus cursos" : main ? familyCourseName(main) : null,
        attendances: since ? student.attendances.filter(a => a.lesson.date >= since) : student.attendances,
    };
}

export default async function GuardianAcademicsPage({
    searchParams
}: {
    // `informe`: el que se abre al entrar desde «Para firmar» de la portada (FEAT-32).
    searchParams: Promise<{ informe?: string }>;
}) {
    const { informe } = await searchParams;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) redirect("/login");

    const sessionUser = session.user;
    const userRoles = sessionUser.roles ?? [];
    const role = await getActiveRole(userRoles);

    // Seguridad: Sólo tutores.
    if (role !== "GUARDIAN") {
        redirect("/dashboard");
    }

    const guardianId = sessionUser.id;
    if (!guardianId) redirect("/login");

    // Leer las notas y las asistencias no deja ningún rastro en la base: sin
    // esto, la pregunta del instituto —"¿los tutores las miran?"— no tiene
    // respuesta posible (FEAT-11).
    await recordActivity({
        subjectType: "USER",
        subjectId:   guardianId,
        instituteId: sessionUser.instituteId,
        roles:       userRoles,
        section:     GUARDIAN_SECTIONS.ACADEMICS,
    });

    // Fetch master relation
    const guardianLinks = await prisma.guardianStudentLink.findMany({
        where: { guardianId, student: NOT_DELETED },
        include: {
            student: {
                select: {
                    id: true,
                    name: true,
                    institute: { select: { name: true } },
                    // También el curso que terminó: cerrarlo no es dejar al chico sin
                    // curso, y sin esto la familia leía «Matriculación pendiente» (FIN-37).
                    // `status` ascendente pone primero el que se está cursando (ACTIVE < FINISHED).
                    enrollments: {
                        where: { status: { in: [...COURSE_MEMBER_STATUSES] } },
                        orderBy: { status: "asc" },
                        include: {
                            course: {
                                select: {
                                    id: true,
                                    name: true,
                                    level: true,
                                    color: true,
                                    startDate: true,
                                    endDate: true,
                                    teacher: {
                                        select: { name: true }
                                    },
                                    lessons: {
                                        where: { status: "ACTIVE", date: { gte: instituteToday() } },
                                        orderBy: { date: 'asc' },
                                        take: 10,
                                        select: { 
                                            id: true, 
                                            date: true, 
                                            topic: true, 
                                            schedule: { select: { startTime: true, endTime: true } }
                                        }
                                    }
                                }
                            }
                        }
                    },
                    // Sin las clases borradas: ver el comentario en academics/page.tsx
                    attendances: {
                        where: { lesson: { status: "ACTIVE" } },
                        orderBy: { lesson: { date: 'desc' } },
                        take: 30, // Mostramos un historial un poco más largo
                        include: {
                            lesson: { select: { date: true, topic: true, course: { select: { name: true, level: true, color: true } } } }
                        }
                    },
                    grades: {
                        where: { lesson: { status: "ACTIVE" } },
                        orderBy: { createdAt: 'desc' },
                        include: {
                            lesson: { select: { topic: true, course: { select: { color: true, name: true, level: true, teacher: { select: { name: true } } } } } }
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
                            // Firma de conformidad (FEAT-09): a quién le toca y quién ya firmó.
                            signers: { select: { userId: true, studentId: true } },
                            signatures: { select: { userId: true, studentId: true, signedAt: true } }
                        },
                        orderBy: [{ year: "desc" }, { periodIndex: "asc" }]
                    }
                }
            }
        }
    });

    if (guardianLinks.length === 0) {
        redirect("/dashboard"); // Si no tiene alumnos o es raro, que vaya al resúmen general a ver el alerta.
    }

    // Las firmas del instituto en el boletín (FEAT-21). Se resuelven en una sola
    // consulta para todos los informes de todos los hijos: la tanda se
    // identifica por cuatro columnas y no hay relación de Prisma que la cruce.
    const signatureLines = await signatureLinesByReport(
        guardianLinks.flatMap(l => l.student.studentReports)
    );

    const students = guardianLinks.map(l => ({
        ...l.student,
        ...courseView(l.student),
        studentReports: l.student.studentReports.map(r => ({
            ...r,
            signatureLines: signatureLines.get(r.id) ?? []
        }))
    }));

    // La firma de referencia es de la persona, no del alumno: un tutor con tres
    // hijos tiene una sola y le sirve para los informes de los tres.
    const signatureReference = await prisma.signatureReference.findUnique({
        where: { userId: guardianId },
        select: { strokeData: true }
    });

    return (
        <div className="min-h-screen bg-background">
            <Navbar currentActiveRole={role} />
            <GuardianAcademicsView
                students={students}
                viewerId={guardianId}
                signatureReference={signatureReference?.strokeData ?? null}
                initialReportId={informe}
            />
        </div>
    );
}
