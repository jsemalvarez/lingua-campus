"use client";

import { useMemo, useState, useTransition } from "react";
import { CalendarClock, CheckCircle2, Eye, MapPin, Receipt, Search, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { capitalize, schedulesInWords } from "@/lib/courseDraft";
import { issuedFeesSentence, linkedFeesSentence, whoSeesIt } from "@/lib/courseDraftTexts";
import { formatCurrency } from "@/lib/utils";
import { addStudentsToCourseAction, discardDraftAction, publishCourseAction, updateDraftAction, type PublishPreview } from "../../draftActions";
import { ColorSwatches } from "../../components/ColorSwatches";
import { inputClass, labelClass } from "../../components/formStyles";

const DIALOG = "rounded-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto";

function Failure({ text }: { text: string }) {
    return text ? <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{text}</p> : null;
}

function Heading({ title, onClose }: { title: string; onClose: () => void }) {
    return (
        <div className="flex items-start justify-between gap-4">
            <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="h-11 w-11 -m-2 shrink-0 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"><X size={18} /></button>
        </div>
    );
}

// ─── Publicar ────────────────────────────────────────────────────────────────

/** Lo último antes de que exista para todos: qué curso es, quién lo va a ver y qué pasa con las matrículas. */
export function PublishDialog({ onClose, courseId, name, preview, schedules, teacher, monthlyPrice, hasClassroom }: {
    onClose: () => void;
    courseId: string;
    name: string;
    preview: PublishPreview;
    schedules: { dayOfWeek: number; startTime: string; endTime: string }[];
    teacher: string;
    monthlyPrice: number;
    hasClassroom: boolean;
}) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState("");

    const publish = () => {
        setError("");
        startTransition(async () => {
            // Si salió bien, la acción misma lleva a la página del curso.
            const res = await publishCourseAction(courseId);
            if (res && !res.success) setError(res.error);
        });
    };

    const { students, hasFamilies, linked, issued, started, year } = preview;

    return (
        <Dialog open onOpenChange={(open) => { if (!open && !isPending) onClose(); }}>
            <DialogContent className={DIALOG}>
                <div role="alertdialog" aria-labelledby="p-titulo" className="flex flex-col gap-5">
                    <div className="space-y-2">
                        <h2 id="p-titulo" className="text-xl font-extrabold tracking-tight">¿Publicás {name}?</h2>
                        <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm font-semibold text-primary">
                            <span>{capitalize(schedulesInWords(schedules))}</span>
                            <span>{teacher}</span>
                            <span>Empieza el {preview.startLabel}</span>
                            <span>${formatCurrency(monthlyPrice)} por mes</span>
                        </p>
                    </div>

                    <div className="flex flex-col gap-3 py-4 border-y border-border text-sm leading-relaxed text-foreground/80">
                        <Line icon={<Eye size={18} className="text-primary" />}>Desde ahora lo {whoSeesIt({ students, hasFamilies, teacher })}.</Line>
                        {linked > 0 && <Line icon={<CheckCircle2 size={18} className="text-primary" />}>{linkedFeesSentence(linked, year)}</Line>}
                        {issued > 0 && (
                            <Line icon={<CalendarClock size={18} className="text-purple-500" />}>
                                {issuedFeesSentence({ linked, issued, year, price: preview.enrollmentPrice, hasFamilies, started })}
                            </Line>
                        )}
                        {preview.withoutFee > 0 && preview.enrollmentPrice === 0 && (
                            <Line icon={<CalendarClock size={18} className="text-muted-foreground" />}>
                                No se emite matrícula: no cargaste cuánto sale.
                            </Line>
                        )}
                        {preview.monthIssued && (
                            <Line icon={<Receipt size={18} className="text-amber-500" />}>El curso ya se está dictando: también se emite la cuota de {preview.monthIssued}.</Line>
                        )}
                        {!hasClassroom && (
                            <Line icon={<MapPin size={18} className="text-muted-foreground" />}>El aula queda sin asignar. La podés cargar después.</Line>
                        )}
                    </div>

                    <p className="text-sm text-muted-foreground">Una vez publicado no vuelve a borrador. Lo podés editar como cualquier curso.</p>
                    <Failure text={error} />
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onClose} disabled={isPending} className="h-11 px-5 font-bold">Todavía no</Button>
                        <Button type="button" onClick={publish} disabled={isPending} className="h-11 px-6 premium-gradient border-none font-bold">{isPending ? "Publicando…" : "Publicar"}</Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function Line({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <p className="flex gap-3">
            <span className="pt-0.5 shrink-0" aria-hidden="true">{icon}</span>
            <span>{children}</span>
        </p>
    );
}

// ─── Descartar ───────────────────────────────────────────────────────────────

export function DiscardDialog({ open, onClose, courseId, name }: { open: boolean; onClose: () => void; courseId: string; name: string }) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState("");

    const discard = () => {
        setError("");
        startTransition(async () => {
            const res = await discardDraftAction(courseId);
            if (res && !res.success) setError(res.error);
        });
    };

    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next && !isPending) onClose(); }}>
            <DialogContent className={DIALOG}>
                <div role="alertdialog" aria-labelledby="d-titulo" className="flex flex-col gap-4">
                    <h2 id="d-titulo" className="text-lg font-extrabold tracking-tight">¿Descartás el borrador de {name}?</h2>
                    <p className="text-sm leading-relaxed text-muted-foreground">El curso no se crea y los alumnos quedan como estaban. Si lo necesitás más adelante, se arma de nuevo.</p>
                    <Failure text={error} />
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onClose} disabled={isPending} className="h-11 px-5 font-bold">Volver</Button>
                        <Button type="button" variant="destructive" onClick={discard} disabled={isPending} className="h-11 px-5 font-bold text-white">{isPending ? "Descartando…" : "Descartar"}</Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ─── El nombre, el nivel y el color ──────────────────────────────────────────

export function IdentityDialog({ open, onClose, course, levels }: {
    open: boolean;
    onClose: () => void;
    course: { id: string; name: string; level: string | null; color: string };
    levels: string[];
}) {
    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
            <DialogContent className={DIALOG}>
                <IdentityForm onClose={onClose} course={course} levels={levels} />
            </DialogContent>
        </Dialog>
    );
}

function IdentityForm({ onClose, course, levels }: { onClose: () => void; course: { id: string; name: string; level: string | null; color: string }; levels: string[] }) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState("");
    const [name, setName] = useState(course.name);
    const [level, setLevel] = useState(course.level ?? "");
    const [color, setColor] = useState(course.color);

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        startTransition(async () => {
            const res = await updateDraftAction(course.id, { name, level, color });
            if (!res.success) return setError(res.error);
            startTransition(onClose);
        });
    };

    // Un nivel que se borró de la lista sigue siendo el del curso hasta que se cambie.
    const options = course.level && !levels.includes(course.level) ? [course.level, ...levels] : levels;

    return (
        <form onSubmit={submit} className="flex flex-col gap-5">
            <Heading title="El nombre, el nivel y el color" onClose={onClose} />
            <div className="flex flex-col gap-1.5">
                <label htmlFor="i-nombre" className={labelClass}>Nombre del curso</label>
                <input id="i-nombre" required className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
                <label htmlFor="i-nivel" className={labelClass}>Nivel</label>
                <select id="i-nivel" required className={inputClass} value={level} onChange={(e) => setLevel(e.target.value)}>
                    <option value="" disabled>Elegí el nivel</option>
                    {options.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
            </div>
            <div className="flex flex-col gap-1.5">
                <span id="i-color" className={labelClass}>Color</span>
                <ColorSwatches value={color} onChange={setColor} labelId="i-color" />
            </div>
            <Failure text={error} />
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <Button type="button" variant="outline" onClick={onClose} className="h-11 px-5 font-bold">Cancelar</Button>
                <Button type="submit" disabled={isPending} className="h-11 px-5 premium-gradient border-none font-bold">{isPending ? "Guardando…" : "Guardar"}</Button>
            </div>
        </form>
    );
}

// ─── Sumar alumnos ───────────────────────────────────────────────────────────

const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function AddStudentsDialog({ open, onClose, courseId, candidates }: {
    open: boolean;
    onClose: () => void;
    courseId: string;
    candidates: { id: string; name: string; course: string }[];
}) {
    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
            <DialogContent className={DIALOG}>
                <AddStudentsForm onClose={onClose} courseId={courseId} candidates={candidates} />
            </DialogContent>
        </Dialog>
    );
}

function AddStudentsForm({ onClose, courseId, candidates }: { onClose: () => void; courseId: string; candidates: { id: string; name: string; course: string }[] }) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState("");
    const [query, setQuery] = useState("");
    const [selected, setSelected] = useState<string[]>([]);

    const byId = useMemo(() => new Map(candidates.map((c) => [c.id, c])), [candidates]);
    const text = normalize(query.trim());
    const matches = text.length < 2 ? [] : candidates.filter((c) => !selected.includes(c.id) && normalize(c.name).includes(text)).slice(0, 6);

    const submit = () => {
        setError("");
        startTransition(async () => {
            const res = await addStudentsToCourseAction(courseId, selected);
            if (!res.success) return setError(res.error);
            // Dentro de la transición: se cierra cuando la lista ya los muestra.
            startTransition(onClose);
        });
    };

    return (
        <div className="flex flex-col gap-4">
            <Heading title="Sumar un alumno" onClose={onClose} />
            <div className="flex flex-col gap-1.5">
                <label htmlFor="a-buscar" className={labelClass}>Buscar entre los alumnos activos</label>
                <div className="relative">
                    <Search size={16} className="absolute left-3.5 top-3.5 text-muted-foreground" aria-hidden="true" />
                    <input id="a-buscar" autoFocus autoComplete="off" className={`${inputClass} pl-10`} value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                {matches.length > 0 && (
                    <ul className="rounded-lg border border-border divide-y divide-border overflow-hidden">
                        {matches.map((s) => (
                            <li key={s.id}>
                                <button type="button" onClick={() => { setSelected([...selected, s.id]); setQuery(""); }} className="w-full min-h-11 text-left px-3.5 py-2 hover:bg-muted/50 flex items-center justify-between gap-3">
                                    <span className="text-sm font-semibold">{s.name}</span>
                                    <span className="text-xs text-muted-foreground truncate">{s.course}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {text.length >= 2 && matches.length === 0 && (
                    <p className="text-xs text-muted-foreground">No hay otro alumno activo con ese nombre.</p>
                )}
            </div>

            {selected.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    {selected.map((id) => (
                        <span key={id} className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full bg-primary/10 text-sm font-semibold">
                            {byId.get(id)?.name}
                            <button type="button" aria-label={`Quitar a ${byId.get(id)?.name}`} onClick={() => setSelected(selected.filter((x) => x !== id))} className="p-1 rounded-full hover:bg-primary/20"><X size={14} /></button>
                        </span>
                    ))}
                </div>
            )}

            <Failure text={error} />
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
                <Button type="button" variant="outline" onClick={onClose} className="h-11 px-5 font-bold">Cancelar</Button>
                <Button type="button" onClick={submit} disabled={isPending || selected.length === 0} className="h-11 px-5 premium-gradient border-none font-bold">
                    {isPending ? "Sumando…" : selected.length > 1 ? `Sumar ${selected.length} alumnos` : "Sumar al borrador"}
                </Button>
            </div>
        </div>
    );
}
