import { cn } from "@/lib/utils";

/**
 * Cuánto lleva pagado de una cuota: la barra y «Pagado $ X de $ Y». La comparten
 * «Próximos pagos» y el detalle de cuotas, en el portal de las familias y en el
 * campus del alumno adulto (FIN-39).
 */
export function FeeProgress({ paidAmount, originalAmount, barClassName }: {
    paidAmount: number;
    originalAmount: number;
    barClassName: string;
}) {
    const formatter = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
    const progress = originalAmount > 0
        ? Math.min(100, Math.round((paidAmount / originalAmount) * 100))
        : 0;

    return (
        <div className="space-y-1.5">
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div className={cn("h-full rounded-full transition-all", barClassName)} style={{ width: `${progress}%` }} />
            </div>
            <p className="text-xs text-muted-foreground font-medium">
                Pagado {formatter.format(paidAmount)} de {formatter.format(originalAmount)}
            </p>
        </div>
    );
}
