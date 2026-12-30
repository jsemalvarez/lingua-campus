"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { FeeCorrectionDialog } from "@/components/financials/FeeCorrectionDialog";

const buttonClass = "flex h-11 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors";

/**
 * El lápiz y el tacho de una cuota de Deudores. Están siempre, también en la que tiene
 * una parte pagada: antes ahí desaparecían, sin decir por qué (FIN-40). Los dos abren
 * la misma ventana.
 */
export function PendingFeeActions({ feeId }: { feeId: string }) {
    const [correcting, setCorrecting] = useState<"amount" | "delete" | null>(null);
    const close = () => setCorrecting(null);

    return (
        <div className="flex shrink-0">
            <button type="button" onClick={() => setCorrecting("amount")} title="Corregir la cuota" aria-label="Corregir la cuota" className={`${buttonClass} hover:bg-muted hover:text-foreground`}>
                <Pencil size={15} />
            </button>
            <button type="button" onClick={() => setCorrecting("delete")} title="Borrar la cuota" aria-label="Borrar la cuota" className={`${buttonClass} hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400`}>
                <Trash2 size={15} />
            </button>
            {correcting && <FeeCorrectionDialog feeId={feeId} mode={correcting} onClose={close} onSaved={close} />}
        </div>
    );
}
