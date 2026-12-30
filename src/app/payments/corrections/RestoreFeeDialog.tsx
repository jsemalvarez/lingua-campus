"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { formatCurrency } from "@/lib/utils";
import { TOLERANCE } from "@/lib/feeAmount";
import { previewRestoreAction, restoreFeeAction } from "../correctionActions";

const money = (n: number) => `$${formatCurrency(n)}`;

type Preview = { amount: number; fromCredit: number; remaining: number };

/**
 * Reponer una cuota borrada (FEAT-26). Antes de confirmar dice cómo queda, o por qué no
 * se puede: ya no está en el curso, ya se cargó de nuevo, el saldo ya se gastó.
 */
export function RestoreFeeDialog({ deletionId, studentName, feeLabel, courseName, onClose }: {
    deletionId: string;
    studentName: string;
    feeLabel: string;
    courseName: string | null;
    onClose: () => void;
}) {
    const ids = useId();
    const [isPending, startTransition] = useTransition();
    const [preview, setPreview] = useState<Preview | null>(null);
    /** No se puede reponer: queda el motivo y nada para confirmar. */
    const [blocked, setBlocked] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        let current = true;
        previewRestoreAction(deletionId).then(
            (res) => {
                if (!current) return;
                if (res.success) setPreview(res.preview);
                else setBlocked(res.error);
            },
            () => { if (current) setBlocked("No se pudo abrir el registro. Probá de nuevo en un momento."); }
        );
        return () => { current = false; };
    }, [deletionId]);

    const restore = () => {
        setError("");
        startTransition(async () => {
            const res = await restoreFeeAction(deletionId);
            if (!res.success) {
                setError(res.error);
                return;
            }
            // Dentro de la transición: se cierra cuando la fila de atrás ya dice que se repuso.
            startTransition(() => {
                toast.success("Cuota repuesta");
                onClose();
            });
        });
    };

    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto whitespace-normal text-left">
                <section aria-labelledby={`${ids}-title`} className="flex flex-col gap-4">
                    <div>
                        <h2 id={`${ids}-title`} className="text-lg font-extrabold tracking-tight">Reponer la cuota</h2>
                        <p className="mt-0.5 text-sm text-muted-foreground">{studentName} · {feeLabel}{courseName ? ` (${courseName})` : ""}</p>
                    </div>

                    <div aria-live="polite" className="flex min-h-[84px] flex-col justify-center gap-2 rounded-xl border border-border bg-muted/40 p-4 text-sm font-semibold leading-snug">
                        {blocked && <p>{blocked}</p>}
                        {!blocked && !preview && <p className="font-normal text-muted-foreground">Un momento…</p>}
                        {preview && (
                            <>
                                <p>Vuelve con el monto que tenía: {money(preview.amount)}.</p>
                                {preview.fromCredit > TOLERANCE && (
                                    <p className="text-blue-700 dark:text-blue-300">{money(preview.fromCredit)} salen de su saldo a favor y vuelven a la cuota.</p>
                                )}
                                {preview.remaining > TOLERANCE
                                    ? <p className="text-amber-700 dark:text-amber-400">Queda debiendo {money(preview.remaining)}.</p>
                                    : <p className="text-emerald-700 dark:text-emerald-300">Queda saldada.</p>}
                            </>
                        )}
                    </div>

                    {error && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}

                    <div className="flex justify-end gap-2.5">
                        <Button type="button" variant="outline" className="h-11 px-4 font-bold" onClick={onClose}>{blocked ? "Cerrar" : "Cancelar"}</Button>
                        {!blocked && (
                            <Button type="button" disabled={!preview || isPending} onClick={restore} className="h-11 border-none bg-emerald-700 px-5 font-bold text-white hover:bg-emerald-800">
                                {isPending ? "Reponiendo…" : "Reponer"}
                            </Button>
                        )}
                    </div>
                </section>
            </DialogContent>
        </Dialog>
    );
}
