import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { getActiveRole } from "@/lib/roles";
import { StudentAdministrationView } from "../dashboard/components/StudentAdministrationView";
import { instituteToday, isMinorStudent } from "@/lib/dates";
import { feeStanding, upcomingFeeDate } from "@/lib/feeDue";
import { FAMILY_FEES, FAMILY_PAYMENTS, paymentRows } from "@/lib/paymentRows";
import { formatFeeLabel } from "@/lib/utils";
import { familyCourseName } from "@/lib/courseLabel";

export default async function StudentAdministrationPage() {
    const session = await getServerSession(authOptions);
    // El `id` alimenta la búsqueda del alumno; sin él la consulta ni siquiera es
    // válida para Prisma.
    if (!session?.user?.id) redirect("/login");

    const sessionUser = session.user;
    const userRoles = sessionUser.roles ?? [];
    const activeRole = await getActiveRole(userRoles);

    if (activeRole !== "STUDENT") {
        redirect("/dashboard");
    }

    const student = await prisma.student.findUnique({
        where: { id: session.user.id },
        select: {
            name: true,
            birthDate: true,
            creditBalance: true,
            fees: {
                where: FAMILY_FEES,
                orderBy: [{ year: 'desc' }, { month: 'desc' }],
                include: {
                    payments: FAMILY_PAYMENTS,
                    // Las fechas del examen y del inicio son los vencimientos del derecho de
                    // examen y de la matrícula, y el nombre va en la etiqueta (FIN-19).
                    enrollment: { select: { course: { select: { examDate: true, startDate: true, name: true, level: true } } } },
                    // La cuota de una salida se nombra con la salida (FEAT-36).
                    outing: { select: { name: true } }
                }
            }
        }
    });

    if (!student) redirect("/login");

    // Doble verificación de edad (Seguridad)
    // Sin fecha de nacimiento cuenta como menor: escribir la dirección no saltea el menú.
    const isMinor = isMinorStudent(student.birthDate);

    if (isMinor) {
        redirect("/dashboard");
    }

    const today = instituteToday();
    const fees = student.fees.map(f => ({
        ...f,
        label: formatFeeLabel(f.type, f.month, f.year, f.outing?.name ?? (f.enrollment ? familyCourseName(f.enrollment.course) : null)),
        standing: feeStanding(f, today),
        upcomingDate: upcomingFeeDate(f, today)
    }));

    return (
        <div className="min-h-screen bg-background">
            <Navbar currentActiveRole={activeRole} />
            {/* La vista es de cliente: dónde cae cada cuota se decide acá, con el
                mismo hoy y la misma regla que el portal de las familias. */}
            <StudentAdministrationView
                student={student}
                // La vista cuenta como impago todo lo que no sea PAID, y la anulada no es
                // deuda (FIN-33): sólo está por los pagos que tuvo.
                fees={fees.filter(f => f.status !== "CANCELLED")}
                payments={paymentRows(fees, f => ({ label: f.label, studentName: student.name }))}
            />
        </div>
    );
}
