import { Card } from "@/components/ui/Card";
import { CalendarClock } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { FeeProgress } from "./FeeProgress";

export interface UpcomingFee {
    id: string;
    type: string;
    label: string;
    studentName?: string;
    originalAmount: number;
    paidAmount: number;
    /** El día del examen, el de la salida o el que empieza el curso; null si todavía no hay (`upcomingFeeDate`). */
    dueDate: Date | null;
}

function dueText(fee: UpcomingFee): string {
    if (!fee.dueDate) return "Pago futuro";
    const date = formatDate(fee.dueDate, "day", "numericFull");
    // «Vence el» diría que ese día todavía está a tiempo, y la matrícula es deuda desde
    // el día que empieza el curso (FIN-38).
    return fee.type === "ENROLLMENT" ? `El curso empieza el ${date}` : `Vence el ${date}`;
}

/**
 * Los pagos que todavía no vencen, fuera de la deuda: el derecho de examen antes
 * del examen, la cuota de una salida antes de la salida (FEAT-36) y la matrícula
 * antes de que empiece el curso (FIN-38). Se van pagando de a partes, así que lo que importa ver es cuánto llevan y cuándo vence.
 *
 * No usa hooks: lo arman tanto el portal de las familias (servidor) como el
 * estado de cuenta del alumno adulto (cliente).
 */
export function UpcomingFeesSection({ fees }: { fees: UpcomingFee[] }) {
    if (fees.length === 0) return null;

    const formatter = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
    // Primero lo que vence antes; lo que todavía no tiene fecha, al final.
    const byDate = [...fees].sort(
        (a, b) => (a.dueDate?.getTime() ?? Infinity) - (b.dueDate?.getTime() ?? Infinity) || 0
    );

    return (
        <section className="space-y-4">
            <div className="px-2">
                {/* Sin bajada: hablaba del examen y ahora también van las salidas.
                    Cada tarjeta dice su vencimiento (01/12/2026). */}
                <h3 className="text-xl font-black tracking-tight flex items-center gap-2">
                    <CalendarClock size={22} className="text-purple-500" /> Próximos pagos
                </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {byDate.map(fee => {
                    const remaining = Math.max(0, fee.originalAmount - fee.paidAmount);

                    return (
                        <Card
                            key={`upcoming-${fee.id}`}
                            className="p-6 border-y-0 border-r-0 border-l-4 border-l-purple-500 shadow-md bg-card rounded-[2rem] space-y-4"
                        >
                            <div className="flex items-start justify-between gap-4">
                                <div>
                                    {fee.studentName && (
                                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{fee.studentName}</p>
                                    )}
                                    <h4 className="text-lg font-black tracking-tight">{fee.label}</h4>
                                    <p className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded w-fit mt-1 bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-300">
                                        {dueText(fee)}
                                    </p>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1 leading-none">Falta</p>
                                    <p className="text-2xl font-black text-foreground">{formatter.format(remaining)}</p>
                                </div>
                            </div>

                            <FeeProgress paidAmount={fee.paidAmount} originalAmount={fee.originalAmount} barClassName="bg-purple-500" />
                        </Card>
                    );
                })}
            </div>
        </section>
    );
}
