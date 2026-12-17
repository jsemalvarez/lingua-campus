import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { PayrollClient } from "./PayrollClient";
import { requireRole } from "@/lib/authz";
import { SectionHeading } from "../components/SectionHeading";

export default async function PayrollPage() {
    // Sólo ADMIN: los sueldos son del dueño del instituto (SEC-03). La pantalla
    // de finanzas ya escondía el botón que trae acá, pero el link escondido no
    // es un permiso: hasta ahora la secretaría entraba escribiendo la URL y veía
    // lo que cobra cada profesor.
    const user = await requireRole(["ADMIN"]);
    if (!user) redirect("/dashboard");

    const activeRole = user.activeRole;

    // Buscamos a los profesores activos del instituto
    const teachers = await prisma.user.findMany({
        where: {
            instituteId: user.instituteId,
            status: "ACTIVE",
            roles: { has: "TEACHER" }
        },
        select: {
            id: true,
            name: true,
            email: true,
            hourlyRate: true
        },
        orderBy: { name: "asc" }
    });

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <SectionHeading title="Liquidación General de Sueldos">
                Gestiona y registra el pago de haberes para todos los docentes del instituto.
            </SectionHeading>

            <PayrollClient teachers={teachers as { id: string; name: string; email: string | null; hourlyRate: number | null }[]} />
        </div>
    );
}
