import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { dayStartFromKey, monthDays, yearDays, dayKey } from "@/lib/dates";
import { formatFeeLabel } from "@/lib/utils";
import { CorrectionsClient, type CorrectionRow } from "./CorrectionsClient";
import { SectionHeading } from "../components/SectionHeading";

export default async function FeeCorrectionsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
    // Sólo ADMIN, igual que la liquidación de sueldos. La secretaría corrige y borra
    // —la cuota es lo suyo, lo definió el instituto en SEC-03—, pero el seguimiento
    // es control del dueño. Y el link escondido no es un permiso: acá se entra
    // escribiendo la URL igual que a cualquier otra pantalla.
    const user = await requireRole(["ADMIN"]);
    if (!user) redirect("/dashboard");

    const params = await searchParams;
    const yearParam = typeof params?.year === "string" ? parseInt(params.year, 10) : NaN;
    const monthParam = typeof params?.month === "string" ? parseInt(params.month, 10) : NaN;

    const year = Number.isInteger(yearParam) ? yearParam : null;
    const month = year && Number.isInteger(monthParam) && monthParam >= 1 && monthParam <= 12 ? monthParam : null;

    // El período filtra por *cuándo se corrigió*, no por el período de la cuota: la
    // pregunta que contesta esta pantalla es "qué se tocó este mes".
    // Sin año elegido no hay filtro, y es el estado por omisión a propósito —
    // corregir una cuota es raro, y un mes vacío no se distingue de una pantalla
    // que no anduvo.
    const days = year ? (month ? monthDays({ year, month }) : yearDays(year)) : null;
    const when = days ? { gte: dayStartFromKey(dayKey(days.first)), lt: dayStartFromKey(dayKey(days.next)) } : undefined;

    const [deletions, changes, operators] = await Promise.all([
        prisma.feeDeletion.findMany({ where: { instituteId: user.instituteId, ...(when ? { deletedAt: when } : {}) } }),
        prisma.feeAmountChange.findMany({ where: { instituteId: user.instituteId, ...(when ? { changedAt: when } : {}) } }),
        // Los operadores se resuelven acá y no por relación: los registros no tienen
        // clave foránea a `User` a propósito (ver los modelos). Sin filtrar por estado:
        // que a quien corrigió lo hayan dado de baja después no puede borrarlo de acá.
        prisma.user.findMany({ where: { instituteId: user.instituteId }, select: { id: true, name: true } })
    ]);
    const nameOf = new Map(operators.map((o) => [o.id, o.name]));
    const operator = (id: string | null) => (id && nameOf.get(id)) ?? "Usuario desconocido";

    const feeOf = (r: { type: (typeof deletions)[number]["type"]; month: number; year: number; courseName: string | null }) => ({
        // La cuota de una salida guarda en `courseName` el nombre de la salida, que es
        // como se nombra: la salida no tiene curso (FEAT-36).
        feeLabel: formatFeeLabel(r.type, r.month, r.year, r.type === "OUTING" ? r.courseName : null),
        courseName: r.type === "OUTING" ? null : r.courseName ?? "Sin curso"
    });

    const rows: CorrectionRow[] = [
        ...deletions.map((d): CorrectionRow => ({
            kind: "deletion",
            id: d.id,
            at: d.deletedAt.toISOString(),
            studentId: d.studentId,
            studentName: d.studentName,
            ...feeOf(d),
            amount: d.amount,
            credited: d.credited,
            reason: d.reason,
            operatorName: operator(d.deletedById),
            restored: d.restoredAt ? { at: d.restoredAt.toISOString(), by: operator(d.restoredById) } : null,
            // La de una salida se resuelve desde la salida, y la que no tenía curso no
            // tiene adónde volver: suelta es la que duplica cuotas (FIN-22).
            canRestore: !d.restoredAt && d.type !== "OUTING" && !!(d.feeId || d.enrollmentId || d.courseName)
        })),
        ...changes.map((c): CorrectionRow => ({
            kind: "change",
            id: c.id,
            at: c.changedAt.toISOString(),
            studentId: c.studentId,
            studentName: c.studentName,
            ...feeOf(c),
            from: c.fromAmount,
            to: c.toAmount,
            credited: c.credited,
            reason: c.reason,
            operatorName: operator(c.changedById)
        }))
    ].sort((a, b) => b.at.localeCompare(a.at));

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <SectionHeading title="Correcciones de cuotas">
                Los montos que se cambiaron y las cuotas que se borraron, con quién lo hizo y por qué.
            </SectionHeading>

            <CorrectionsClient rows={rows} year={year} month={month} />
        </div>
    );
}
