"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, Search, X } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { cn, formatCurrency } from "@/lib/utils";
import { RegisterFeeForm } from "@/app/payments/components/RegisterFeeForm";
import type { ExamCourse, ExamPaymentsData, ExamRow, ExamState, ReviewRow } from "../data";

type Tab = "courses" | ExamState | "review";

const PAID_PREVIEW = 10;
const money = (n: number) => `$${formatCurrency(n)}`;
const courseCount = (n: number) => `${n} ${n === 1 ? "curso" : "cursos"}`;
const studentCount = (n: number) => `${n} ${n === 1 ? "alumno" : "alumnos"}`;
const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const cardClass = "bg-card border border-border rounded-2xl";
const rowClass = "flex items-center gap-x-4 px-5 py-3.5 border-t border-border";
// En el celular el importe va debajo del nombre; en la compu, a la derecha.
const rowBody = "flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-x-4 gap-y-1";
const collectClass = "h-11 sm:h-9 min-w-[96px] px-3.5 shrink-0 rounded-lg border border-primary/45 bg-primary/10 text-primary dark:text-emerald-300 text-xs font-bold hover:bg-primary/20";
const linkClass = "h-11 sm:h-9 min-w-[96px] px-3.5 shrink-0 rounded-lg border border-border text-xs font-bold hover:bg-muted inline-flex items-center justify-center";
const owedText = "text-amber-600 dark:text-amber-400";

const STATE_LABEL: Record<ExamState, string> = { paid: "pagó", part: "pagó una parte", none: "no pagó" };

/** El estado de un alumno: lleno pagó, a medias pagó una parte, vacío no pagó. */
function Dot({ state, title, small }: { state: ExamState; title?: string; small?: boolean }) {
    return (
        <span
            title={title}
            aria-hidden="true"
            className={cn(
                "inline-block rounded-full shrink-0",
                small ? "w-2.5 h-2.5" : "w-3.5 h-3.5",
                state === "paid" && "bg-primary",
                state === "part" && "border-2 border-amber-500 text-amber-500 dark:border-amber-400 dark:text-amber-400 bg-[linear-gradient(90deg,currentColor_50%,transparent_50%)]",
                state === "none" && "border-2 border-rose-500 dark:border-rose-400"
            )}
        />
    );
}

function Dots({ students, small }: { students: ExamRow[]; small?: boolean }) {
    const count = (state: ExamState) => students.filter((s) => s.state === state).length;
    const [paid, part, none] = [count("paid"), count("part"), count("none")];
    const label = [
        `${paid} ${paid === 1 ? "pagó" : "pagaron"}`,
        part > 0 && `${part} ${part === 1 ? "pagó" : "pagaron"} una parte`,
        none > 0 && `${none} sin pagar`
    ].filter(Boolean).join(", ");
    return (
        <span role="img" aria-label={label} className="flex flex-wrap gap-[5px]">
            {students.map((s) => <Dot key={s.feeId} state={s.state} small={small} title={`${s.name} · ${STATE_LABEL[s.state]}`} />)}
        </span>
    );
}

function Avatar({ name }: { name: string }) {
    return (
        <span aria-hidden="true" className="hidden sm:flex w-9 h-9 rounded-full bg-muted text-foreground/80 items-center justify-center text-sm font-extrabold shrink-0">
            {name.charAt(0).toUpperCase()}
        </span>
    );
}

/** Lo que debe, o lo que pagó y lo que le falta. */
function Amount({ row }: { row: ExamRow }) {
    const discount = row.discount > 0.005 && (
        <span title="Descuento" className="text-[11px] font-bold text-indigo-500 dark:text-indigo-300">{formatCurrency(row.discount)}</span>
    );
    return (
        <div className="flex flex-col sm:items-end sm:text-right gap-0.5">
            {row.state === "none" && <span className="text-sm font-bold text-rose-600 dark:text-rose-400">Debe {money(row.remaining)}</span>}
            {row.state === "part" && (
                <>
                    <span className="text-sm font-bold">Pagó {money(row.collected)}</span>
                    {discount}
                    <span className={cn("text-xs font-semibold", owedText)}>Faltan {money(row.remaining)}</span>
                </>
            )}
            {row.state === "paid" && (
                <>
                    <span className="text-sm font-bold text-primary dark:text-emerald-300">{money(row.collected)}</span>
                    {discount}
                    {row.paidWhen && <span className="text-xs font-semibold text-muted-foreground">{row.paidWhen}</span>}
                </>
            )}
        </div>
    );
}

function OwingCourse({ course, open, onToggle, onCollect }: {
    course: ExamCourse;
    open: boolean;
    onToggle: () => void;
    onCollect: (row: ExamRow) => void;
}) {
    const payers = course.students.filter((s) => s.state === "paid");
    const debtors = course.students.filter((s) => s.state !== "paid");
    return (
        <div>
            <button type="button" onClick={onToggle} aria-expanded={open} className="w-full min-h-[54px] flex flex-wrap items-center gap-x-5 gap-y-2.5 px-5 py-3 border-t border-border text-left hover:bg-muted/50">
                <span className="flex-[1_1_100%] sm:flex-[1_1_250px] min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm font-bold">
                    {course.name}
                    {course.examDay && <span className="text-xs font-semibold text-muted-foreground">{course.examDay}</span>}
                    {!course.hasDate && (
                        <span title="Sin fecha, el examen no pasa a deuda" className={cn("text-[11px] leading-tight px-1.5 py-0.5 rounded-md border border-amber-500/45", owedText)}>
                            Sin fecha de examen
                        </span>
                    )}
                </span>
                <span className="basis-full sm:basis-56 shrink-0"><Dots students={course.students} /></span>
                <span className="w-[72px] shrink-0 text-[13px] text-muted-foreground">{payers.length} de {course.students.length}</span>
                {course.owed !== null && <span className={cn("w-24 shrink-0 ml-auto text-right text-sm font-bold", owedText)}>{money(course.owed)}</span>}
                <ChevronDown size={16} aria-hidden="true" className={cn("shrink-0 text-muted-foreground transition-transform", course.owed === null && "ml-auto", open && "rotate-180")} />
            </button>
            {open && (
                <div className="bg-muted/30 border-t border-border pb-4">
                    {debtors.map((s) => (
                        <div key={s.feeId} className="flex items-center gap-x-4 px-5 py-3.5 border-b border-border/60">
                            <Dot state={s.state} />
                            <div className={rowBody}>
                                <span className="text-sm font-semibold">{s.name}</span>
                                <Amount row={s} />
                            </div>
                            <button type="button" onClick={() => onCollect(s)} className={collectClass}>Cobrar</button>
                        </div>
                    ))}
                    {payers.length > 0 && (
                        <ul aria-label="Pagaron" className="px-5 pt-4 grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-4 gap-y-2.5">
                            {payers.map((s) => (
                                <li key={s.feeId} className="flex items-center gap-2 text-[13px] text-foreground/80"><Dot state="paid" small />{s.name}</li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}

function ReviewSection({ title, text, rows }: { title: string; text: string; rows: ReviewRow[] }) {
    if (rows.length === 0) return null;
    return (
        <section className={cn(cardClass, "overflow-hidden")}>
            <div className="px-5 py-4 flex flex-col gap-1">
                <h2 className="text-[15px] font-extrabold">{title} <span className="text-muted-foreground font-semibold">· {rows.length}</span></h2>
                <p className="text-[13px] text-muted-foreground">{text}</p>
            </div>
            {rows.map((r) => (
                <div key={r.key} className={rowClass}>
                    <Avatar name={r.name} />
                    <div className={rowBody}>
                        <div className="min-w-0 flex flex-col gap-0.5">
                            <span className="text-sm font-bold">{r.name}</span>
                            <span className="text-xs text-muted-foreground">{r.course}</span>
                        </div>
                        <div className="flex flex-col sm:items-end sm:text-right gap-0.5">
                            <span className="text-sm font-bold text-foreground/80">{money(r.amount)}</span>
                            {r.note && <span className={cn("text-xs font-semibold", owedText)}>{r.note}</span>}
                        </div>
                    </div>
                    <Link href={`/students/${r.studentId}`} className={linkClass}>Ver ficha</Link>
                </div>
            ))}
        </section>
    );
}

const LIST_TITLE: Record<ExamState, string> = { none: "No pagaron", part: "Pagaron una parte", paid: "Pagaron" };
const EMPTY_TEXT: Record<Tab, string> = {
    courses: "Cuando cargues el examen final en un curso, los pagos aparecen acá.",
    none: "Nadie debe el examen entero.",
    part: "Nadie tiene el examen pago a medias.",
    paid: "Todavía no pagó nadie.",
    review: "No hay nada para revisar."
};

/**
 * Las tarjetas, las solapas y el cobro. `exam.totals` viene en `null` para la
 * secretaría, y ahí no va ninguna suma: ni las dos tarjetas, ni lo que falta de cada
 * curso, ni el total de cada solapa.
 */
export function ExamPayments({ exam, students }: { exam: ExamPaymentsData; students: { id: string; name: string }[] }) {
    const firstOwing = exam.courses.find((c) => c.students.some((s) => s.state !== "paid"));
    const [tab, setTab] = useState<Tab>("courses");
    const [open, setOpen] = useState<string | null>(firstOwing?.id ?? null);
    const [query, setQuery] = useState("");
    const [showAll, setShowAll] = useState(false);
    const [collecting, setCollecting] = useState<ExamRow | null>(null);
    // Fijo entre renders: el cobro cuenta sus 2 s de aviso desde que lo recibe.
    const closeCollecting = useCallback(() => setCollecting(null), []);

    const everyone = exam.courses.flatMap((c) => c.students);
    const of = (state: ExamState) => everyone.filter((s) => s.state === state);
    const counts = { none: of("none").length, part: of("part").length, paid: of("paid").length };
    const pct = (n: number) => (everyone.length === 0 ? 0 : (n / everyone.length) * 100);
    const { totals } = exam;

    const needle = normalize(query.trim());
    const hit = (r: { name: string; course: string }) => !needle || normalize(`${r.name} ${r.course}`).includes(needle);

    const courses = exam.courses.filter((c) => c.students.some(hit));
    const owing = courses.filter((c) => c.students.some((s) => s.state !== "paid"));
    const done = courses.filter((c) => c.students.every((s) => s.state === "paid"));
    const pending = exam.pending.filter((c) => !needle || normalize(c.name).includes(needle));
    const left = exam.left.filter(hit);
    const notTaking = exam.notTaking.filter(hit);

    const list = tab === "none" || tab === "part" || tab === "paid"
        ? of(tab).filter(hit).sort((a, b) => a.name.localeCompare(b.name, "es"))
        : [];
    const visible = tab === "paid" && !showAll ? list.slice(0, PAID_PREVIEW) : list;
    const listTotal = tab === "paid"
        ? money(list.reduce((t, s) => t + s.collected, 0))
        : `Faltan ${money(list.reduce((t, s) => t + s.remaining, 0))}`;

    const empty = tab === "courses" ? courses.length + pending.length === 0
        : tab === "review" ? left.length + notTaking.length === 0
        : list.length === 0;

    const tabs: { id: Tab; label: React.ReactNode; count?: number; dot?: ExamState }[] = [
        { id: "courses", label: "Por curso" },
        { id: "none", label: "No pagaron", count: counts.none, dot: "none" },
        { id: "part", label: <><span className="sm:hidden">Una parte</span><span className="hidden sm:inline">Pagaron una parte</span></>, count: counts.part, dot: "part" },
        { id: "paid", label: "Pagaron", count: counts.paid, dot: "paid" },
        { id: "review", label: "A revisar", count: exam.left.length + exam.notTaking.length }
    ];

    return (
        <div className="flex flex-col gap-6">
            <div className={cn("grid gap-3 sm:gap-4", totals && "grid-cols-2 md:grid-cols-3")}>
                <div className={cn(cardClass, "border-l-4 border-l-blue-500 p-4 sm:p-5 flex flex-col gap-2.5", totals && "col-span-2 md:col-span-1")}>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{exam.dates?.past ? "Rindieron" : "Rinden"}</span>
                    <span className="text-3xl font-extrabold tracking-tight">
                        {everyone.length} <span className="text-[15px] font-semibold tracking-normal text-muted-foreground">{everyone.length === 1 ? "alumno" : "alumnos"}{exam.courses.length > 0 && ` de ${courseCount(exam.courses.length)}`}</span>
                    </span>
                    <div role="img" aria-label={`${counts.paid} pagaron, ${counts.part} pagaron una parte y ${counts.none} no pagaron`} className="h-2 rounded-full bg-muted overflow-hidden flex gap-0.5">
                        {counts.paid > 0 && <div className="bg-primary" style={{ width: `${pct(counts.paid)}%` }} />}
                        {counts.part > 0 && <div className="bg-amber-500 dark:bg-amber-400" style={{ width: `${pct(counts.part)}%` }} />}
                        {counts.none > 0 && <div className="bg-rose-500 dark:bg-rose-400 flex-1" />}
                    </div>
                </div>
                {totals && (
                    <>
                        <div className={cn(cardClass, "border-l-4 border-l-primary p-4 sm:p-5 flex flex-col gap-1.5")}>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Cobrado</span>
                            <span className="text-xl sm:text-3xl font-extrabold tracking-tight text-primary">{money(totals.collected)}</span>
                            <span className="text-xs text-muted-foreground">
                                de {money(totals.collected + totals.discount + totals.owed)}
                                {totals.discount > 0.005 && <> · <span className="text-indigo-500 dark:text-indigo-300 font-bold">{formatCurrency(totals.discount)}</span> en descuentos</>}
                            </span>
                        </div>
                        <div className={cn(cardClass, "border-l-4 border-l-amber-500 p-4 sm:p-5 flex flex-col gap-1.5")}>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Falta cobrar</span>
                            <span className={cn("text-xl sm:text-3xl font-extrabold tracking-tight", totals.owed > 0 ? owedText : "text-primary")}>{money(totals.owed)}</span>
                            {counts.none + counts.part > 0 && <span className="text-xs text-muted-foreground">de {studentCount(counts.none + counts.part)}</span>}
                        </div>
                    </>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="group" aria-label="Qué mostrar" className="w-full lg:w-auto flex flex-wrap gap-1 p-1 border border-border rounded-xl bg-card">
                    {tabs.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            aria-pressed={tab === t.id}
                            onClick={() => { setTab(t.id); setShowAll(false); }}
                            className={cn(
                                "h-11 sm:h-10 px-3.5 rounded-lg border inline-flex items-center justify-center gap-2 text-[13px] font-bold sm:flex-none",
                                t.id === "courses" ? "flex-[1_1_100%]" : "flex-[1_1_45%]",
                                tab === t.id ? "bg-background border-border text-foreground shadow-sm" : "border-transparent text-muted-foreground hover:text-foreground"
                            )}
                        >
                            {t.dot && <Dot state={t.dot} />}
                            {t.label}
                            {!!t.count && <span className="font-semibold text-muted-foreground">{t.count}</span>}
                        </button>
                    ))}
                </div>
                <div className="relative w-full lg:w-72">
                    <Search size={16} aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                        type="search"
                        aria-label="Buscar alumno o curso"
                        placeholder="Buscar alumno o curso"
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setShowAll(false); }}
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-border bg-card text-sm outline-none focus:ring-2 focus:ring-primary/30"
                    />
                </div>
            </div>

            {empty && (
                <p className={cn(cardClass, "px-5 py-7 text-sm text-muted-foreground")}>
                    {needle ? `Nadie coincide con «${query.trim()}» en esta solapa.` : EMPTY_TEXT[tab]}
                </p>
            )}

            {tab === "courses" && pending.length > 0 && (
                <section className={cn(cardClass, "border-l-4 border-l-purple-500 overflow-hidden")}>
                    <div className="px-5 py-4 flex flex-col gap-1">
                        <h2 className="text-[15px] font-extrabold">Sin cargar <span className="text-muted-foreground font-semibold">· {courseCount(pending.length)}</span></h2>
                        <p className="text-[13px] text-muted-foreground">Tienen precio de examen y todavía nadie anotado para rendir.</p>
                    </div>
                    {pending.map((c) => (
                        <div key={c.id} className={rowClass}>
                            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                                <span className="text-sm font-bold">{c.name}</span>
                                <span className="text-xs text-muted-foreground">{studentCount(c.students)} · {money(c.price)} cada uno</span>
                            </div>
                            <Link href={`/courses/${c.id}`} className={linkClass}>Ir al curso</Link>
                        </div>
                    ))}
                </section>
            )}

            {tab === "courses" && owing.length > 0 && (
                <section className={cn(cardClass, "overflow-hidden")}>
                    <h2 className="px-5 py-4 text-[15px] font-extrabold">Falta cobrar <span className="text-muted-foreground font-semibold">· {courseCount(owing.length)}</span></h2>
                    {owing.map((c) => (
                        <OwingCourse key={c.id} course={c} open={open === c.id} onToggle={() => setOpen(open === c.id ? null : c.id)} onCollect={setCollecting} />
                    ))}
                </section>
            )}

            {tab === "courses" && done.length > 0 && (
                <section className={cn(cardClass, "px-5 pt-4 pb-5 flex flex-col gap-3.5")}>
                    <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
                        <CheckCircle2 size={17} className="text-primary" />
                        <span>Completos <span className="text-muted-foreground font-semibold">· {courseCount(done.length)}</span></span>
                    </h2>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(235px,1fr))] gap-3">
                        {done.map((c) => (
                            <div key={c.id} className="px-3.5 py-3 rounded-xl border border-primary/30 bg-primary/5 flex flex-col gap-2">
                                <span className="text-[13px] font-bold leading-snug">{c.name}</span>
                                <Dots students={c.students} small />
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {list.length > 0 && (tab === "none" || tab === "part" || tab === "paid") && (
                <section className={cn(cardClass, "overflow-hidden")}>
                    <h2 className="px-5 py-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[15px] font-extrabold">
                        <span>{LIST_TITLE[tab]} <span className="text-muted-foreground font-semibold">· {list.length}</span></span>
                        {totals && <span className={tab === "paid" ? "text-primary dark:text-emerald-300" : owedText}>{listTotal}</span>}
                    </h2>
                    {visible.map((s) => (
                        <div key={s.feeId} className={rowClass}>
                            <Avatar name={s.name} />
                            <div className={rowBody}>
                                <div className="min-w-0 flex flex-col gap-0.5">
                                    <span className="text-sm font-bold">{s.name}</span>
                                    <span className="text-xs text-muted-foreground">{s.course}</span>
                                </div>
                                <Amount row={s} />
                            </div>
                            {s.state !== "paid" && <button type="button" onClick={() => setCollecting(s)} className={collectClass}>Cobrar</button>}
                        </div>
                    ))}
                    {visible.length < list.length && (
                        <div className="px-5 py-3.5 border-t border-border">
                            <button type="button" onClick={() => setShowAll(true)} className={linkClass}>Ver los {list.length}</button>
                        </div>
                    )}
                </section>
            )}

            {tab === "review" && (
                <>
                    <ReviewSection title="Dejaron el curso" text="Les quedó el examen sin pagar. No suman en «Falta cobrar»." rows={left} />
                    <ReviewSection title="No rinden" text="Cursan y no tienen el examen cargado." rows={notTaking} />
                </>
            )}

            <Dialog open={!!collecting} onOpenChange={(o) => { if (!o) setCollecting(null); }}>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                    <div className="flex items-start justify-between gap-4 mb-5">
                        <div>
                            <h2 className="text-lg font-extrabold tracking-tight">Cobrar el examen</h2>
                            <p className="text-sm text-muted-foreground">El cobro de siempre, con el alumno y el examen ya elegidos.</p>
                        </div>
                        <button type="button" onClick={() => setCollecting(null)} aria-label="Cerrar" className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"><X size={18} /></button>
                    </div>
                    {collecting && (
                        <RegisterFeeForm
                            key={collecting.feeId}
                            students={students.some((s) => s.id === collecting.studentId) ? students : [...students, { id: collecting.studentId, name: collecting.name }]}
                            initialStudent={{ id: collecting.studentId, name: collecting.name }}
                            initialFeeId={collecting.feeId}
                            // El cobro revalida: su respuesta trae los pagos nuevos y el
                            // diálogo se cierra con ellos atrás.
                            onPaid={closeCollecting}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
