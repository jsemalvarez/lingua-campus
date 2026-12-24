"use client";

import { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { formatDate, formatTime, instituteMonth } from "@/lib/dates";
import { Card } from "@/components/ui/Card";
import { Calendar, PencilLine, RotateCcw } from "lucide-react";
import Link from "next/link";
import { formatCurrency, getMonthName } from "@/lib/utils";
import { TOLERANCE } from "@/lib/feeAmount";
import { RestoreFeeDialog } from "./RestoreFeeDialog";

type CommonRow = {
    id: string;
    /** Cuándo se corrigió. */
    at: string;
    studentId: string;
    studentName: string;
    feeLabel: string;
    courseName: string | null;
    /** Lo que pasó al saldo a favor; en negativo, lo que salió de él. */
    credited: number;
    reason: string;
    operatorName: string;
};

/** Una fila del registro: una cuota que se borró o un monto que se cambió. */
export type CorrectionRow = CommonRow & (
    | { kind: "deletion"; amount: number; restored: { at: string; by: string } | null; canRestore: boolean }
    | { kind: "change"; from: number; to: number }
);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** «65 cuotas borradas · 3 montos cambiados», sin la parte que esté en cero. */
function summary(rows: CorrectionRow[]): string {
    const deletions = rows.filter((r) => r.kind === "deletion").length;
    const changes = rows.length - deletions;
    return [
        deletions > 0 && plural(deletions, "cuota borrada", "cuotas borradas"),
        changes > 0 && plural(changes, "monto cambiado", "montos cambiados")
    ].filter(Boolean).join(" · ");
}

function WhatChanged({ row }: { row: CorrectionRow }) {
    const details = [
        row.credited > TOLERANCE && `$${formatCurrency(row.credited)} al saldo a favor`,
        row.credited < -TOLERANCE && `$${formatCurrency(-row.credited)} salieron del saldo a favor`,
        row.kind === "deletion" && row.restored && `Repuesta el ${formatDate(row.restored.at, "moment", "numericFull")} por ${row.restored.by}`
    ].filter((d): d is string => !!d);
    return (
        <>
            {row.kind === "deletion"
                ? <span className={`block whitespace-nowrap font-extrabold ${row.restored ? "text-muted-foreground" : "text-rose-600 dark:text-rose-400"}`}>Borrada · ${formatCurrency(row.amount)}</span>
                : <span className="block whitespace-nowrap font-extrabold">${formatCurrency(row.from)} → ${formatCurrency(row.to)}</span>}
            {details.map((d) => <span key={d} className="mt-0.5 block text-xs text-muted-foreground">{d}</span>)}
        </>
    );
}

export function CorrectionsClient({ rows, year, month }: { rows: CorrectionRow[]; year: number | null; month: number | null }) {
    const router = useRouter();
    const pathname = usePathname();
    const [restoring, setRestoring] = useState<CorrectionRow | null>(null);

    const years: number[] = [];
    const thisYear = instituteMonth().year;
    for (let y = thisYear - 2; y <= thisYear + 1; y++) years.push(y);

    const applyFilter = (newYear: number | null, newMonth: number | null) => {
        const params = new URLSearchParams();
        if (newYear) params.set("year", newYear.toString());
        // El mes sin año no significa nada: el selector de mes queda deshabilitado
        // mientras el año esté en "Todos".
        if (newYear && newMonth) params.set("month", newMonth.toString());
        const query = params.toString();
        router.push(query ? `${pathname}?${query}` : pathname);
    };

    return (
        <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <p className="text-sm text-muted-foreground">
                    {rows.length === 0 ? "Sin correcciones en el período" : summary(rows)}
                </p>

                <div className="flex items-center gap-2 bg-white dark:bg-zinc-900 border border-border/60 rounded-xl px-3 py-2 shadow-sm font-semibold text-sm">
                    <Calendar size={14} className="text-muted-foreground" />
                    {/* En el celular no entra en el renglón, y los dos filtros se explican solos. */}
                    <span className="text-muted-foreground whitespace-nowrap max-sm:sr-only">Corregidas en</span>
                    <span className="text-border max-sm:hidden">|</span>
                    <select
                        aria-label="Año"
                        value={year ?? ""}
                        onChange={(e) => applyFilter(e.target.value ? parseInt(e.target.value, 10) : null, month)}
                        className="bg-transparent text-sm font-semibold font-sans focus:outline-none cursor-pointer text-foreground pr-1"
                    >
                        <option value="" className="bg-white dark:bg-zinc-900 text-foreground font-semibold font-sans">
                            Todos los años
                        </option>
                        {years.map((y) => (
                            <option key={y} value={y} className="bg-white dark:bg-zinc-900 text-foreground font-semibold font-sans">
                                {y}
                            </option>
                        ))}
                    </select>
                    <span className="text-border">|</span>
                    <select
                        aria-label="Mes"
                        value={month ?? ""}
                        disabled={!year}
                        onChange={(e) => applyFilter(year, e.target.value ? parseInt(e.target.value, 10) : null)}
                        className="bg-transparent text-sm font-semibold font-sans focus:outline-none cursor-pointer text-foreground pr-1 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <option value="" className="bg-white dark:bg-zinc-900 text-foreground font-semibold font-sans">
                            Todo el año
                        </option>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                            <option key={m} value={m} className="bg-white dark:bg-zinc-900 text-foreground font-semibold font-sans">
                                {getMonthName(m)}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            <Card className="border-border/40 overflow-hidden">
                {rows.length === 0 ? (
                    <div className="py-16 text-center">
                        <PencilLine className="mx-auto text-muted-foreground/40 mb-3" size={32} />
                        <p className="text-sm font-semibold text-muted-foreground">
                            {year ? "No se corrigió ninguna cuota en el período elegido." : "Todavía no se corrigió ninguna cuota."}
                        </p>
                    </div>
                ) : (
                    // «relative»: el título oculto de la última columna se mide desde acá. Sin
                    // esto se sale del marco y ensancha toda la página en el celular.
                    <div className="relative overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-border/60 text-left">
                                    <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground whitespace-nowrap">Fecha</th>
                                    <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Alumno</th>
                                    <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Cuota</th>
                                    <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground whitespace-nowrap">Qué cambió</th>
                                    <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground whitespace-nowrap">Quién</th>
                                    <th className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Motivo</th>
                                    <th className="px-2 py-3"><span className="sr-only">Acciones</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.id} className="border-b border-border/30 last:border-0 hover:bg-muted/20 transition-colors align-top">
                                        <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                                            {formatDate(r.at, "moment", "numericFull")} {formatTime(r.at)}
                                        </td>
                                        <td className="px-4 py-3 font-semibold">
                                            <Link href={`/students/${r.studentId}`} className="hover:text-primary transition-colors">
                                                {r.studentName}
                                            </Link>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="font-medium">{r.feeLabel}</span>
                                            {r.courseName && (
                                                <span className="block text-xs text-muted-foreground">{r.courseName}</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3"><WhatChanged row={r} /></td>
                                        <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{r.operatorName}</td>
                                        {/* El motivo es texto libre: envuelve y tiene ancho máximo. Sin eso
                                            empuja las columnas de la derecha fuera del scroll y parece que
                                            desaparecieron los datos — es lo que pasó en BUG-10. */}
                                        <td className="px-4 py-3 text-muted-foreground max-w-[18rem] break-words">{r.reason}</td>
                                        <td className="px-2 py-1 text-right">
                                            {r.kind === "deletion" && r.canRestore && (
                                                <button
                                                    type="button"
                                                    onClick={() => setRestoring(r)}
                                                    title="Reponer la cuota"
                                                    aria-label={`Reponer la cuota: ${r.studentName}, ${r.feeLabel}`}
                                                    className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                                >
                                                    <RotateCcw size={14} /> Reponer
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            {restoring && (
                <RestoreFeeDialog
                    deletionId={restoring.id}
                    studentName={restoring.studentName}
                    feeLabel={restoring.feeLabel}
                    courseName={restoring.courseName}
                    onClose={() => setRestoring(null)}
                />
            )}
        </>
    );
}
