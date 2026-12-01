import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { AlertCircle } from "lucide-react";
import { getDebtorsReportAction } from "../billingActions";
import { DebtorsClient } from "./DebtorsClient";
import { formatFeeLabel, getMonthName } from "@/lib/utils";
import { instituteMonth } from "@/lib/dates";
import { getActiveRole } from "@/lib/roles";
import { debtorSituation } from "@/lib/debtorSituation";

export default async function DebtorsPage() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.email) redirect("/login");

    const sessionUser = session.user;
    const userRoles = sessionUser.roles ?? [];
    const activeRole = await getActiveRole(userRoles);

    const allowedRoles = ["ADMIN", "SECRETARY", "SUPERADMIN"];
    if (!allowedRoles.includes(activeRole)) {
        redirect("/dashboard");
    }

    const result = await getDebtorsReportAction();
    if (!result.success || !result.data) {
        return <div className="p-10 text-center">Error al cargar deudores.</div>;
    }

    const debtors = result.data;

    const { month: currentMonth, year: currentYear } = instituteMonth();


    // Agrupar por estudiante para totales
    const summary = debtors.reduce((acc: any, fee) => {
        const sid = fee.studentId;
        const isCurrent = fee.month === currentMonth && fee.year === currentYear;
        const owed = fee.originalAmount - fee.paidAmount;

        if (!acc[sid]) {
            acc[sid] = {
                name: fee.student.name,
                phone: fee.student.phone,
                // Dónde está el alumno hoy, no el curso de cada cuota (FIN-09).
                situation: debtorSituation(fee.student, currentYear),
                totalOwed: 0,
                currentMonthOwed: 0,
                previousMonthsOwed: 0,
                months: [],
            };
        }

        acc[sid].totalOwed += owed;
        if (isCurrent) {
            acc[sid].currentMonthOwed += owed;
        } else {
            acc[sid].previousMonthsOwed += owed;
        }

        // El que dejó el curso sigue en la vista por defecto —su deuda es real—,
        // y la cuota lo dice: el listado del curso ya no lo muestra (FEAT-18).
        const leftCourse = fee.enrollment?.status === "INCOMPLETE";
        const courseText = fee.enrollment?.course.name
            ? ` (${fee.enrollment.course.name}${leftCourse ? " · dejó el curso" : ""})`
            : "";

        acc[sid].months.push({
            feeId: fee.id,
            label: `${formatFeeLabel(fee.type, fee.month, fee.year, fee.outing?.name)}${courseText}`,
            isCurrent,
            amount: owed,
            isPaid: fee.paidAmount > 0,
            // El período crudo, además de la etiqueta ya armada: es con lo que
            // filtra por mes la pantalla. Ojo con las matrículas y los derechos
            // de examen, que van con `month = 0` a propósito (FIN-12, FIN-17) y
            // por eso no caen en ningún mes del selector.
            month: fee.month,
            year: fee.year,
            // Los ejes del selector de FIN-09. La cuota suelta no tiene curso
            // (FIN-22): cuenta como de curso activo para no perderla en silencio.
            studentArchived: fee.student.status === "ARCHIVED",
            courseActive: !fee.enrollment || fee.enrollment.course.status === "ACTIVE",
            leftCourse,
        });
        return acc;
    }, {});

    const summaryList = Object.values(summary).sort((a: any, b: any) => b.totalOwed - a.totalOwed) as any[];

    return (
        <div className="min-h-screen bg-background pb-20">
            <Navbar currentActiveRole={activeRole} />
            <main className="container mx-auto px-4 py-8 max-w-5xl">
                <header className="mb-8">
                    <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-3">
                        <AlertCircle className="text-rose-600" size={32} />
                        Reporte de Deudores
                    </h1>
                    <p className="text-muted-foreground mt-1 text-sm sm:text-base">
                        Listado detallado de saldos pendientes y cuotas vencidas.
                    </p>
                </header>

                <DebtorsClient
                    summaryList={summaryList}
                    currentMonthLabel={`${getMonthName(currentMonth)} ${currentYear}`}
                    currentMonth={currentMonth}
                    currentYear={currentYear}
                />
            </main>
        </div>
    );
}
