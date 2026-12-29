"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { cn, formatCurrency } from "@/lib/utils";
import { amountCorrection, moneyOf, TOLERANCE } from "@/lib/feeAmount";
import { changeFeeAmountAction, deleteFeeAction, getFeeToCorrectAction, type FeeToCorrect } from "@/app/payments/correctionActions";

/** El mismo tope que valida el servidor (`feeCorrections.ts`). */
const REASON_MAX = 200;
const money = (n: number) => `$${formatCurrency(n)}`;

const plain = "text-foreground";
const amber = "text-amber-700 dark:text-amber-400";
const green = "text-emerald-700 dark:text-emerald-300";
const blue = "text-blue-700 dark:text-blue-300";
const red = "text-red-600 dark:text-red-400";

export type CorrectionMode = "amount" | "delete";
type Line = { text: string; tone: string };

/**
 * Lo que se escribe en un campo de plata, en números. «60.000» son sesenta mil: el
 * punto separa miles y la coma, centavos. `NaN` si no se entiende.
 */
function parseMoney(text: string): number {
    const clean = text.replace(/[\s$]/g, "");
    if (clean === "") return NaN;
    if (clean.includes(",")) return Number(clean.replace(/\./g, "").replace(",", "."));
    if (/^\d{1,3}(\.\d{3})+$/.test(clean)) return Number(clean.replace(/\./g, ""));
    return Number(clean);
}

/** «Pagó $62.100 y tuvo $6.900 de descuento», o sin el descuento si no hubo. */
function paidText(collected: number, discount: number): string {
    if (discount <= TOLERANCE) return `Pagó ${money(collected)}`;
    return collected > TOLERANCE
        ? `Pagó ${money(collected)} y tuvo ${money(discount)} de descuento`
        : `Tuvo ${money(discount)} de descuento`;
}

/** Cómo queda con el monto escrito, con la misma cuenta que el servidor. */
function amountLines(fee: FeeToCorrect, amount: number): { lines: Line[]; ok: boolean } {
    if (!Number.isFinite(amount) || amount <= TOLERANCE) {
        return { ok: false, lines: [{ text: "Escribí el monto correcto. Si no hay que cobrarla, usá «Borrar la cuota».", tone: red }] };
    }
    if (Math.abs(amount - fee.originalAmount) <= TOLERANCE) {
        return { ok: false, lines: [{ text: "Es el monto que ya tiene.", tone: "text-muted-foreground" }] };
    }

    const { collected } = moneyOf(fee);
    const after = amountCorrection(fee, amount);
    if (after.unchanged) {
        return { ok: false, lines: [{ text: `Queda igual: ${paidText(collected, fee.discount).replace(/^./, (c) => c.toLowerCase())}, y eso ya la salda.`, tone: "text-muted-foreground" }] };
    }

    const lines: Line[] = [];
    // Un descuento no se vuelve saldo: cuando sobra, la cuota vale lo que se cobra más
    // ese descuento, y se dice, porque no es el número que se escribió (`feeAtPrice`).
    const absorbed = after.originalAmount - amount > TOLERANCE;
    lines.push({
        text: absorbed
            ? `La cuota pasa de ${money(fee.originalAmount)} a ${money(after.originalAmount)}, contando los ${money(fee.discount)} de descuento.`
            : `La cuota pasa de ${money(fee.originalAmount)} a ${money(after.originalAmount)}.`,
        tone: plain
    });
    if (after.creditDelta < -TOLERANCE) lines.push({ text: `${money(-after.creditDelta)} salen de su saldo a favor y vuelven a la cuota.`, tone: blue });
    if (after.remaining > TOLERANCE) {
        lines.push({
            // Si queda debiendo, no hay nada suyo en el saldo: cuenta todo lo que pagó.
            text: fee.capital > TOLERANCE
                ? `${paidText(fee.cash, fee.discount)}: queda debiendo ${money(after.remaining)}.`
                : `Queda debiendo ${money(after.remaining)}.`,
            tone: amber
        });
    } else {
        lines.push({ text: "Queda saldada.", tone: green });
    }
    if (after.creditDelta > TOLERANCE) lines.push({ text: `${money(after.creditDelta)} pasan a su saldo a favor.`, tone: blue });
    return { ok: true, lines };
}

function deleteLines(fee: FeeToCorrect): Line[] {
    const { collected, remaining } = moneyOf(fee);
    const lines: Line[] = [{
        text: remaining > TOLERANCE ? `La cuota se borra: deja de deber ${money(remaining)}.` : "La cuota se borra.",
        tone: plain
    }];
    if (collected > TOLERANCE) lines.push({ text: `${money(collected)} pasan a su saldo a favor.`, tone: blue });
    return lines;
}

function Status({ fee }: { fee: FeeToCorrect }) {
    const { collected, remaining } = moneyOf(fee);
    const paid = collected > TOLERANCE;
    const owes = remaining > TOLERANCE;
    return (
        <span className={cn("shrink-0 text-right text-sm font-bold leading-snug", owes ? amber : green)}>
            {paid && <span className="block">Pagó {money(collected)}</span>}
            {owes && <span className="block">{paid ? "Faltan" : "Debe"} {money(remaining)}</span>}
            {!paid && !owes && <span className="block">Saldada</span>}
            {fee.discount > TOLERANCE && (
                <span className="block text-xs font-semibold text-indigo-700 dark:text-indigo-300">{money(fee.discount)} de descuento</span>
            )}
        </span>
    );
}

/**
 * Corregir lo que vale una cuota o borrarla, **tenga o no pagos** (FIN-40). Es la misma
 * ventana en Cobros, Deudores, Movimientos y la llave del examen: se escribe el monto
 * correcto o se elige borrar, dice cómo queda con la cuenta del servidor y pide el
 * motivo. Hermana de la de sacar a alguien de una salida.
 *
 * Los datos se piden al abrir: lo que muestra la pantalla de atrás puede ser viejo.
 */
export function FeeCorrectionDialog({ feeId, mode, onClose, onSaved }: {
    feeId: string;
    mode: CorrectionMode;
    onClose: () => void;
    /** Después de grabar, con la ventana todavía abierta: quien llama la cierra. Dice qué se hizo. */
    onSaved: (done: CorrectionMode) => void;
}) {
    const [fee, setFee] = useState<FeeToCorrect | null>(null);
    const [loadError, setLoadError] = useState("");

    useEffect(() => {
        let current = true;
        getFeeToCorrectAction(feeId).then(
            (res) => {
                if (!current) return;
                if (res.success) setFee(res.fee);
                else setLoadError(res.error);
            },
            () => { if (current) setLoadError("No se pudo abrir la cuota. Probá de nuevo en un momento."); }
        );
        return () => { current = false; };
    }, [feeId]);

    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="max-w-[520px] max-h-[calc(100dvh-2rem)] overflow-y-auto p-0 whitespace-normal text-left">
                {fee
                    ? <CorrectionForm fee={fee} initialMode={mode} onClose={onClose} onSaved={onSaved} />
                    : (
                        <div className="p-6">
                            {loadError
                                ? <>
                                    <p className="text-sm font-medium text-foreground">{loadError}</p>
                                    <div className="mt-5 flex justify-end"><Button variant="outline" className="h-11" onClick={onClose}>Cerrar</Button></div>
                                </>
                                : <div role="status" aria-label="Abriendo la cuota" className="h-72 animate-pulse rounded-xl bg-muted" />}
                        </div>
                    )}
            </DialogContent>
        </Dialog>
    );
}

function CorrectionForm({ fee, initialMode, onClose, onSaved }: {
    fee: FeeToCorrect;
    initialMode: CorrectionMode;
    onClose: () => void;
    onSaved: (done: CorrectionMode) => void;
}) {
    const ids = useId();
    const [isPending, startTransition] = useTransition();
    const [mode, setMode] = useState<CorrectionMode>(initialMode);
    const [amountText, setAmountText] = useState(formatCurrency(fee.originalAmount));
    const [reason, setReason] = useState("");
    const [error, setError] = useState("");

    const isDelete = mode === "delete";
    const amount = parseMoney(amountText);
    const { lines, ok } = isDelete ? { lines: deleteLines(fee), ok: true } : amountLines(fee, amount);
    const hasPaid = moneyOf(fee).collected > TOLERANCE;
    const canSubmit = ok && reason.trim() !== "" && !isPending;

    const submit = () => {
        if (!canSubmit) return;
        setError("");
        const seen = { originalAmount: fee.originalAmount, cash: fee.cash };
        startTransition(async () => {
            const res = isDelete
                ? await deleteFeeAction(fee.id, reason, seen)
                : await changeFeeAmountAction(fee.id, amount, reason, seen);
            if (!res.success) {
                setError(res.error);
                return;
            }
            // Dentro de la transición: la ventana se cierra cuando la pantalla de atrás
            // ya tiene la cuota corregida, y no antes.
            startTransition(() => {
                toast.success(isDelete ? "Cuota borrada" : "Cuota corregida");
                onSaved(mode);
            });
        });
    };

    const tab = (value: CorrectionMode, label: string) => {
        const on = mode === value;
        return (
            <button
                type="button"
                aria-pressed={on}
                onClick={() => { setMode(value); setError(""); }}
                className={cn(
                    "h-11 rounded-lg text-[13px] font-bold transition-colors",
                    !on && "text-muted-foreground hover:text-foreground",
                    on && (value === "delete"
                        ? "bg-red-100 text-red-800 dark:bg-red-700/30 dark:text-red-200"
                        : "bg-card text-foreground shadow-sm dark:bg-muted")
                )}
            >
                {label}
            </button>
        );
    };

    return (
        <section aria-labelledby={`${ids}-title`}>
            <div className="h-1 rounded-t-xl bg-gradient-to-r from-primary to-[#2e3192]" />

            <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-7 sm:pt-6">
                <div className="flex items-start gap-3.5">
                    <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Pencil size={20} /></span>
                    <div>
                        <h2 id={`${ids}-title`} className="text-xl font-extrabold tracking-tight">Corregir la cuota</h2>
                        <p className="mt-0.5 text-[13px] text-muted-foreground">{fee.label}</p>
                    </div>
                </div>
                <button type="button" onClick={onClose} aria-label="Cerrar" className="-mr-2.5 -mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"><X size={18} /></button>
            </div>

            {/* `onSubmit` y no `action`: se abre también desde adentro del formulario de cobro. */}
            <form
                onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); submit(); }}
                className="flex flex-col gap-4 px-5 pb-5 pt-5 sm:px-7 sm:pb-7"
            >
                <div className="flex items-center gap-3.5 rounded-xl border border-border bg-background px-4 py-3.5">
                    <span aria-hidden="true" className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-muted text-sm font-extrabold text-foreground/80">{fee.studentName.charAt(0).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-bold leading-snug">{fee.studentName}</p>
                        <p className="text-xs text-muted-foreground">{fee.courseName ?? "Sin curso"}</p>
                    </div>
                    <Status fee={fee} />
                </div>

                <div role="group" aria-label="Qué se corrige" className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted p-1 dark:bg-background">
                    {tab("amount", "Cambiar el monto")}
                    {tab("delete", "Borrar la cuota")}
                </div>

                {!isDelete && (
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor={`${ids}-amount`} className="text-[13px] font-semibold">Monto correcto ($)</label>
                        <input
                            id={`${ids}-amount`}
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            autoFocus
                            value={amountText}
                            onChange={(e) => setAmountText(e.target.value)}
                            onFocus={(e) => e.target.select()}
                            aria-describedby={`${ids}-help`}
                            className={inputClass}
                        />
                        <p id={`${ids}-help`} className="text-xs text-muted-foreground">Lo que tiene que valer la cuota. Hoy vale {money(fee.originalAmount)}.</p>
                    </div>
                )}

                <div aria-live="polite" className="flex flex-col gap-2 rounded-xl border border-border bg-muted/40 p-4">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Cómo queda</span>
                    {lines.map((l) => <p key={l.text} className={cn("text-sm font-semibold leading-snug", l.tone)}>{l.text}</p>)}
                    {hasPaid && ok && (
                        <p className="border-t border-border pt-2 text-xs leading-normal text-muted-foreground">El pago y su recibo quedan como están. No sale plata de la caja.</p>
                    )}
                </div>

                <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${ids}-reason`} className="text-[13px] font-semibold">Motivo</label>
                    <input
                        id={`${ids}-reason`}
                        type="text"
                        autoComplete="off"
                        maxLength={REASON_MAX}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={isDelete ? "Duplicada, no rinde el examen…" : "Se cargó con el precio del año anterior…"}
                        className={inputClass}
                    />
                </div>

                {error && <p role="alert" className={cn("text-sm font-medium", red)}>{error}</p>}

                <div className="flex justify-end gap-2.5 pt-1">
                    <Button type="button" variant="outline" className="h-11 px-4 font-bold" onClick={onClose}>Cancelar</Button>
                    <Button
                        type="submit"
                        disabled={!canSubmit}
                        className={cn("h-11 border-none px-5 font-bold text-white", isDelete ? "bg-red-700 hover:bg-red-800" : "bg-emerald-700 hover:bg-emerald-800")}
                    >
                        {isDelete ? (isPending ? "Borrando…" : "Borrar la cuota") : (isPending ? "Guardando…" : "Guardar")}
                    </Button>
                </div>
            </form>
        </section>
    );
}

const inputClass = "h-11 w-full rounded-lg border border-input bg-background px-3.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30";
