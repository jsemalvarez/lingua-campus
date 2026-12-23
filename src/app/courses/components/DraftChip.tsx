import { Pencil } from "lucide-react";

/** La marca de un curso en borrador (FEAT-40), la misma en todas las pantallas. */
export function DraftChip() {
    return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-muted-foreground/70 px-2.5 py-0.5 text-xs font-bold text-foreground/80 whitespace-nowrap">
            <Pencil size={12} aria-hidden="true" />Borrador
        </span>
    );
}
