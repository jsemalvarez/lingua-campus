"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bus, Pencil, Plus, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { dayFromKey, formatDate } from "@/lib/dates";
import { formatCurrency } from "@/lib/utils";
import { priceChangeSummary, type ParticipantMoney } from "@/lib/outings";
import { createOutingAction, updateOutingAction } from "../actions";

const inputClass = "w-full h-11 px-3.5 rounded-lg border border-input bg-background/50 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

type Initial = { name: string; dateKey: string; price: number; description: string | null };

/** Lo que hace falta para anunciar cómo quedan las cuotas al editar. */
export type EditContext = {
    outingId: string;
    goingCount: number;
    absentCount: number;
    going: ParticipantMoney[];
    absentOwed: number;
    owedTotal: number;
};

function OutingForm({ initial, edit, onDone }: { initial?: Initial; edit?: EditContext; onDone: (id?: string) => void }) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState("");
    const [name, setName] = useState(initial?.name ?? "");
    const [dateKey, setDateKey] = useState(initial?.dateKey ?? "");
    const [priceText, setPriceText] = useState(initial ? String(initial.price) : "");
    const [description, setDescription] = useState(initial?.description ?? "");

    const price = Number(priceText.replace(/[^\d.]/g, "")) || 0;
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dateKey);

    // Cómo quedan las cuotas, con la misma cuenta que el servidor al grabar.
    const lines: { text: string; tone: string }[] = [];
    let footer = "";
    if (edit && initial) {
        const priceChanged = price > 0 && Math.abs(price - initial.price) > 0.005;
        const dateChanged = validDate && dateKey !== initial.dateKey;
        if (priceChanged && edit.goingCount > 0) {
            const summary = priceChangeSummary(edit.going, edit.absentOwed, price);
            lines.push({ text: `${edit.goingCount === 1 ? "Al que va se le" : `A los ${edit.goingCount} que van se les`} pasa la cuota a $${formatCurrency(price)}.`, tone: "text-foreground" });
            for (const l of summary.lines) {
                lines.push({
                    text: l.text,
                    tone: l.kind === "credit" ? "text-blue-500 dark:text-blue-300"
                        : l.kind === "settled" ? "text-emerald-600 dark:text-emerald-300"
                        : "text-amber-600 dark:text-amber-400"
                });
            }
            lines.push({ text: `Falta cobrar: de $${formatCurrency(edit.owedTotal)} a $${formatCurrency(summary.owedAfter)}.`, tone: "text-foreground" });
            const parts = [];
            if (edit.absentCount > 0) parts.push(edit.absentCount === 1 ? "El que no asiste no cambia." : `Los ${edit.absentCount} sin asistir no cambian.`);
            if (summary.creditAdded > 0) parts.push("No sale plata de la caja.");
            footer = parts.join(" ");
        }
        if (dateChanged) {
            lines.push({ text: `Las cuotas pasan a vencer el ${formatDate(dayFromKey(dateKey), "day", "numericFull")}.`, tone: "text-foreground" });
        }
    }

    const submit = () => {
        setError("");
        startTransition(async () => {
            const input = { name, dateKey, price, description };
            const res = edit ? await updateOutingAction(edit.outingId, input) : await createOutingAction(input);
            if (!res.success) {
                setError(res.error ?? "No se pudo guardar.");
                return;
            }
            // Dentro de la transición, el diálogo se queda en «Guardando…» hasta que
            // está lo nuevo: la editada viene en la respuesta de la acción, que
            // revalida; la nueva, al terminar de abrir su pantalla. Un `refresh` acá
            // pedía la página otra vez y dejaba ver la vieja mientras tanto.
            const id = "id" in res ? (res.id as string) : undefined;
            startTransition(() => onDone(id));
        });
    };

    return (
        <form action={submit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
                <label htmlFor="o-nombre" className="text-sm font-semibold">Nombre</label>
                <input id="o-nombre" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Salida al Faro" maxLength={120} required />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="o-fecha" className="text-sm font-semibold">Fecha</label>
                    <input id="o-fecha" type="date" className={inputClass} value={dateKey} onChange={(e) => setDateKey(e.target.value)} required />
                </div>
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="o-precio" className="text-sm font-semibold">Precio por alumno ($)</label>
                    <input id="o-precio" type="number" min="1" step="any" className={inputClass} value={priceText} onChange={(e) => setPriceText(e.target.value)} placeholder="18000" required />
                    {initial && <p className="text-xs text-muted-foreground">Antes, ${formatCurrency(initial.price)}.</p>}
                </div>
            </div>
            <div className="flex flex-col gap-1.5">
                <label htmlFor="o-desc" className="text-sm font-semibold">Descripción <span className="text-muted-foreground font-medium">(opcional)</span></label>
                <textarea id="o-desc" rows={3} className={`${inputClass} h-auto py-2.5 resize-none`} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Horario, punto de encuentro, qué llevar…" maxLength={1000} />
            </div>

            {!edit && (
                <div className="flex gap-3 p-3.5 rounded-xl bg-primary/5 border border-primary/25">
                    <Wallet size={18} className="text-primary shrink-0 mt-0.5" />
                    <p className="text-sm leading-relaxed text-muted-foreground">
                        A cada alumno que sumes se le emite una cuota de <strong className="text-foreground">${formatCurrency(price || 0)}</strong> que vence el día de la salida. Se cobra como cualquier cuota, con su descuento si hace falta.
                    </p>
                </div>
            )}

            {lines.length > 0 && (
                <div className="p-4 rounded-xl bg-muted/30 border border-border flex flex-col gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Cómo quedan las cuotas</span>
                    {lines.map((l, i) => <p key={i} className={`text-sm font-semibold leading-snug ${l.tone}`}>{l.text}</p>)}
                    {footer && <p className="text-xs text-muted-foreground pt-2 border-t border-border">{footer}</p>}
                </div>
            )}

            {error && <p className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}

            <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" onClick={() => onDone()}>Cancelar</Button>
                <Button type="submit" disabled={isPending} className="premium-gradient border-none font-bold">
                    {isPending ? "Guardando…" : edit ? "Guardar cambios" : "Crear salida"}
                </Button>
            </div>
        </form>
    );
}

function DialogHead({ icon, title, subtitle, onClose }: { icon: React.ReactNode; title: string; subtitle: string; onClose: () => void }) {
    return (
        <div className="flex items-start justify-between gap-4 mb-5">
            <div className="flex gap-3 items-start">
                <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">{icon}</span>
                <div>
                    <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
                    <p className="text-sm text-muted-foreground">{subtitle}</p>
                </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"><X size={18} /></button>
        </div>
    );
}

export function NewOutingButton() {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <Button onClick={() => setOpen(true)} className="h-11 px-6 shadow-lg shadow-primary/20 premium-gradient border-none font-bold">
                <Plus className="mr-2 h-5 w-5" />Salida
            </Button>
            <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
                <DialogHead icon={<Bus size={20} />} title="Nueva salida" subtitle="Después sumás a los que van, de cualquier curso." onClose={() => setOpen(false)} />
                <OutingForm onDone={(id) => { setOpen(false); if (id) router.push(`/courses/outings/${id}`); }} />
            </DialogContent>
        </Dialog>
    );
}

export function EditOutingButton({ initial, edit }: { initial: Initial; edit: EditContext }) {
    const [open, setOpen] = useState(false);
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <Button variant="outline" onClick={() => setOpen(true)} className="h-11 px-4 font-bold">
                <Pencil className="mr-2 h-4 w-4" />Editar
            </Button>
            <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
                <DialogHead
                    icon={<Pencil size={18} />}
                    title="Editar salida"
                    subtitle={`${edit.goingCount === 1 ? "Va 1 alumno" : `Van ${edit.goingCount} alumnos`}${edit.absentCount > 0 ? ` · ${edit.absentCount} sin asistir` : ""}`}
                    onClose={() => setOpen(false)}
                />
                {/* Se monta de nuevo cada vez que se abre: arranca con lo guardado. */}
                {open && <OutingForm initial={initial} edit={edit} onDone={() => setOpen(false)} />}
            </DialogContent>
        </Dialog>
    );
}
