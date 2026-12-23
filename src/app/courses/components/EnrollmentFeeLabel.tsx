import type { EnrollmentFeeState } from "@/lib/enrollmentFees";
import { cn, formatCurrency } from "@/lib/utils";

/**
 * Cómo está la matrícula de un alumno para el curso que se arma: «Matrícula 2027
 * pagada». Con `issued` —el curso recién publicado—, la que está sin pagar se lee
 * «emitida»: es lo que acaba de pasar.
 */
export function EnrollmentFeeLabel({ state, year, issued = false }: { state: EnrollmentFeeState; year: number; issued?: boolean }) {
    const text = (() => {
        switch (state.kind) {
            case "paid": return `Matrícula ${year} pagada`;
            case "partial": return `Matrícula ${year}: pagó $${formatCurrency(state.paid)}`;
            case "pending": return `Matrícula ${year} ${issued ? "emitida" : "sin pagar"}`;
            case "cancelled": return `Matrícula ${year} anulada`;
            case "elsewhere": return `Matrícula ${year} en otro curso`;
            case "none": return `Sin matrícula ${year}`;
        }
    })();

    return (
        <span className={cn(
            "text-xs font-bold",
            state.kind === "paid" ? "text-emerald-600 dark:text-emerald-400"
                : state.kind === "pending" && issued ? "text-purple-600 dark:text-purple-300"
                : state.kind === "partial" || state.kind === "pending" ? "text-amber-600 dark:text-amber-400"
                : "text-muted-foreground"
        )}>
            {text}
        </span>
    );
}
