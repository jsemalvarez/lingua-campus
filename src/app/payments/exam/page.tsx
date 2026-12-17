import { redirect } from "next/navigation";
import Link from "next/link";
import { CalendarDays, ChevronLeft } from "lucide-react";
import prisma from "@/lib/prisma";
import { Navbar } from "@/components/layout/Navbar";
import { INSTITUTE_ADMINS, requireRole } from "@/lib/authz";
import { STUDENT_STATUS } from "@/lib/studentStatus";
import { loadExamPayments } from "./data";
import { ExamPayments } from "./components/ExamPayments";

/**
 * Quién pagó el examen final, quién pagó una parte y quién no (FEAT-38). El examen se
 * carga en cada curso, como siempre: acá se mira y se cobra.
 */
export default async function ExamPaymentsPage() {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) redirect("/dashboard");

    // La secretaría cobra y ve lo que debe cada alumno, no las sumas: los totales son
    // de la dirección, igual que en Finanzas. No se los manda a la pantalla.
    const withTotals = auth.activeRole !== "SECRETARY";
    const [exam, students] = await Promise.all([
        loadExamPayments(auth.instituteId, { withTotals }),
        prisma.student.findMany({
            where: { instituteId: auth.instituteId, status: STUDENT_STATUS.ACTIVE },
            select: { id: true, name: true },
            orderBy: { name: "asc" }
        })
    ]);

    return (
        <div className="min-h-screen bg-background pb-20">
            <Navbar currentActiveRole={auth.activeRole} />

            <main className="container mx-auto px-4 sm:px-6 py-8 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-6xl">
                <Link href="/payments" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 w-fit">
                    <ChevronLeft size={14} /> Volver a Finanzas
                </Link>

                <div className="flex flex-col gap-2.5">
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Pagos del examen {exam.year}</h1>
                    {exam.dates && (
                        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                                <CalendarDays size={15} className="text-primary shrink-0" />
                                <span>
                                    {exam.dates.past ? "Venció" : "Vence"} {exam.dates.sameDay ? "el" : "del"}{" "}
                                    <span className="text-foreground font-semibold">{exam.dates.label}</span>
                                    {!exam.dates.sameDay && ", según el curso"}
                                </span>
                            </span>
                            <span>{exam.dates.past ? "Lo impago ya es deuda" : "Al día siguiente, lo impago es deuda"}</span>
                        </p>
                    )}
                </div>

                <ExamPayments exam={exam} students={students.map((s) => ({ id: s.id, name: s.name.trim() }))} />
            </main>
        </div>
    );
}
