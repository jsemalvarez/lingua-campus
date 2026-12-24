"use client";

import { useState, useTransition } from "react";
import { UserMinus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatCurrency } from "@/lib/utils";
import { feeAtPrice } from "@/lib/feeAmount";
import type { ParticipantRow } from "../data";
import { removeOutingParticipantAction } from "../actions";

const inputClass = "w-full h-11 px-3.5 rounded-lg border border-input bg-background/50 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";
const money = (n: number) => `$${formatCurrency(n)}`;
const TOLERANCE = 0.005;

/**
 * Sacar a alguien de la salida (aprobado el 01/12). Se escribe un solo número, lo
 * que se le cobra igual, y el diálogo dice cómo queda con la misma cuenta que el
 * servidor: lo pagado de más, al saldo a favor; lo de menos, debiendo; en $ 0 y
 * sin pagos, la cuota se borra.
 */
export function RemoveParticipantForm({ outing, row, onDone }: {
    outing: { id: string; name: string; price: number; dateLabel: string };
    row: ParticipantRow;
    onDone: () => void;
}) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState("");
    const [chargeText, setChargeText] = useState("0");
    const [reason, setReason] = useState("");

    const charge = Number(chargeText.replace(/[^\d.]/g, "")) || 0;
    const paidSomething = row.capital > TOLERANCE;
    const tooMuch = charge > outing.price + TOLERANCE;

    const lines: { text: string; tone: string }[] = [];
    if (tooMuch) {
        lines.push({ text: `No puede pasar de ${money(outing.price)}, el precio de la salida.`, tone: "text-red-600 dark:text-red-400" });
    } else if (charge <= TOLERANCE && !paidSomething) {
        lines.push({ text: "No se le cobra nada: la cuota de la salida se borra.", tone: "text-foreground" });
    } else {
        const after = feeAtPrice(row, charge);
        const creditDelta = after.credit - row.credit;
        if (charge <= TOLERANCE) {
            lines.push({ text: "No se le cobra nada de la salida.", tone: "text-foreground" });
        } else if (after.remaining <= TOLERANCE) {
            lines.push({ text: `La cuota de la salida queda en ${money(charge)}, saldada.`, tone: "text-emerald-600 dark:text-emerald-300" });
        } else {
            lines.push({ text: `La cuota de la salida queda en ${money(charge)}.`, tone: "text-foreground" });
            lines.push({
                text: paidSomething ? `Pagó ${money(row.collected)} y queda debiendo ${money(after.remaining)}.` : `Queda debiendo ${money(after.remaining)}.`,
                tone: "text-amber-600 dark:text-amber-400"
            });
        }
        if (creditDelta > TOLERANCE) {
            lines.push({ text: `${money(creditDelta)} pasan a su saldo a favor.`, tone: "text-blue-500 dark:text-blue-300" });
        }
    }

    const firstName = row.name.split(" ")[0];
    const canSubmit = !tooMuch && reason.trim().length > 0 && !isPending;

    const submit = () => {
        setError("");
        startTransition(async () => {
            const res = await removeOutingParticipantAction(outing.id, row.studentId, charge, reason);
            if (!res.success) {
                setError(res.error ?? "No se pudo sacar al alumno.");
                return;
            }
            // Como al sumar: la respuesta de la acción ya trae la salida nueva, y el
            // diálogo se cierra junto con ella (ver `AddParticipantsDialog`).
            startTransition(() => onDone());
        });
    };

    const status = row.remaining > TOLERANCE
        ? (paidSomething ? { text: `Pagó ${money(row.collected)} · Faltan ${money(row.remaining)}`, tone: "text-amber-500" } : { text: `Debe ${money(row.remaining)}`, tone: "text-amber-500" })
        : { text: `Pagó ${money(row.collected)}`, tone: "text-primary dark:text-emerald-300" };

    return (
        <form action={submit} className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
                <div className="flex gap-3 items-start">
                    <span className="w-10 h-10 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center shrink-0"><UserMinus size={20} /></span>
                    <div>
                        <h2 className="text-lg font-extrabold tracking-tight">Sacar de la salida</h2>
                        <p className="text-sm text-muted-foreground"><span>{outing.name}</span> · <span>{outing.dateLabel}</span></p>
                    </div>
                </div>
                <button type="button" onClick={onDone} aria-label="Cerrar" className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"><X size={18} /></button>
            </div>

            <div className="flex items-center gap-3 p-3.5 rounded-xl border border-border bg-background/60">
                <span aria-hidden="true" className="w-9 h-9 rounded-full bg-muted flex items-center justify-center text-sm font-extrabold shrink-0">{row.name.charAt(0).toUpperCase()}</span>
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold">{row.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{row.course}</p>
                </div>
                <span className={`text-sm font-bold text-right ${status.tone}`}>{status.text}</span>
            </div>

            <div className="flex flex-col gap-1.5">
                <label htmlFor="s-cobra" className="text-sm font-semibold">Se cobra igual ($)</label>
                <input id="s-cobra" type="number" min="0" step="any" className={inputClass} value={chargeText} onChange={(e) => setChargeText(e.target.value)} />
                <p className="text-xs text-muted-foreground">
                    Lo que se le cobra aunque no vaya, como el transporte. {paidSomething
                        ? "Si es $0, no se le cobra nada y lo que pagó pasa a su saldo a favor."
                        : "Si es $0, se le borra la cuota de la salida."}
                </p>
            </div>

            <div className="p-4 rounded-xl bg-muted/30 border border-border flex flex-col gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Cómo queda</span>
                {lines.map((l, i) => <p key={i} className={`text-sm font-semibold leading-snug ${l.tone}`}>{l.text}</p>)}
                {paidSomething && !tooMuch && <p className="text-xs text-muted-foreground pt-2 border-t border-border">No sale plata de la caja.</p>}
            </div>

            <div className="flex flex-col gap-1.5">
                <label htmlFor="s-motivo" className="text-sm font-semibold">Motivo</label>
                <input id="s-motivo" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Se enfermó, viaja con la familia…" maxLength={200} />
            </div>

            {error && <p className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}

            <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" onClick={onDone}>Cancelar</Button>
                <Button type="submit" disabled={!canSubmit} className="bg-red-700 hover:bg-red-800 text-white font-bold border-none">
                    {isPending ? "Sacando…" : `Sacar a ${firstName}`}
                </Button>
            </div>
        </form>
    );
}
