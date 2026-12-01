import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { Navbar } from "@/components/layout/Navbar";
import { CalendarDays, ChevronLeft } from "lucide-react";
import { dayKey, formatDate, instituteToday } from "@/lib/dates";
import { formatCurrency } from "@/lib/utils";
import { STUDENT_STATUS } from "@/lib/studentStatus";
import { loadOuting, summarize } from "../data";
import { EditOutingButton } from "../components/OutingFormDialog";
import { OutingDetail } from "../components/OutingDetail";
import { AddParticipantsButton } from "../components/AddParticipantsDialog";

/**
 * Una salida por dentro (FEAT-36). Contesta dos preguntas por separado (01/12):
 * la plata —«Falta cobrar» y «Pagaron», con todos los que tienen cuota— y la
 * asistencia —«Van» y «Sin asistir»—.
 */
export default async function OutingPage(props: { params: Promise<{ id: string }> }) {
    const { id } = await props.params;
    const auth = await requireRole(["ADMIN", "SECRETARY"]);
    if (!auth) redirect("/courses");

    const outing = await loadOuting(id, auth.instituteId);
    if (!outing) notFound();

    const s = summarize(outing);
    const past = outing.date.getTime() < instituteToday().getTime();

    // Para sumar: los alumnos activos con su curso, y los cursos activos con sus alumnos.
    const [students, courses] = await Promise.all([
        prisma.student.findMany({
            where: { instituteId: auth.instituteId, status: STUDENT_STATUS.ACTIVE },
            select: {
                id: true,
                name: true,
                enrollments: { where: { status: "ACTIVE" }, select: { course: { select: { name: true } } } }
            },
            orderBy: { name: "asc" }
        }),
        prisma.course.findMany({
            where: { instituteId: auth.instituteId, status: "ACTIVE" },
            select: {
                id: true,
                name: true,
                enrollments: {
                    where: { status: "ACTIVE", student: { status: STUDENT_STATUS.ACTIVE } },
                    select: { studentId: true }
                }
            },
            orderBy: { name: "asc" }
        })
    ]);

    return (
        <div className="min-h-screen bg-background pb-20">
            <Navbar currentActiveRole={auth.activeRole} />

            <main className="container mx-auto px-4 sm:px-6 py-8 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-6xl">
                <Link href={past ? "/courses/outings?tab=pasadas" : "/courses/outings"} className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 w-fit">
                    <ChevronLeft size={14} /> Volver a Salidas
                </Link>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="flex flex-col gap-2.5">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{outing.name}</h1>
                        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                                <CalendarDays size={15} className="text-primary" />
                                <span className="text-foreground font-semibold first-letter:uppercase">{formatDate(outing.date, "day", "weekdayDayMonth")}</span>
                            </span>
                            <span><span className="text-foreground font-bold">${formatCurrency(outing.price)}</span> por alumno</span>
                            <span>{past ? "Ya pasó: lo impago es deuda" : "La cuota vence el día de la salida"}</span>
                        </p>
                        {outing.description && <p className="text-sm text-muted-foreground max-w-2xl whitespace-pre-line">{outing.description}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <EditOutingButton
                            initial={{ name: outing.name, dateKey: dayKey(outing.date), price: outing.price, description: outing.description }}
                            edit={{
                                outingId: outing.id,
                                goingCount: s.going.length,
                                absentCount: s.absent.length,
                                going: s.going.filter((r) => !r.feeGone).map((r) => ({ capital: r.capital, cash: r.cash, originalAmount: r.originalAmount })),
                                absentOwed: s.absentOwedTotal,
                                owedTotal: s.owedTotal
                            }}
                        />
                        <AddParticipantsButton
                            outing={{ id: outing.id, price: outing.price, dateLabel: formatDate(outing.date, "day", "weekdayDayMonth") }}
                            participantIds={s.going.map((r) => r.studentId)}
                            absentIds={s.absent.map((r) => r.studentId)}
                            students={students.map((st) => ({
                                id: st.id,
                                name: st.name.trim(),
                                course: [...new Set(st.enrollments.map((e) => e.course.name))].join(" · ")
                            }))}
                            courses={courses.map((c) => ({ id: c.id, name: c.name, studentIds: c.enrollments.map((e) => e.studentId) }))}
                        />
                    </div>
                </div>

                <OutingDetail
                    outing={{ id: outing.id, name: outing.name, price: outing.price, dateLabel: formatDate(outing.date, "day", "weekdayDayMonth"), past }}
                    summary={{
                        going: s.going.length,
                        courseCount: s.courseCount,
                        goingPaid: s.goingPaidCount,
                        goingPartial: s.goingPartialCount,
                        collectedTotal: s.collectedTotal,
                        discountTotal: s.discountTotal,
                        owedTotal: s.owedTotal
                    }}
                    owed={s.owed}
                    paid={s.paid}
                    absent={s.absent}
                    students={students.map((st) => ({ id: st.id, name: st.name.trim() }))}
                />
            </main>
        </div>
    );
}
