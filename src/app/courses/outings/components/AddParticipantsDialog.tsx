"use client";

import { useMemo, useState, useTransition } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { formatCurrency } from "@/lib/utils";
import { addOutingParticipantsAction } from "../actions";

type StudentOption = { id: string; name: string; course: string };
type CourseOption = { id: string; name: string; studentIds: string[] };

const inputClass = "w-full h-11 px-3.5 rounded-lg border border-input bg-background/50 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

function normalize(s: string) {
    return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Sumar a los que van: de a uno, buscando en cualquier curso, o un curso entero con
 * sus alumnos tildados (diseño aprobado el 30/11). El que ya va figura como «Ya va».
 */
function AddParticipantsForm({ outing, participantIds, absentIds, students, courses, onDone }: {
    outing: { id: string; price: number; dateLabel: string };
    participantIds: string[];
    absentIds: string[];
    students: StudentOption[];
    courses: CourseOption[];
    onDone: () => void;
}) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState("");
    const [query, setQuery] = useState("");
    const [courseId, setCourseId] = useState("");
    const [selected, setSelected] = useState<Set<string>>(new Set());

    const going = useMemo(() => new Set(participantIds), [participantIds]);
    const absent = useMemo(() => new Set(absentIds), [absentIds]);
    const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
    const taken = (id: string) => going.has(id) || absent.has(id);

    const matches = query.trim().length < 2 ? [] : students
        .filter((s) => !taken(s.id) && !selected.has(s.id) && normalize(s.name).includes(normalize(query.trim())))
        .slice(0, 6);

    const course = courses.find((c) => c.id === courseId);
    const courseStudents = (course?.studentIds ?? [])
        .map((id) => byId.get(id))
        .filter((s): s is StudentOption => !!s)
        .sort((a, b) => a.name.localeCompare(b.name, "es"));

    const toggle = (id: string, on: boolean) => {
        setSelected((prev) => {
            const next = new Set(prev);
            if (on) next.add(id);
            else next.delete(id);
            return next;
        });
    };

    const pickCourse = (id: string) => {
        setCourseId(id);
        const c = courses.find((x) => x.id === id);
        if (!c) return;
        // Los del curso entran tildados: se destilda a los que no van.
        setSelected((prev) => {
            const next = new Set(prev);
            c.studentIds.forEach((sid) => { if (!taken(sid) && byId.has(sid)) next.add(sid); });
            return next;
        });
    };

    const count = selected.size;
    const extra = [...selected].filter((id) => !courseStudents.some((s) => s.id === id));

    const submit = () => {
        setError("");
        startTransition(async () => {
            const res = await addOutingParticipantsAction(outing.id, [...selected]);
            if (!res.success) {
                setError(res.error ?? "No se pudieron sumar.");
                return;
            }
            // La acción revalida y su respuesta ya trae la salida con los números
            // nuevos. Cerrar dentro de la transición hace que el diálogo se vaya
            // cuando aparecen, y no antes. Un `router.refresh()` acá pedía la página
            // otra vez y dejaba ver los números viejos mientras tanto (en stage,
            // de 5 a 11 s).
            startTransition(() => onDone());
        });
    };

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
                <label htmlFor="s-buscar" className="text-sm font-semibold">De a uno</label>
                <div className="relative">
                    <Search size={16} className="absolute left-3.5 top-3.5 text-muted-foreground" />
                    <input id="s-buscar" className={`${inputClass} pl-10`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar un alumno de cualquier curso…" autoComplete="off" />
                </div>
                {matches.length > 0 && (
                    <ul className="rounded-lg border border-border divide-y divide-border overflow-hidden">
                        {matches.map((s) => (
                            <li key={s.id}>
                                <button type="button" onClick={() => { toggle(s.id, true); setQuery(""); }} className="w-full text-left px-3.5 py-2.5 hover:bg-muted/50 flex justify-between gap-3">
                                    <span className="text-sm font-semibold">{s.name}</span>
                                    <span className="text-xs text-muted-foreground truncate">{s.course}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {query.trim().length >= 2 && matches.length === 0 && (
                    <p className="text-xs text-muted-foreground">No hay alumnos activos con ese nombre que no estén ya en la salida.</p>
                )}
            </div>

            <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                <span className="flex-1 h-px bg-border" />o<span className="flex-1 h-px bg-border" />
            </div>

            <div className="flex flex-col gap-1.5">
                <label htmlFor="s-curso" className="text-sm font-semibold">Un curso entero</label>
                <select id="s-curso" className={inputClass} value={courseId} onChange={(e) => pickCourse(e.target.value)}>
                    <option value="">Elegí un curso…</option>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </div>

            {course && (
                <fieldset className="flex flex-col gap-2">
                    <legend className="text-xs text-muted-foreground pb-2">Los {courseStudents.length} de ese curso. Destildá a los que no van.</legend>
                    {courseStudents.map((s) => {
                        const isGoing = going.has(s.id);
                        const isAbsent = absent.has(s.id);
                        const disabled = isGoing || isAbsent;
                        const checked = disabled || selected.has(s.id);
                        return (
                            <label key={s.id} className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg border ${checked && !disabled ? "border-primary/50 bg-primary/5" : "border-border"} ${disabled ? "opacity-60" : "cursor-pointer"}`}>
                                <input type="checkbox" className="h-4 w-4 accent-[#38b397]" checked={checked} disabled={disabled} onChange={(e) => toggle(s.id, e.target.checked)} />
                                <span className="flex-1 text-sm font-semibold">{s.name}</span>
                                {isGoing && <span className="text-[11px] font-bold text-muted-foreground px-2 py-0.5 rounded-md border border-border">Ya va</span>}
                                {isAbsent && <span className="text-[11px] font-bold text-muted-foreground px-2 py-0.5 rounded-md border border-border">No asiste</span>}
                            </label>
                        );
                    })}
                </fieldset>
            )}

            {extra.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    {extra.map((id) => (
                        <span key={id} className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full bg-primary/10 text-sm font-semibold">
                            {byId.get(id)?.name}
                            <button type="button" aria-label={`Quitar a ${byId.get(id)?.name}`} onClick={() => toggle(id, false)} className="p-0.5 rounded-full hover:bg-primary/20"><X size={14} /></button>
                        </span>
                    ))}
                </div>
            )}

            {error && <p className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border">
                <p className="text-sm text-muted-foreground flex-1">
                    {count === 0
                        ? "Elegí a quiénes sumar."
                        : <>{count === 1 ? "Se le emite" : <>A los <strong className="text-foreground">{count}</strong> se les emite</>} la cuota de <strong className="text-foreground">${formatCurrency(outing.price)}</strong>, que vence el {outing.dateLabel}.</>}
                </p>
                <div className="flex gap-2 justify-end">
                    <Button type="button" variant="outline" onClick={onDone}>Cancelar</Button>
                    <Button type="button" onClick={submit} disabled={isPending || count === 0} className="premium-gradient border-none font-bold">
                        {isPending ? "Sumando…" : `Sumar ${count === 1 ? "1 alumno" : `${count} alumnos`}`}
                    </Button>
                </div>
            </div>
        </div>
    );
}

export function AddParticipantsButton(props: {
    outing: { id: string; price: number; dateLabel: string };
    participantIds: string[];
    absentIds: string[];
    students: StudentOption[];
    courses: CourseOption[];
}) {
    const [open, setOpen] = useState(false);
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <Button onClick={() => setOpen(true)} className="h-11 px-5 premium-gradient border-none font-bold shadow-lg shadow-primary/20">
                <UserPlus className="mr-2 h-4 w-4" />Sumar alumnos
            </Button>
            <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
                <div className="flex items-start justify-between gap-4 mb-5">
                    <div>
                        <h2 className="text-lg font-extrabold tracking-tight">Sumar alumnos</h2>
                        <p className="text-sm text-muted-foreground">${formatCurrency(props.outing.price)} por alumno</p>
                    </div>
                    <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar" className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"><X size={18} /></button>
                </div>
                {open && <AddParticipantsForm {...props} onDone={() => setOpen(false)} />}
            </DialogContent>
        </Dialog>
    );
}
