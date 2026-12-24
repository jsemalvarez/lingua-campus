"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, CalendarClock, Check, CheckCircle2, Eye, Pencil } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { issuedFeesSentence, linkedFeesSentence } from "@/lib/courseDraftTexts";
import { cn } from "@/lib/utils";
import type { EnrollmentFeeState } from "@/lib/enrollmentFees";
import { addStudentsToCourseAction, createDraftCourseAction } from "../../draftActions";
import { EnrollmentFeeLabel } from "../../components/EnrollmentFeeLabel";
import { hintClass, inputClass, labelClass, miniButtonClass } from "../../components/formStyles";

interface NextCourseFormProps {
    course: { id: string; name: string; level: string | null; year: number };
    year: number;
    levels: string[];
    /** El nivel que sigue, y si se dedujo del nombre o lo eligió Dirección antes. */
    suggestion: { level: string; source: "name" | "chosen" } | null;
    suggestedNames: Record<string, string>;
    /** `members`: los de este curso que ya están en ése. */
    existing: { id: string; name: string; level: string | null; isDraft: boolean; students: number; members: string[]; enrollmentPrice: number; started: boolean }[];
    initialTarget: string | null;
    /** Si alguno tiene familia cargada en el campus: en un curso de adultos no hay. */
    hasFamilies: boolean;
    students: { id: string; name: string; fee: EnrollmentFeeState; already: string | null }[];
}

/** Tiene la matrícula de ese año sin curso: es la que queda atada al que pasa. */
const hasFee = (fee: EnrollmentFeeState) => fee.kind === "paid" || fee.kind === "partial" || fee.kind === "pending";

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

export function NextCourseForm({ course, year, levels, suggestion, suggestedNames, existing, initialTarget, hasFamilies, students }: NextCourseFormProps) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState("");

    const [mode, setMode] = useState<"new" | "existing">(initialTarget ? "existing" : "new");
    const [level, setLevel] = useState(suggestion?.level ?? "");
    const [name, setName] = useState(suggestion ? suggestedNames[suggestion.level] : "");
    const [renamed, setRenamed] = useState(false);
    const [targetId, setTargetId] = useState(initialTarget ?? existing[0]?.id ?? "");
    // Vienen todos los que todavía no siguieron: se saca al que no.
    const [selected, setSelected] = useState(() => new Set(students.filter((s) => !s.already).map((s) => s.id)));

    const isNew = mode === "new";
    const target = existing.find((c) => c.id === targetId);
    const from = course.level?.trim() || course.name;
    const to = isNew ? level : target?.level?.trim() || target?.name || "";

    // A los que ya están en el curso elegido no se los suma de nuevo ni se les emite nada.
    const inTarget = new Set(isNew ? [] : target?.members);
    const available = students.filter((s) => !inTarget.has(s.id));
    const chosen = available.filter((s) => selected.has(s.id));
    const count = chosen.length;
    const withFee = chosen.filter((s) => hasFee(s.fee)).length;
    // La anulada ocupa el lugar: ni se ata como paga ni se emite otra.
    const toIssue = target && target.enrollmentPrice > 0 ? chosen.filter((s) => s.fee.kind === "none" || s.fee.kind === "elsewhere").length : 0;

    const toggle = (id: string) => setSelected((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
    });

    const pickLevel = (value: string) => {
        setLevel(value);
        if (!renamed) setName(suggestedNames[value] ?? value);
    };

    const canSubmit = isNew ? !!level && !!name.trim() : !!target && count > 0;
    const button = isNew
        ? (count === 0 ? "Crear el borrador" : `Crear el borrador con ${plural(count, "alumno", "alumnos")}`)
        : (count === 0 ? "Elegí a quién sumar" : `Sumar ${plural(count, "alumno", "alumnos")}`);

    const submit = () => {
        setError("");
        startTransition(async () => {
            const ids = chosen.map((s) => s.id);
            if (isNew) {
                const res = await createDraftCourseAction({ name, level, previousCourseId: course.id, studentIds: ids });
                if (!res.success) return setError(res.error);
                router.push(`/courses/${res.courseId}`);
                return;
            }
            const res = await addStudentsToCourseAction(targetId, ids);
            if (!res.success) return setError(res.error);
            router.push(`/courses/${targetId}`);
        });
    };

    return (
        <div className="max-w-4xl space-y-6">
            <header className="space-y-4">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">El curso que sigue</h1>
                <div className="flex items-center gap-2.5 sm:gap-4">
                    <div className="flex-1 sm:flex-none min-w-0 rounded-2xl border border-border bg-card px-4 sm:px-5 py-3 sm:py-3.5">
                        <span className="block text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{course.year}</span>
                        <span className="block text-lg sm:text-xl font-extrabold text-foreground/80">{from}</span>
                    </div>
                    <ArrowRight size={26} strokeWidth={2.4} className={cn("shrink-0", to ? "text-primary" : "text-amber-500")} aria-hidden="true" />
                    <div className={cn("flex-1 sm:flex-none min-w-0 rounded-2xl border px-4 sm:px-5 py-3 sm:py-3.5", to ? "border-primary bg-primary/10" : "border-amber-500 bg-amber-500/10")}>
                        <span className={cn("block text-[11px] font-bold uppercase tracking-widest", to ? "text-primary" : "text-amber-600 dark:text-amber-400")}>{year}</span>
                        <span className={cn("block text-lg sm:text-xl font-extrabold", !to && "text-amber-600 dark:text-amber-400")}>{to || "¿Cuál le sigue?"}</span>
                    </div>
                </div>
            </header>

            <Card className="p-4 sm:p-6 rounded-2xl space-y-5">
                <h2 className="text-base font-extrabold">¿A qué curso pasan?</h2>
                <div role="group" aria-label="A qué curso pasan" className="flex sm:inline-flex gap-1 p-1 rounded-xl border border-border bg-muted/40">
                    {([["new", "A uno nuevo"], ["existing", "A uno ya creado"]] as const).map(([value, label]) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={mode === value}
                            onClick={() => setMode(value)}
                            className={cn(
                                "flex-1 sm:flex-none min-h-11 px-3 sm:px-5 rounded-lg text-sm font-bold transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                                mode === value ? "bg-background border border-border shadow-sm text-foreground" : "border border-transparent text-muted-foreground hover:text-foreground"
                            )}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {isNew ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 max-w-3xl">
                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="c-nivel" className={labelClass}>Nivel</label>
                            <select id="c-nivel" className={inputClass} value={level} onChange={(e) => pickLevel(e.target.value)}>
                                <option value="" disabled>Elegí el nivel</option>
                                {levels.map((l) => <option key={l} value={l}>{l}</option>)}
                            </select>
                            <p className={hintClass}>
                                {suggestion?.source === "name" && level === suggestion.level ? `El que le sigue a ${from}.`
                                    : suggestion?.source === "chosen" && level === suggestion.level ? `El que elegiste la última vez después de ${from}. Lo podés cambiar.`
                                    : suggestion?.source === "name" ? `A ${from} le sigue ${suggestion.level}.`
                                    : course.level ? `Lo elegís una vez y queda para los otros ${from}.`
                                    : "El curso anterior no tenía nivel cargado."}
                            </p>
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="c-nombre" className={labelClass}>Nombre del curso</label>
                            <input id="c-nombre" className={inputClass} value={name} onChange={(e) => { setName(e.target.value); setRenamed(e.target.value.trim() !== ""); }} />
                            <p className={hintClass}>Lo podés cambiar cuando definas los días.</p>
                        </div>
                    </div>
                ) : existing.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Todavía no hay otro curso de {year}.</p>
                ) : (
                    <div className="flex flex-col gap-1.5 max-w-xl">
                        <label htmlFor="c-existe" className={labelClass}>Curso de {year}</label>
                        <select id="c-existe" className={inputClass} value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                            {existing.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name} · {c.isDraft ? "borrador" : "publicado"} · {c.students === 0 ? "sin alumnos" : plural(c.students, "alumno", "alumnos")}
                                </option>
                            ))}
                        </select>
                        <p className={hintClass}>Para juntar dos grupos en uno.</p>
                    </div>
                )}
            </Card>

            <Card className="p-0 sm:p-0 rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
                    <h2 className="text-base font-extrabold">
                        {inTarget.size === 0 ? "¿Quiénes siguen?" : available.length > 0 ? "¿A quiénes sumás?" : "Ya están todos en este curso"}
                        {available.length > 0 && <>{" "}<span className="font-semibold text-muted-foreground" aria-live="polite">{count} de {available.length}</span></>}
                    </h2>
                    {available.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className={miniButtonClass} onClick={() => setSelected(new Set(available.map((s) => s.id)))}>Todos</button>
                            {available.some((s) => hasFee(s.fee)) && (
                                <button type="button" className={miniButtonClass} onClick={() => setSelected(new Set(available.filter((s) => hasFee(s.fee)).map((s) => s.id)))}>Los que tienen matrícula</button>
                            )}
                        </div>
                    )}
                </div>
                {students.length === 0 && (
                    <p className="px-4 sm:px-5 py-5 border-t border-border text-sm text-muted-foreground">Ningún alumno activo terminó este curso. Podés crear el borrador igual y sumar alumnos después.</p>
                )}
                {students.map((s) => {
                    if (inTarget.has(s.id)) {
                        return (
                            <div key={s.id} className="flex items-center gap-3.5 px-4 sm:px-5 py-3 border-t border-border text-muted-foreground">
                                <Check size={20} className="shrink-0 text-primary" aria-hidden="true" />
                                <span className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-x-4 gap-y-0.5">
                                    <span className="text-sm font-semibold">{s.name}</span>
                                    <span className="text-xs font-bold">Ya está en este curso</span>
                                </span>
                            </div>
                        );
                    }
                    const on = selected.has(s.id);
                    return (
                        <label key={s.id} className="flex items-center gap-3.5 px-4 sm:px-5 py-3 border-t border-border cursor-pointer hover:bg-muted/40 transition-colors">
                            <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#38b397]" checked={on} onChange={() => toggle(s.id)} />
                            <span className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-x-4 gap-y-0.5">
                                <span className={cn("text-sm font-semibold", !on && "text-muted-foreground")}>
                                    {s.name}
                                    {/* Ya siguió: no viene tildado, para no anotarlo en dos cursos sin querer. */}
                                    {s.already && <span className="block text-xs font-medium text-muted-foreground">Ya está en {s.already}</span>}
                                </span>
                                <EnrollmentFeeLabel state={s.fee} year={year} />
                            </span>
                        </label>
                    );
                })}
            </Card>

            <Card className="p-4 sm:p-6 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div aria-live="polite" className="flex-1 flex flex-col gap-2.5 text-sm leading-relaxed text-foreground/80">
                    {isNew && (
                        <Line icon={<Pencil size={16} className="text-foreground/70" />}>Queda en borrador: lo ven sólo Dirección y secretaría hasta que lo publiques.</Line>
                    )}
                    {!isNew && target?.isDraft && (
                        <Line icon={<Pencil size={16} className="text-foreground/70" />}>Se suman al borrador. Los alumnos y sus familias lo ven cuando lo publiques.</Line>
                    )}
                    {!isNew && target && !target.isDraft && count > 0 && (
                        <>
                            <Line icon={<Eye size={17} className="text-primary" />}>Ese curso ya está publicado: los alumnos y sus familias lo ven desde ahora.</Line>
                            {withFee > 0 && <Line icon={<CheckCircle2 size={17} className="text-primary" />}>{linkedFeesSentence(withFee, year)}</Line>}
                            {toIssue > 0 && (
                                <Line icon={<CalendarClock size={17} className="text-purple-500" />}>
                                    {issuedFeesSentence({ linked: withFee, issued: toIssue, year, price: target.enrollmentPrice, hasFamilies, started: target.started })}
                                </Line>
                            )}
                        </>
                    )}
                    {error && <p role="alert" className="font-medium text-red-600 dark:text-red-400">{error}</p>}
                </div>
                <div className="flex flex-col-reverse sm:flex-row gap-2.5 shrink-0">
                    <Link href={`/courses/${course.id}`} className="inline-flex items-center justify-center h-11 px-5 rounded-md border border-input text-sm font-bold hover:bg-muted/50 transition-colors">Cancelar</Link>
                    <Button type="button" onClick={submit} disabled={isPending || !canSubmit} className="h-11 px-5 premium-gradient border-none font-bold">
                        {isPending ? "Un momento…" : button}
                    </Button>
                </div>
            </Card>
        </div>
    );
}

function Line({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <p className="flex gap-2.5">
            <span className="pt-0.5 shrink-0" aria-hidden="true">{icon}</span>
            <span>{children}</span>
        </p>
    );
}
