"use client";

import { useCallback, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, UserMinus, X } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { formatCurrency } from "@/lib/utils";
import { RegisterFeeForm } from "@/app/payments/components/RegisterFeeForm";
import type { ParticipantRow } from "../data";
import { RemoveParticipantForm } from "./RemoveParticipantDialog";

const money = (n: number) => `$${formatCurrency(n)}`;
const PAID_PREVIEW = 6;

function Tag() {
    return <span className="text-[11px] font-bold text-muted-foreground px-1.5 py-px rounded-md border border-border leading-tight">No asiste</span>;
}

function Avatar({ name, dim }: { name: string; dim?: boolean }) {
    return (
        <span aria-hidden="true" className={`w-9 h-9 rounded-full bg-muted text-foreground/80 flex items-center justify-center text-sm font-extrabold shrink-0 ${dim ? "opacity-60" : ""}`}>
            {name.charAt(0).toUpperCase()}
        </span>
    );
}

function Section({ title, count, icon, children }: { title: string; count: number; icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <section className="bg-card border border-border rounded-2xl overflow-hidden">
            <h2 className="flex items-center gap-2 px-5 py-4 text-[15px] font-extrabold">
                {icon}{title} <span className="text-muted-foreground font-semibold">· {count}</span>
            </h2>
            {children}
        </section>
    );
}

const rowClass = "flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3.5 border-t border-border";

/**
 * Las tarjetas y las tres listas de la salida. «Falta cobrar» y «Pagaron» son la
 * plata, con todos los que tienen cuota —el que no asiste va marcado—; «Sin
 * asistir» es la asistencia, con cómo quedó cada uno.
 */
export function OutingDetail({ outing, summary, owed, paid, absent, students }: {
    outing: { id: string; name: string; price: number; dateLabel: string; past: boolean };
    summary: { going: number; courseCount: number; goingPaid: number; goingPartial: number; collectedTotal: number; discountTotal: number; owedTotal: number };
    owed: ParticipantRow[];
    paid: ParticipantRow[];
    absent: ParticipantRow[];
    students: { id: string; name: string }[];
}) {
    const [collecting, setCollecting] = useState<ParticipantRow | null>(null);
    // Fijo entre renders: el cobro cuenta sus 2 s de aviso desde que lo recibe.
    const closeCollecting = useCallback(() => setCollecting(null), []);
    const [removing, setRemoving] = useState<ParticipantRow | null>(null);
    const [showAllPaid, setShowAllPaid] = useState(false);

    const pct = (n: number) => (summary.going === 0 ? 0 : (n / summary.going) * 100);
    const visiblePaid = showAllPaid ? paid : paid.slice(0, PAID_PREVIEW);

    const removeButton = (r: ParticipantRow) => r.absent
        ? <span aria-hidden="true" className="w-9" />
        : (
            <button type="button" onClick={() => setRemoving(r)} title="Sacar de la salida" aria-label={`Sacar a ${r.name} de la salida`} className="w-9 h-9 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-red-500/10 hover:text-red-500">
                <UserMinus size={16} />
            </button>
        );

    return (
        <div className="flex flex-col gap-6">
            <div className="grid gap-4 grid-cols-1 md:grid-cols-3">
                <div className="bg-card border border-border border-l-4 border-l-blue-500 rounded-2xl p-5 flex flex-col gap-2.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{outing.past ? "Fueron" : "Van"}</span>
                    <span className="text-3xl font-extrabold tracking-tight">
                        {summary.going} <span className="text-[15px] font-semibold text-muted-foreground">{summary.going === 1 ? "alumno" : "alumnos"}{summary.courseCount > 0 ? ` de ${summary.courseCount} ${summary.courseCount === 1 ? "curso" : "cursos"}` : ""}</span>
                    </span>
                    <div role="img" aria-label={`${summary.goingPaid} de ${summary.going} ya pagaron`} className="h-2 rounded-full bg-muted overflow-hidden flex">
                        <div className="bg-primary" style={{ width: `${pct(summary.goingPaid)}%` }} />
                        <div className="bg-amber-500" style={{ width: `${pct(summary.goingPartial)}%` }} />
                    </div>
                </div>
                <div className="bg-card border border-border border-l-4 border-l-primary rounded-2xl p-5 flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Cobrado</span>
                    <span className="text-3xl font-extrabold tracking-tight text-primary">{money(summary.collectedTotal)}</span>
                    {summary.discountTotal > 0 && (
                        <span className="text-xs text-muted-foreground"><span className="text-indigo-500 dark:text-indigo-300 font-bold">{formatCurrency(summary.discountTotal)}</span> en descuentos</span>
                    )}
                </div>
                <div className="bg-card border border-border border-l-4 border-l-amber-500 rounded-2xl p-5 flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Falta cobrar</span>
                    <span className={`text-3xl font-extrabold tracking-tight ${summary.owedTotal > 0 ? "text-amber-500" : "text-primary"}`}>{money(summary.owedTotal)}</span>
                    {owed.length > 0 && <span className="text-xs text-muted-foreground">de {owed.length} {owed.length === 1 ? "alumno" : "alumnos"}</span>}
                </div>
            </div>

            <Section title="Falta cobrar" count={owed.length} icon={<AlertCircle size={17} className="text-amber-500" />}>
                {owed.length === 0 && <p className="px-5 pb-5 text-sm text-muted-foreground">Nadie debe la salida.</p>}
                {owed.map((r) => (
                    <div key={r.studentId} className={rowClass}>
                        <Avatar name={r.name} />
                        <div className="flex-[1_1_220px] min-w-0 flex flex-col gap-0.5">
                            <span className="text-sm font-bold flex flex-wrap items-center gap-2">{r.name}{r.absent && <Tag />}</span>
                            <span className="text-xs text-muted-foreground">{r.course}</span>
                        </div>
                        <div className="min-w-[150px] flex flex-col items-end text-right gap-0.5">
                            {r.capital > 0.005 ? (
                                <>
                                    <span className="text-sm font-bold">Pagó {money(r.collected)}</span>
                                    <span className="text-xs font-semibold text-amber-500">Faltan {money(r.remaining)}</span>
                                </>
                            ) : (
                                <span className="text-sm font-bold text-amber-500">Debe {money(r.remaining)}</span>
                            )}
                        </div>
                        <button type="button" onClick={() => setCollecting(r)} className="h-9 min-w-[96px] px-3.5 rounded-lg border border-primary/45 bg-primary/10 text-primary dark:text-emerald-300 text-xs font-bold hover:bg-primary/20">
                            Cobrar
                        </button>
                        {removeButton(r)}
                    </div>
                ))}
            </Section>

            <Section title="Pagaron" count={paid.length} icon={<CheckCircle2 size={17} className="text-primary" />}>
                {paid.length === 0 && <p className="px-5 pb-5 text-sm text-muted-foreground">Todavía no pagó nadie.</p>}
                {visiblePaid.map((r) => (
                    <div key={r.studentId} className={rowClass}>
                        <Avatar name={r.name} />
                        <div className="flex-[1_1_220px] min-w-0 flex flex-col gap-0.5">
                            <span className="text-sm font-bold flex flex-wrap items-center gap-2">{r.name}{r.absent && <Tag />}</span>
                            <span className="text-xs text-muted-foreground">{r.course}</span>
                        </div>
                        <div className="min-w-[150px] flex flex-col items-end text-right gap-px">
                            <span className="text-sm font-bold text-primary dark:text-emerald-300">{money(r.collected)}</span>
                            {r.discount > 0.005 && <span title="Descuento" className="text-[11px] font-bold text-indigo-500 dark:text-indigo-300">{formatCurrency(r.discount)}</span>}
                        </div>
                        <span className="min-w-[96px] inline-flex items-center justify-center gap-1 text-xs font-semibold text-muted-foreground">
                            <CheckCircle2 size={14} className="text-primary" />Pagó
                        </span>
                        {removeButton(r)}
                    </div>
                ))}
                {paid.length > PAID_PREVIEW && (
                    <div className="px-5 py-3 border-t border-border">
                        <button type="button" onClick={() => setShowAllPaid((v) => !v)} className="h-9 px-3.5 rounded-lg border border-border text-xs font-bold inline-flex items-center gap-1.5 hover:bg-muted/50">
                            {showAllPaid ? "Ver menos" : `Ver los ${paid.length}`}
                            <ChevronDown size={14} className={showAllPaid ? "rotate-180" : ""} />
                        </button>
                    </div>
                )}
            </Section>

            {absent.length > 0 && (
                <Section title="Sin asistir" count={absent.length} icon={<UserMinus size={17} className="text-muted-foreground" />}>
                    {absent.map((r) => {
                        const charge = r.charge ?? 0;
                        let main: string;
                        let sub: string | null = null;
                        let subTone = "text-muted-foreground";
                        if (r.remaining > 0.005) {
                            main = `Se cobra ${money(charge)}`;
                            sub = `Debe ${money(r.remaining)}`;
                            subTone = "text-amber-500";
                        } else if (charge <= 0.005) {
                            main = "No se le cobró";
                            if (r.credit > 0.005) { sub = `${money(r.credit)} a favor`; subTone = "text-blue-500 dark:text-blue-300"; }
                            else if (r.feeGone) sub = "Se borró la cuota";
                        } else {
                            main = `Se cobró ${money(charge)}`;
                            if (r.credit > 0.005) { sub = `${money(r.credit)} a favor`; subTone = "text-blue-500 dark:text-blue-300"; }
                        }
                        return (
                            <div key={r.studentId} className={rowClass}>
                                <Avatar name={r.name} dim />
                                <div className="flex-[1_1_220px] min-w-0 flex flex-col gap-0.5">
                                    <span className="text-sm font-bold text-foreground/85">{r.name}</span>
                                    <span className="text-xs text-muted-foreground">{r.course}</span>
                                    {r.reason && <span className="text-xs text-muted-foreground">Motivo: {r.reason}</span>}
                                </div>
                                <div className="min-w-[150px] flex flex-col items-end text-right gap-0.5">
                                    <span className={`text-sm font-bold ${charge > 0.005 ? "" : "text-muted-foreground"}`}>{main}</span>
                                    {sub && <span className={`text-xs font-semibold ${subTone}`}>{sub}</span>}
                                </div>
                                <span className="min-w-[96px] inline-flex justify-center text-xs font-semibold text-muted-foreground">No asiste</span>
                                <span aria-hidden="true" className="w-9" />
                            </div>
                        );
                    })}
                </Section>
            )}

            <Dialog open={!!collecting} onOpenChange={(o) => { if (!o) setCollecting(null); }}>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                    <div className="flex items-start justify-between gap-4 mb-5">
                        <div>
                            <h2 className="text-lg font-extrabold tracking-tight">Cobrar la salida</h2>
                            <p className="text-sm text-muted-foreground">El cobro de siempre, con el alumno y la salida ya elegidos.</p>
                        </div>
                        <button type="button" onClick={() => setCollecting(null)} aria-label="Cerrar" className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"><X size={18} /></button>
                    </div>
                    {collecting && (
                        <RegisterFeeForm
                            key={collecting.studentId}
                            students={students.some((s) => s.id === collecting.studentId) ? students : [...students, { id: collecting.studentId, name: collecting.name }]}
                            initialStudent={{ id: collecting.studentId, name: collecting.name }}
                            initialFeeId={collecting.feeId ?? undefined}
                            // El cobro revalida: su respuesta trae la salida nueva y el
                            // diálogo se cierra con ella atrás. No hace falta pedirla otra vez.
                            onPaid={closeCollecting}
                        />
                    )}
                </DialogContent>
            </Dialog>

            <Dialog open={!!removing} onOpenChange={(o) => { if (!o) setRemoving(null); }}>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                    {removing && (
                        <RemoveParticipantForm
                            outing={outing}
                            row={removing}
                            onDone={() => setRemoving(null)}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
