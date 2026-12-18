import { redirect } from "next/navigation";
import { CalendarDays } from "lucide-react";
import prisma from "@/lib/prisma";
import { INSTITUTE_ADMINS, requireRole } from "@/lib/authz";
import { STUDENT_STATUS } from "@/lib/studentStatus";
import { loadExamPayments } from "./data";
import { ExamPayments } from "./components/ExamPayments";
import { SectionHeading } from "../components/SectionHeading";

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
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <SectionHeading title={`Pagos del examen ${exam.year}`}>
                {exam.dates && (
                    <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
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
            </SectionHeading>

            <ExamPayments exam={exam} students={students.map((s) => ({ id: s.id, name: s.name.trim() }))} />
        </div>
    );
}
