"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { BookOpen, Check, CheckCircle2, Circle, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { capitalize, DRAFT_REQUIREMENTS, missingToPublish, sortSchedules, type DraftRequirement } from "@/lib/courseDraft";
import { enrollmentPriceHint } from "@/lib/courseDraftTexts";
import type { EnrollmentFeeState } from "@/lib/enrollmentFees";
import { cn, formatCurrency } from "@/lib/utils";
import {
    addDraftScheduleAction,
    copyPreviousSchedulesAction,
    previewPublishAction,
    removeDraftScheduleAction,
    removeStudentFromDraftAction,
    updateDraftAction,
    type DraftPatch,
    type PublishPreview,
} from "../../draftActions";
import { DraftChip } from "../../components/DraftChip";
import { EnrollmentFeeLabel } from "../../components/EnrollmentFeeLabel";
import { hintClass, inputClass, labelClass, miniButtonClass } from "../../components/formStyles";
import { AddStudentsDialog, DiscardDialog, IdentityDialog, PublishDialog } from "./DraftDialogs";

interface SuggestedDay {
    was: string;
    suggested: { key: string; label: string; spoken: string } | null;
}

export interface PreviousCourse {
    id: string;
    name: string;
    year: number;
    /** «lunes y miércoles, 17:30 a 18:30», o vacío si no tenía. */
    schedules: string;
    teacher: { id: string; name: string; available: boolean } | null;
    classroom: { id: string; name: string } | null;
    start: SuggestedDay | null;
    end: SuggestedDay | null;
    monthlyPrice: number;
}

interface Slot {
    id: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
}

interface DraftStudent {
    enrollmentId: string;
    id: string;
    name: string;
    fee: EnrollmentFeeState;
}

interface DraftEditorProps {
    course: {
        id: string;
        name: string;
        level: string | null;
        color: string;
        teacherId: string | null;
        classroomId: string | null;
        startDate: string | null;
        endDate: string | null;
        monthlyPrice: number;
        enrollmentPrice: number;
    };
    year: number;
    schedules: Slot[];
    previous: PreviousCourse | null;
    /** Con qué comparar la matrícula: la que se está cobrando ese año y la del curso anterior. */
    enrollmentReference: { usual: number | null; previous: { year: number; price: number } | null };
    teachers: { id: string; name: string }[];
    classrooms: { id: string; name: string }[];
    levels: string[];
    students: DraftStudent[];
    candidates: { id: string; name: string; course: string }[];
}

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
/** El que se agregó y todavía se está guardando: no se puede sacar hasta tener el suyo. */
const UNSAVED = "sin-guardar";

/**
 * El borrador, que se completa de a partes y se guarda solo (FEAT-40).
 *
 * Los cambios se ven en el momento y se guardan de a uno, en orden. Si uno falla,
 * ese dato vuelve a como estaba y se dice qué pasó. Publicar espera a que terminen:
 * lo que se confirma es lo que quedó guardado, no lo que se está escribiendo.
 */
export function DraftEditor({ course, year, schedules, previous, enrollmentReference, teachers, classrooms, levels, students, candidates }: DraftEditorProps) {
    const [values, setValues] = useState({
        teacherId: course.teacherId ?? "",
        classroomId: course.classroomId ?? "",
        startDate: course.startDate ?? "",
        endDate: course.endDate ?? "",
        monthlyPrice: course.monthlyPrice,
        enrollmentPrice: course.enrollmentPrice,
    });
    const [slots, setSlots] = useState(schedules);
    const [people, setPeople] = useState(students);

    const [saving, setSaving] = useState(0);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState("");
    const pending = useRef(0);
    const queue = useRef<Promise<void>>(Promise.resolve());

    // Cada guardado trae la pantalla de nuevo. Con otro cambio todavía en camino, lo
    // que llega ya es viejo: lo pone al día la respuesta del último.
    useEffect(() => { if (pending.current <= 1) setSlots(schedules); }, [schedules]);
    useEffect(() => { if (pending.current <= 1) setPeople(students); }, [students]);

    /** Lo pone en la fila. Devuelve si se guardó. */
    const run = (action: () => Promise<{ success: true } | { success: false; error: string }>, undo: () => void): Promise<boolean> => {
        setError("");
        pending.current += 1;
        setSaving(pending.current);
        const result = queue.current.then(async () => {
            const res = await action().catch(() => ({ success: false as const, error: "Se cortó la conexión. Ese cambio no se guardó: probá de nuevo." }));
            if (res.success) setSaved(true);
            else {
                undo();
                setError(res.error);
            }
            pending.current -= 1;
            setSaving(pending.current);
            return res.success;
        });
        queue.current = result.then(() => undefined);
        return result;
    };

    // ── Los campos ──────────────────────────────────────────────────────────
    type Field = keyof typeof values;
    const lastSaved = useRef(values);

    /** Muestra el valor y lo guarda. Si no se pudo, vuelve al último guardado. */
    const save = <K extends Field>(field: K, value: (typeof values)[K]) => {
        setValues((v) => ({ ...v, [field]: value }));
        if (lastSaved.current[field] === value) return;
        const before = lastSaved.current[field];
        lastSaved.current = { ...lastSaved.current, [field]: value };
        const patch: DraftPatch = { [field]: value === "" ? null : value };
        run(() => updateDraftAction(course.id, patch), () => {
            lastSaved.current = { ...lastSaved.current, [field]: before };
            setValues((v) => ({ ...v, [field]: before }));
        });
    };

    // ── Los días ────────────────────────────────────────────────────────────
    // Si uno falla se deshace sólo ese: volver a la lista de antes se llevaría lo que
    // se haya cambiado mientras tanto.
    const addSlot = (slot: Omit<Slot, "id">) => {
        const id = `${UNSAVED}-${slot.dayOfWeek}-${slot.startTime}`;
        setSlots((all) => [...all, { ...slot, id }]);
        return run(() => addDraftScheduleAction(course.id, slot), () => setSlots((all) => all.filter((s) => s.id !== id)));
    };
    const removeSlot = (slot: Slot) => {
        setSlots((all) => all.filter((s) => s.id !== slot.id));
        run(() => removeDraftScheduleAction(course.id, slot.id), () => setSlots((all) => [...all, slot]));
    };
    const [copying, startCopying] = useTransition();
    const copySlots = () => startCopying(async () => {
        run(() => copyPreviousSchedulesAction(course.id), () => {});
        await queue.current;
    });

    // ── Los alumnos ─────────────────────────────────────────────────────────
    const removeStudent = (student: DraftStudent) => {
        setPeople((all) => all.filter((p) => p.id !== student.id));
        run(
            () => removeStudentFromDraftAction(course.id, student.enrollmentId),
            () => setPeople((all) => [...all, student].sort((a, b) => a.name.localeCompare(b.name, "es")))
        );
    };

    // ── Qué falta ───────────────────────────────────────────────────────────
    const missing = missingToPublish({
        level: course.level,
        scheduleCount: slots.length,
        teacherId: values.teacherId,
        startDate: values.startDate,
        monthlyPrice: values.monthlyPrice,
    });
    const ready = missing.length === 0;
    const isDone = (key: DraftRequirement) => !missing.includes(key);

    const [dialog, setDialog] = useState<"identity" | "students" | "discard" | null>(null);
    const [preview, setPreview] = useState<PublishPreview | null>(null);
    const [preparing, startPreparing] = useTransition();
    const openPublish = () => {
        setError("");
        startPreparing(async () => {
            await queue.current;
            const res = await previewPublishAction(course.id);
            if (res.success) setPreview(res.preview);
            else setError(res.error);
        });
    };

    const teacherName = teachers.find((t) => t.id === values.teacherId)?.name ?? "";
    const wasIn = (text: string | null | undefined) => (previous && text ? `En ${previous.year}: ${text}` : "");

    return (
        <div className="max-w-5xl space-y-6">
            {/* ── Encabezado ── */}
            <header className="flex items-start sm:items-center gap-4">
                <div className="h-12 w-12 shrink-0 rounded-2xl flex items-center justify-center shadow-md text-white" style={{ backgroundColor: course.color }} aria-hidden="true">
                    <BookOpen size={24} />
                </div>
                <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-1">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{course.name}</h1>
                        <button
                            type="button"
                            onClick={() => setDialog("identity")}
                            aria-label="Cambiar el nombre, el nivel o el color"
                            title="Cambiar el nombre, el nivel o el color"
                            className="h-11 w-11 -my-2 shrink-0 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                        >
                            <Pencil size={16} />
                        </button>
                    </div>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm font-semibold text-muted-foreground">
                        <span>Nivel: <span className="text-primary">{course.level || "A definir"}</span></span>
                        {previous && <span>Viene de <Link href={`/courses/${previous.id}`} className="text-primary hover:underline">{previous.name}</Link></span>}
                        <DraftChip />
                    </p>
                </div>
            </header>

            {/* ── Qué falta, y publicar ── */}
            <Card className={cn("p-4 sm:p-6 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-5", ready && "border-primary/50")}>
                <div className="space-y-3">
                    <h2 className="text-lg sm:text-xl font-extrabold tracking-tight" aria-live="polite">
                        {ready ? "Listo para publicar" : missing.length === 1 ? "Falta 1 dato para publicarlo" : `Faltan ${missing.length} datos para publicarlo`}
                    </h2>
                    <ul className="flex flex-wrap gap-2">
                        {DRAFT_REQUIREMENTS.map((r) => {
                            const ok = isDone(r.key);
                            return (
                                <li key={r.key} className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold",
                                    ok ? "bg-primary/10 text-primary" : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                )}>
                                    {ok ? <Check size={13} strokeWidth={2.8} aria-hidden="true" /> : <Circle size={11} strokeWidth={2.8} aria-hidden="true" />}
                                    {r.label}
                                    <span className="sr-only">{ok ? ": está" : ": falta"}</span>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="text-sm text-muted-foreground">Lo ven sólo Dirección y secretaría hasta que lo publiques.</p>
                </div>
                <Button
                    type="button"
                    variant={ready ? "primary" : "outline"}
                    disabled={!ready || preparing}
                    onClick={openPublish}
                    className={cn("h-11 px-6 shrink-0 font-bold", ready && "premium-gradient border-none shadow-lg shadow-primary/20")}
                >
                    {preparing ? "Un momento…" : "Publicar el curso"}
                </Button>
            </Card>

            {/* ── Los datos ── */}
            <Card className="p-4 sm:p-6 rounded-2xl space-y-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h2 className="text-base font-extrabold">El curso</h2>
                    <span className="text-xs font-semibold text-muted-foreground" aria-live="polite">
                        {saving > 0 ? "Guardando…" : saved && !error ? "Guardado" : "Se guarda solo"}
                    </span>
                </div>
                {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}

                <div role="group" aria-labelledby="l-dias" className="space-y-2">
                    <span className="flex items-center gap-2.5 min-h-5">
                        <span id="l-dias" className={labelClass}>Días y horarios</span>
                        {isDone("schedule") && <Done />}
                    </span>
                    <SlotList
                        slots={slots}
                        onAdd={addSlot}
                        onRemove={removeSlot}
                        previousText={previous?.schedules ? `Usar los de ${previous.year}: ${previous.schedules}` : ""}
                        onUsePrevious={copySlots}
                        copying={copying}
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
                    <Field label="Docente" id="b-docente" mark={isDone("teacher") && <Done />}
                        hint={wasIn(previous?.teacher?.name)}
                        use={!values.teacherId && previous?.teacher?.available ? { text: "Usar", spoken: `Usar a ${previous.teacher.name}, como en ${previous.year}`, onClick: () => save("teacherId", previous.teacher!.id) } : null}
                    >
                        <select id="b-docente" className={inputClass} value={values.teacherId} onChange={(e) => save("teacherId", e.target.value)}>
                            <option value="">A definir</option>
                            {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                    </Field>

                    <Field label="Empieza" id="b-inicio" mark={isDone("startDate") && <Done />}
                        hint={wasIn(previous?.start?.was)}
                        use={!values.startDate && previous?.start?.suggested ? { text: `Usar el ${previous.start.suggested.label}`, spoken: `Usar el ${previous.start.suggested.spoken}`, onClick: () => save("startDate", previous.start!.suggested!.key) } : null}
                    >
                        <DayInput id="b-inicio" value={values.startDate} onType={(v) => setValues((x) => ({ ...x, startDate: v }))} onSave={(v) => save("startDate", v)} />
                    </Field>

                    <Field label="Cuota mensual" id="b-cuota" mark={isDone("monthlyPrice") && <Done />}
                        hint={wasIn(previous && previous.monthlyPrice > 0 ? `$${formatCurrency(previous.monthlyPrice)}` : null)}
                    >
                        <MoneyInput id="b-cuota" value={values.monthlyPrice} onType={(v) => setValues((x) => ({ ...x, monthlyPrice: v }))} onSave={(v) => save("monthlyPrice", v)} />
                    </Field>

                    <Field label="Aula" id="b-aula" mark={<Optional />}
                        hint={wasIn(previous?.classroom?.name)}
                        use={!values.classroomId && previous?.classroom ? { text: "Usar", spoken: `Usar ${previous.classroom.name}, como en ${previous.year}`, onClick: () => save("classroomId", previous.classroom!.id) } : null}
                    >
                        <select id="b-aula" className={inputClass} value={values.classroomId} onChange={(e) => save("classroomId", e.target.value)}>
                            <option value="">A definir</option>
                            {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                    </Field>

                    <Field label="Termina" id="b-fin" mark={<Optional />}
                        hint={wasIn(previous?.end?.was)}
                        use={!values.endDate && previous?.end?.suggested ? { text: `Usar el ${previous.end.suggested.label}`, spoken: `Usar el ${previous.end.suggested.spoken}`, onClick: () => save("endDate", previous.end!.suggested!.key) } : null}
                    >
                        <DayInput id="b-fin" value={values.endDate} onType={(v) => setValues((x) => ({ ...x, endDate: v }))} onSave={(v) => save("endDate", v)} />
                    </Field>

                    <Field label="Matrícula" id="b-matricula" hint={enrollmentPriceHint({ price: values.enrollmentPrice, year, ...enrollmentReference })}>
                        <MoneyInput id="b-matricula" value={values.enrollmentPrice} onType={(v) => setValues((x) => ({ ...x, enrollmentPrice: v }))} onSave={(v) => save("enrollmentPrice", v)} />
                    </Field>
                </div>
            </Card>

            {/* ── Los alumnos ── */}
            <Card className="p-0 sm:p-0 rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-base font-extrabold">Alumnos <span className="font-semibold text-muted-foreground">{people.length}</span></h2>
                    <button type="button" className={miniButtonClass} onClick={() => setDialog("students")}><Plus size={15} aria-hidden="true" />Sumar un alumno</button>
                </div>
                {people.length === 0 && (
                    <p className="px-4 sm:px-5 py-5 border-t border-border text-sm text-muted-foreground">Sin alumnos cargados. Se puede publicar igual y sumarlos después.</p>
                )}
                {people.map((s) => (
                    <div key={s.id} className="flex items-center gap-3.5 pl-4 sm:pl-5 pr-2 py-1.5 min-h-14 border-t border-border">
                        <span className="h-9 w-9 shrink-0 bg-primary/10 text-primary font-bold rounded-full flex items-center justify-center text-sm" aria-hidden="true">{s.name.charAt(0).toUpperCase()}</span>
                        <span className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-x-4 gap-y-0.5">
                            <Link href={`/students/${s.id}?from=/courses/${course.id}`} className="text-sm font-semibold hover:text-primary transition-colors">{s.name}</Link>
                            <EnrollmentFeeLabel state={s.fee} year={year} />
                        </span>
                        <button
                            type="button"
                            onClick={() => removeStudent(s)}
                            aria-label={`Sacar a ${s.name}`}
                            title={`Sacar a ${s.name}`}
                            className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                        >
                            <X size={16} />
                        </button>
                    </div>
                ))}
            </Card>

            {/* ── Descartar ── */}
            <Card className="p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-sm font-extrabold">Descartar el borrador</h2>
                    <p className="mt-1 text-sm text-muted-foreground">El curso no se crea y los alumnos quedan como estaban.</p>
                </div>
                <Button type="button" variant="outline" onClick={() => setDialog("discard")} className="h-11 px-5 font-bold shrink-0">
                    <Trash2 size={16} className="mr-2" aria-hidden="true" />Descartar
                </Button>
            </Card>

            <IdentityDialog open={dialog === "identity"} onClose={() => setDialog(null)} course={course} levels={levels} />
            <AddStudentsDialog open={dialog === "students"} onClose={() => setDialog(null)} courseId={course.id} candidates={candidates} />
            <DiscardDialog open={dialog === "discard"} onClose={() => setDialog(null)} courseId={course.id} name={course.name} />
            {preview && (
                <PublishDialog
                    onClose={() => setPreview(null)}
                    courseId={course.id}
                    name={course.name}
                    preview={preview}
                    schedules={slots}
                    teacher={teacherName}
                    monthlyPrice={values.monthlyPrice}
                    hasClassroom={!!values.classroomId}
                />
            )}
        </div>
    );
}

// ─── Piezas ──────────────────────────────────────────────────────────────────

const Done = () => <CheckCircle2 size={17} className="text-primary" aria-hidden="true" />;
const Optional = () => <span className="text-xs font-semibold text-muted-foreground">Opcional</span>;

function Field({ id, label, mark, hint, use, children }: {
    id: string;
    label: string;
    mark?: React.ReactNode;
    hint: string;
    /** El botón que carga lo del curso anterior. */
    use?: { text: string; spoken: string; onClick: () => void } | null;
    children: React.ReactNode;
}) {
    return (
        <div className="flex flex-col gap-1.5 min-w-0">
            <span className="flex items-center justify-between gap-2.5 min-h-5">
                <label htmlFor={id} className={labelClass}>{label}</label>
                {mark}
            </span>
            {children}
            <div className="flex items-center justify-between gap-2.5 min-h-11">
                <p className={hintClass}>{hint}</p>
                {use && <button type="button" onClick={use.onClick} aria-label={use.spoken} className={cn(miniButtonClass, "shrink-0")}>{use.text}</button>}
            </div>
        </div>
    );
}

/**
 * Una fecha. Mientras se escribe, el navegador manda días a medio hacer —el año 2,
 * el 20, el 202—: se guarda recién cuando el año es de verdad.
 */
function DayInput({ id, value, onType, onSave }: { id: string; value: string; onType: (value: string) => void; onSave: (value: string) => void }) {
    return (
        <input
            id={id}
            type="date"
            className={inputClass}
            value={value}
            onChange={(e) => {
                const day = e.target.value;
                if (Number(day.slice(0, 4)) >= 2000) onSave(day);
                else onType(day);
            }}
            onBlur={(e) => { if (e.target.value === "") onSave(""); }}
        />
    );
}

/** Un monto en pesos: se escribe con o sin puntos, se lee «$52.000» y se guarda al salir del campo. */
function MoneyInput({ id, value, onType, onSave }: { id: string; value: number; onType: (value: number) => void; onSave: (value: number) => void }) {
    const [text, setText] = useState<string | null>(null);
    // Sin centavos: lo que va después de la coma no se cobra.
    const parse = (raw: string) => Number(raw.split(",")[0].replace(/\D/g, "").slice(0, 9)) || 0;

    return (
        <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="$"
            className={inputClass}
            value={text ?? (value > 0 ? `$${formatCurrency(value)}` : "")}
            onFocus={() => setText(value > 0 ? String(value) : "")}
            onChange={(e) => { setText(e.target.value); onType(parse(e.target.value)); }}
            onBlur={(e) => { setText(null); onSave(parse(e.target.value)); }}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        />
    );
}

function SlotList({ slots, onAdd, onRemove, previousText, onUsePrevious, copying }: {
    slots: Slot[];
    /** Devuelve si se guardó. */
    onAdd: (slot: Omit<Slot, "id">) => Promise<boolean>;
    onRemove: (slot: Slot) => void;
    previousText: string;
    onUsePrevious: () => void;
    copying: boolean;
}) {
    const id = useId();
    const sorted = sortSchedules(slots);
    const last = sorted[sorted.length - 1];
    const [open, setOpen] = useState(false);
    const [day, setDay] = useState(1);
    const [from, setFrom] = useState("17:30");
    const [to, setTo] = useState("18:30");

    // El segundo día suele ser en el mismo horario que el primero.
    const start = () => {
        if (last) {
            setFrom(last.startTime);
            setTo(last.endTime);
            setDay(Math.min(last.dayOfWeek + 2, 6));
        }
        setOpen(true);
    };

    // El formulario se cierra enseguida. Si no se pudo, vuelve con lo que se había
    // cargado: corregir una hora no puede costar escribir todo de nuevo.
    const add = async () => {
        setOpen(false);
        if (!(await onAdd({ dayOfWeek: day, startTime: from, endTime: to }))) setOpen(true);
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap gap-2.5">
                {sorted.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1 h-11 pl-3.5 rounded-lg border border-input text-sm font-semibold">
                        {DAYS[s.dayOfWeek]}, {s.startTime} a {s.endTime}
                        <button
                            type="button"
                            disabled={s.id.startsWith(UNSAVED)}
                            onClick={() => onRemove(s)}
                            aria-label={`Sacar el ${DAYS[s.dayOfWeek].toLowerCase()}`}
                            className="h-11 w-11 inline-flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40"
                        >
                            <X size={15} />
                        </button>
                    </span>
                ))}
                {slots.length === 0 && previousText && (
                    <button type="button" onClick={onUsePrevious} disabled={copying} className={cn(miniButtonClass, "text-left py-2.5 leading-snug")}>{copying ? "Un momento…" : previousText}</button>
                )}
                {!open && (
                    <button type="button" onClick={start} className={miniButtonClass}><Plus size={15} aria-hidden="true" />Agregar un día</button>
                )}
            </div>

            {open && (
                <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 flex flex-wrap items-end gap-3">
                    <div className="flex flex-col gap-1.5 flex-[1_1_9.5rem]">
                        <label htmlFor={`${id}-dia`} className={labelClass}>Día</label>
                        <select id={`${id}-dia`} className={inputClass} value={day} onChange={(e) => setDay(Number(e.target.value))}>
                            {[1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{capitalize(DAYS[d])}</option>)}
                        </select>
                    </div>
                    <div className="flex flex-col gap-1.5 flex-[1_1_7rem]">
                        <label htmlFor={`${id}-desde`} className={labelClass}>Desde</label>
                        <input id={`${id}-desde`} type="time" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} />
                    </div>
                    <div className="flex flex-col gap-1.5 flex-[1_1_7rem]">
                        <label htmlFor={`${id}-hasta`} className={labelClass}>Hasta</label>
                        <input id={`${id}-hasta`} type="time" className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} />
                    </div>
                    <div className="flex gap-2">
                        <button type="button" className={miniButtonClass} onClick={() => setOpen(false)}>Cancelar</button>
                        <button
                            type="button"
                            disabled={!from || !to}
                            className={cn(miniButtonClass, "bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:border-primary")}
                            onClick={add}
                        >
                            Agregar
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
