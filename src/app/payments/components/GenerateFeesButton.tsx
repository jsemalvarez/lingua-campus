"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { instituteMonth } from "@/lib/dates";
import { cn, formatCurrency, getMonthName } from "@/lib/utils";
import { useCloseOnOutside } from "@/components/layout/useCloseOnOutside";
import { generateMonthlyFeesAction, generateYearlyEnrollmentFeesAction, countYearlyEnrollmentTargetsAction, previewMonthlyFeesAction } from "../billingActions";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";

interface MonthlyPreview {
    count: number;
    skipped: number;
    skippedDeleted: number;
    outOfPeriod: { students: number; courses: number };
}

type Mode = "MONTHLY" | "ENROLLMENT";

/** Lo que contestó el servidor, con el pedido que lo trajo. `data: null` es que no pudo contar. */
interface Answer {
    key: string;
    data: { mode: "MONTHLY"; preview: MonthlyPreview } | { mode: "ENROLLMENT"; reached: number } | null;
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

const fieldClass = "h-11 w-full rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary";
const labelClass = "flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-muted-foreground";
const goodText = "text-emerald-700 dark:text-emerald-400";
const warnText = "text-amber-700 dark:text-amber-400";

function alumnos(n: number): string {
    return `${n} ${n === 1 ? "alumno" : "alumnos"}`;
}

function cuotas(n: number): string {
    return `${n} ${n === 1 ? "cuota" : "cuotas"}`;
}

/** Los que la corrida deja afuera porque su curso no se dicta ese mes (FIN-16). */
function outOfPeriodText({ students, courses }: MonthlyPreview["outOfPeriod"], monthName: string): string {
    const deCursos = `${courses} ${courses === 1 ? "curso" : "cursos"}`;
    return `${alumnos(students)} de ${deCursos} ${students === 1 ? "queda" : "quedan"} afuera: su curso no se dicta en ${monthName}.`;
}

/**
 * «Generar cuotas»: el mes se elige adentro y el botón dice cuántas va a emitir (FEAT-39).
 *
 * El conteo va antes de apretar (FIN-14, FIN-16) y ocupa el lugar de la ventana de
 * confirmación que había: el que aprieta ya lo está leyendo. Por eso **sin conteo no se
 * emite**: mientras se calcula, o si falla, el botón queda frenado.
 */
export function GenerateFeesButton() {
    // Termina con la emisión, no con la página: una transición seguiría en curso hasta que
    // Finanzas vuelva a calcular todo, y el panel diría «Generando…» con las cuotas ya emitidas.
    const [generating, setGenerating] = useState(false);
    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState<Mode>("MONTHLY");

    const now = instituteMonth();
    const [month, setMonth] = useState(now.month);
    const [year, setYear] = useState(now.year);
    // Sólo los dígitos: así el importe se muestra con sus puntos, y un cero de más se ve.
    const [amountDigits, setAmountDigits] = useState("");
    const amount = Number(amountDigits);

    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelId = useId();

    const close = useCallback(() => {
        // El foco vuelve al botón en vez de perderse con el panel. Después de generar está en
        // el cuerpo de la página: el botón de adentro, al frenarse, lo suelta.
        const active = document.activeElement;
        if (active === document.body || document.getElementById(panelId)?.contains(active)) triggerRef.current?.focus();
        setOpen(false);
    }, [panelId]);
    useCloseOnOutside(rootRef, open, close);

    // La respuesta se guarda con el pedido que la trajo: la de otro mes, o la de antes de
    // generar, no vale para el que está elegido. Al abrir se vuelve a pedir.
    const [version, setVersion] = useState(0);
    const requestKey = mode === "MONTHLY" ? `M-${year}-${month}-${version}` : `E-${year}-${version}`;
    const [answer, setAnswer] = useState<Answer | null>(null);
    const loaded = answer?.key === requestKey ? answer : null;

    useEffect(() => {
        if (!open) return;

        let cancelled = false;
        const save = (data: Answer["data"]) => {
            if (!cancelled) setAnswer({ key: requestKey, data });
        };

        if (mode === "MONTHLY") {
            previewMonthlyFeesAction(month, year)
                .then((res) => save(res.success ? { mode, preview: res } : null))
                .catch(() => save(null));
        } else {
            countYearlyEnrollmentTargetsAction(year)
                .then((res) => save(res.success ? { mode, reached: res.reached ?? 0 } : null))
                .catch(() => save(null));
        }

        return () => { cancelled = true; };
    }, [open, mode, month, year, requestKey]);

    const preview = loaded?.data?.mode === "MONTHLY" ? loaded.data.preview : null;
    const reached = loaded?.data?.mode === "ENROLLMENT" ? loaded.data.reached : null;
    const failed = loaded !== null && loaded.data === null;

    const monthName = getMonthName(month).toLowerCase();
    const monthIndex = year * 12 + month;
    const currentIndex = now.year * 12 + now.month;

    const blocked = generating || (mode === "MONTHLY" ? !preview?.count : !reached || amount <= 0);

    const toggle = () => {
        if (open) return close();
        setVersion((v) => v + 1);
        setOpen(true);
    };

    const generateMonthly = async () => {
        const res = await generateMonthlyFeesAction(month, year);
        if (!res.success) return toast.error(res.error || "Error al generar cuotas");

        toast.success(res.count === 1
            ? `Se generó 1 cuota mensual de ${monthName} ${year}.`
            : `Se generaron ${res.count} cuotas mensuales de ${monthName} ${year}.`);
        // FIN-22: alumnos que ya tenían una cuota de ese mes sin curso
        // asociado. No se les generó nada, para no duplicarles la cuota.
        // Hay que mirarlos a mano: la cuota suelta es la buena, pero no
        // sabemos a qué inscripción corresponde.
        if (res.skipped && res.skipped > 0) {
            toast.warning(
                `${res.skipped} ${res.skipped === 1 ? "alumno quedó afuera" : "alumnos quedaron afuera"}: ya ${res.skipped === 1 ? "tenía" : "tenían"} una cuota de ${monthName} sin curso asociado. Revisalos en su ficha antes de volver a generar.`,
                { duration: 10000 }
            );
        }
        // FIN-29: el instituto ya les había borrado la cuota de ese mes,
        // y borrar es una decisión que regenerar no deshace. No hay nada
        // que revisar: es aviso, no advertencia. Sólo aparece al volver a
        // generar un mes, que es cuando alguien pudo haber borrado algo.
        if (res.skippedDeleted && res.skippedDeleted > 0) {
            toast.info(
                `${res.skippedDeleted} ${res.skippedDeleted === 1 ? "alumno no recibió" : "alumnos no recibieron"} la cuota de ${monthName} porque ya se ${res.skippedDeleted === 1 ? "le había eliminado" : "les había eliminado"}. Una cuota eliminada no se vuelve a generar.`,
                { duration: 10000 }
            );
        }
        close();
    };

    const generateEnrollment = async () => {
        const res = await generateYearlyEnrollmentFeesAction(year, amount);
        if (!res.success) return toast.error(res.error || "Error al generar matrículas");

        // El conteo es el alcance, no lo que se va a emitir: puede que todas la tengan.
        if (res.count === 0) toast.info(`Todas las inscripciones de ${year} ya tenían su matrícula.`);
        else toast.success(res.count === 1
            ? `Se generó 1 matrícula de ${year}.`
            : `Se generaron ${res.count} matrículas de ${year}.`);
        setAmountDigits("");
        close();
    };

    const generate = async () => {
        setGenerating(true);
        try {
            await (mode === "MONTHLY" ? generateMonthly() : generateEnrollment());
        } catch {
            toast.error("No hubo respuesta. Antes de volver a generar, fijate si ya se emitieron.");
        } finally {
            setGenerating(false);
            setVersion((v) => v + 1);
        }
    };

    return (
        // En el celular el panel se ubica contra el renglón del título, para ocupar todo el ancho.
        <div ref={rootRef} className="shrink-0 sm:relative">
            <button
                ref={triggerRef}
                type="button"
                onClick={toggle}
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
                Generar cuotas
                <ChevronDown size={16} aria-hidden className={cn("transition-transform", open && "rotate-180")} />
            </button>

            {open && (
                <div
                    id={panelId}
                    role="dialog"
                    aria-label="Generar cuotas"
                    className="absolute inset-x-0 top-full z-50 mt-2.5 flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 text-left shadow-2xl animate-in fade-in zoom-in-95 duration-200 sm:left-auto sm:w-[340px]"
                >
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                        {([["MONTHLY", "Cuota mensual"], ["ENROLLMENT", "Matrícula"]] as const).map(([id, label]) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={mode === id}
                                onClick={() => setMode(id)}
                                className={cn(
                                    "h-10 rounded-md text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-primary",
                                    mode === id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    <div className="grid grid-cols-[3fr_2fr] gap-3">
                        {mode === "MONTHLY" ? (
                            <label className={labelClass}>
                                Mes
                                <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={fieldClass}>
                                    {MONTHS.map((m) => <option key={m} value={m}>{getMonthName(m)}</option>)}
                                </select>
                            </label>
                        ) : (
                            <label className={labelClass}>
                                Valor de la matrícula
                                <input
                                    inputMode="numeric"
                                    autoComplete="off"
                                    placeholder="$ 0"
                                    value={amountDigits ? `$ ${formatCurrency(amount)}` : ""}
                                    onChange={(e) => setAmountDigits(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 9))}
                                    className={fieldClass}
                                />
                            </label>
                        )}
                        <label className={labelClass}>
                            Año
                            <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={fieldClass}>
                                {[now.year - 1, now.year, now.year + 1].map((y) => <option key={y} value={y}>{y}</option>)}
                            </select>
                        </label>
                    </div>

                    <div aria-live="polite" className="space-y-1.5 text-[13px] leading-snug text-muted-foreground">
                        {failed ? (
                            <p className={cn("font-semibold", warnText)}>
                                No se pudo contar lo que se va a emitir.{" "}
                                <button type="button" onClick={() => setVersion((v) => v + 1)} className="underline underline-offset-2">
                                    Probar de nuevo
                                </button>
                            </p>
                        ) : !loaded ? (
                            <p>Contando…</p>
                        ) : preview ? (
                            <>
                                {/* Un mes que no es el de hoy se avisa: la corrida de todos los
                                    días es la del mes en curso. */}
                                {monthIndex !== currentIndex && preview.count > 0 && (
                                    <p className={cn("font-semibold", warnText)}>
                                        {monthIndex < currentIndex
                                            ? `${getMonthName(month)} de ${year} ya pasó: se emite sólo a quien todavía no tiene la cuota.`
                                            : `${getMonthName(month)} de ${year} todavía no empezó.`}
                                    </p>
                                )}
                                <p className={cn("font-semibold", preview.count === 0 ? warnText : goodText)}>
                                    {preview.count === 0
                                        ? `No hay cuotas de ${monthName} de ${year} para emitir.`
                                        : `Va a emitir ${cuotas(preview.count)} de ${monthName}.`}
                                </p>
                                {preview.outOfPeriod.students > 0 && <p>{outOfPeriodText(preview.outOfPeriod, monthName)}</p>}
                                {preview.skippedDeleted > 0 && (
                                    <p>
                                        {alumnos(preview.skippedDeleted)} no la {preview.skippedDeleted === 1 ? "recibe porque se le" : "reciben porque se les"} eliminó.
                                    </p>
                                )}
                                {preview.skipped > 0 && (
                                    <p>
                                        {alumnos(preview.skipped)} ya {preview.skipped === 1 ? "tiene" : "tienen"} una cuota de {monthName} sin curso: revisalos en su ficha.
                                    </p>
                                )}
                            </>
                        ) : reached === 0 ? (
                            // FIN-14: sólo cuentan los cursos que empiezan en ese año; los cursos sin
                            // fecha entran únicamente en el año en curso.
                            <p className={cn("font-semibold", warnText)}>
                                {year === now.year
                                    ? `No hay inscripciones activas en ${year}, así que no hay a quién emitirle matrícula.`
                                    : `Todavía no hay cursos que empiecen en ${year}, así que no hay a quién emitirle matrícula. Armá los cursos ${year} e inscribí a los alumnos primero.`}
                            </p>
                        ) : (
                            <>
                                <p className={cn("font-semibold", goodText)}>
                                    Alcanza a {reached} {reached === 1 ? "inscripción" : "inscripciones"} de {year}. Se emite sólo a las que todavía no tienen su matrícula.
                                </p>
                                <p>Quien hace dos cursos recibe dos. Al que tiene precio propio se le emite ese.</p>
                            </>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={generate}
                        disabled={blocked}
                        className="h-11 w-full rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {generating ? "Generando…"
                            : mode === "ENROLLMENT" ? "Generar matrículas"
                            : preview?.count ? `Generar ${cuotas(preview.count)}`
                            : "Generar cuotas"}
                    </button>
                </div>
            )}
        </div>
    );
}
