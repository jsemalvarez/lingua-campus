"use client";

import { useTransition, useState, useEffect } from "react";
import { instituteMonth } from "@/lib/dates";
import { generateMonthlyFeesAction, generateYearlyEnrollmentFeesAction, countYearlyEnrollmentTargetsAction, previewMonthlyFeesAction } from "../billingActions";
import { Button } from "@/components/ui/Button";
import { Calculator, ChevronDown, Calendar, GraduationCap } from "lucide-react";
import { toast } from "sonner";

interface MonthlyPreview {
    count: number;
    skipped: number;
    skippedDeleted: number;
    outOfPeriod: { students: number; courses: number };
}

function alumnos(n: number): string {
    return `${n} ${n === 1 ? "alumno" : "alumnos"}`;
}

/** Los que la corrida deja afuera porque su curso no se dicta ese mes (FIN-16). */
function outOfPeriodText({ students, courses }: MonthlyPreview["outOfPeriod"], monthName: string): string {
    const deCursos = `${courses} ${courses === 1 ? "curso" : "cursos"}`;
    return `${alumnos(students)} de ${deCursos} ${students === 1 ? "queda" : "quedan"} afuera: su curso no se dicta en ${monthName.toLowerCase()}.`;
}

export function GenerateFeesButton() {
    const [isPending, startTransition] = useTransition();
    const [showOptions, setShowOptions] = useState(false);
    const [mode, setMode] = useState<"MONTHLY" | "ENROLLMENT">("MONTHLY");
    
    const now = instituteMonth();
    const [month, setMonth] = useState(now.month);
    const [year, setYear] = useState(now.year);
    const [enrollmentAmount, setEnrollmentAmount] = useState<number>(0);

    const months = [
        "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
        "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];

    // FIN-14: cuántas inscripciones alcanza el año elegido. Se pide antes de
    // apretar, no después, porque un botón que no hace nada se lee como una
    // falla del sistema. `null` es "todavía no sé": ni habilita ni explica.
    const [reachedEnrollments, setReachedEnrollments] = useState<number | null>(null);
    const isCurrentYear = year === now.year;

    useEffect(() => {
        if (mode !== "ENROLLMENT") return;

        let cancelled = false;
        setReachedEnrollments(null);

        countYearlyEnrollmentTargetsAction(year).then(res => {
            if (cancelled) return;
            setReachedEnrollments(res.success ? (res.reached ?? 0) : null);
        });

        return () => { cancelled = true; };
    }, [mode, year]);

    // Sólo frena cuando la respuesta llegó y dio cero. Mientras no se sabe, el
    // botón queda como estaba: la corrida filtra igual del lado del servidor.
    const noEnrollmentsForYear = mode === "ENROLLMENT" && reachedEnrollments === 0;

    // FIN-16: lo que va a hacer la corrida del mes elegido, antes de apretar.
    // Antes se apretaba a ciegas y el número llegaba con las cuotas ya emitidas.
    // `null` es "todavía no sé", como el alcance de la matrícula. La respuesta se
    // guarda con el pedido que la trajo: la de otro mes, o la de antes de generar,
    // no vale para el que está elegido.
    const [previewVersion, setPreviewVersion] = useState(0);
    const previewKey = `${year}-${month}-${previewVersion}`;
    const [loadedPreview, setLoadedPreview] = useState<{ key: string; data: MonthlyPreview | null } | null>(null);
    const preview = loadedPreview?.key === previewKey ? loadedPreview.data : null;

    useEffect(() => {
        if (mode !== "MONTHLY") return;

        let cancelled = false;
        previewMonthlyFeesAction(month, year).then(res => {
            if (cancelled) return;
            setLoadedPreview({ key: previewKey, data: res.success ? res : null });
        });

        return () => { cancelled = true; };
    }, [mode, month, year, previewKey]);

    const noFeesForMonth = mode === "MONTHLY" && preview?.count === 0;
    const monthIndex = year * 12 + month;
    const currentIndex = now.year * 12 + now.month;

    const handleGenerate = () => {
        if (mode === "MONTHLY") {
            const monthName = months[month - 1];
            if (noFeesForMonth) {
                toast.error(`No hay cuotas de ${monthName} ${year} para emitir.`);
                return;
            }

            const cuantas = preview
                ? `${preview.count} ${preview.count === 1 ? "cuota" : "cuotas"}`
                : "las cuotas";
            const afuera = preview && preview.outOfPeriod.students > 0
                ? ` ${outOfPeriodText(preview.outOfPeriod, monthName)}`
                : "";
            if (!confirm(`¿Generar ${cuantas} de ${monthName} ${year}?${afuera}`)) return;

            startTransition(async () => {
                const res = await generateMonthlyFeesAction(month, year);
                setPreviewVersion(v => v + 1);
                if (res.success) {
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
                    setShowOptions(false);
                } else {
                    toast.error(res.error || "Error al generar cuotas");
                }
            });
        } else {
            if (enrollmentAmount <= 0) {
                toast.error("Debes ingresar un monto base válido para las matrículas.");
                return;
            }
            if (noEnrollmentsForYear) {
                toast.error(`No hay inscripciones de ${year} a las que emitirles matrícula.`);
                return;
            }

            const alcance = reachedEnrollments !== null
                ? `${reachedEnrollments} ${reachedEnrollments === 1 ? "inscripción" : "inscripciones"} de ${year}`
                : `las inscripciones de ${year}`;
            if (!confirm(`¿Generar masivamente las Matrículas Anuales ${year} por un valor de $${enrollmentAmount}? Alcanza a ${alcance}, y sólo se emite a las que todavía no tienen la suya. El alumno inscripto en dos cursos recibirá dos matrículas.`)) return;

            startTransition(async () => {
                const res = await generateYearlyEnrollmentFeesAction(year, enrollmentAmount);
                if (res.success) {
                    toast.success(`Se generaron ${res.count} matrículas anuales para ${year}.`);
                    setShowOptions(false);
                } else {
                    toast.error(res.error || "Error al generar matrículas");
                }
            });
        }
    };

    return (
        <div className="relative inline-flex flex-col items-end">
            <div className="flex items-center gap-1">
                <Button 
                    onClick={() => setShowOptions(!showOptions)}
                    variant="outline"
                    className="flex items-center gap-2 border-emerald-500/30 text-emerald-600 hover:bg-emerald-50 h-10 px-3 rounded-r-none border-r-0"
                    title="Configurar mes/año"
                >
                    <Calendar size={16} />
                    <span className="text-xs font-bold">{months[month-1]} {year}</span>
                    <ChevronDown size={14} className={`transition-transform ${showOptions ? 'rotate-180' : ''}`} />
                </Button>
                
                <Button
                    onClick={handleGenerate}
                    disabled={isPending || noEnrollmentsForYear || noFeesForMonth}
                    title={noEnrollmentsForYear
                        ? (isCurrentYear
                            ? `No hay inscripciones activas en ${year}.`
                            : `Todavía no hay cursos que empiecen en ${year}.`)
                        : noFeesForMonth
                            ? `No hay cuotas de ${months[month - 1]} ${year} para emitir.`
                            : undefined}
                    className={`flex items-center gap-2 text-white h-10 px-4 rounded-l-none shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${mode === "MONTHLY" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-blue-600 hover:bg-blue-700"}`}
                >
                    {isPending ? (
                        "Generando..."
                    ) : (
                        <>
                            <Calculator size={16} />
                            Generar {mode === "MONTHLY" ? "Cuotas" : "Matrículas"}
                        </>
                    )}
                </Button>
            </div>

            {showOptions && (
                <div className="absolute top-full mt-2 right-0 z-50 bg-card border border-border/60 shadow-xl rounded-2xl p-4 w-72 animate-in fade-in zoom-in-95 duration-200">
                    <div className="flex gap-2 mb-4 bg-muted/50 p-1 rounded-lg">
                        <button 
                            className={`flex-1 text-[10px] font-bold uppercase tracking-wider py-1.5 rounded-md transition-colors ${mode === "MONTHLY" ? "bg-background shadow-sm text-emerald-600" : "text-muted-foreground hover:text-foreground"}`}
                            onClick={() => setMode("MONTHLY")}
                        >
                            Mensual
                        </button>
                        <button 
                            className={`flex-1 text-[10px] font-bold uppercase tracking-wider py-1.5 rounded-md transition-colors ${mode === "ENROLLMENT" ? "bg-background shadow-sm text-blue-600" : "text-muted-foreground hover:text-foreground"}`}
                            onClick={() => setMode("ENROLLMENT")}
                        >
                            Matrícula
                        </button>
                    </div>

                    <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">
                        {mode === "MONTHLY" ? "Seleccionar Período" : "Configurar Matrícula Anual"}
                    </h4>
                    
                    <div className="grid grid-cols-2 gap-3 mb-3">
                        {mode === "MONTHLY" && (
                            <div className="space-y-1">
                                <label className="text-[9px] font-bold text-muted-foreground uppercase">Mes</label>
                                <select 
                                    value={month} 
                                    onChange={(e) => setMonth(parseInt(e.target.value))}
                                    className="w-full bg-muted/40 border border-border/40 rounded-lg px-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-emerald-500/30"
                                >
                                    {months.map((m, i) => (
                                        <option key={i+1} value={i+1}>{m}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                        <div className={`space-y-1 ${mode === "ENROLLMENT" ? "col-span-2" : ""}`}>
                            <label className="text-[9px] font-bold text-muted-foreground uppercase">Año</label>
                            <select 
                                value={year} 
                                onChange={(e) => setYear(parseInt(e.target.value))}
                                className={`w-full bg-muted/40 border border-border/40 rounded-lg px-2 py-1.5 text-xs outline-none focus:ring-1 ${mode === "MONTHLY" ? "focus:ring-emerald-500/30" : "focus:ring-blue-500/30"}`}
                            >
                                {[now.year - 1, now.year, now.year + 1].map(y => (
                                    <option key={y} value={y}>{y}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* FIN-16: qué va a hacer la corrida, antes de apretar. Un mes que
                        no es el de hoy se avisa: la corrida de todos los días es la
                        del mes en curso. */}
                    {mode === "MONTHLY" && (
                        <div className="space-y-1.5 text-[10px] leading-tight animate-in fade-in">
                            {monthIndex !== currentIndex && (
                                <p className="font-semibold text-amber-600">
                                    {monthIndex < currentIndex
                                        ? `${months[month - 1]} de ${year} ya pasó: se emite sólo a quien todavía no tiene la cuota.`
                                        : `${months[month - 1]} de ${year} todavía no empezó.`}
                                </p>
                            )}
                            {preview === null ? (
                                <p className="text-muted-foreground">
                                    Calculando {months[month - 1].toLowerCase()} de {year}…
                                </p>
                            ) : (
                                <>
                                    <p className={`font-semibold ${preview.count === 0 ? "text-amber-600" : "text-emerald-600"}`}>
                                        {preview.count === 0
                                            ? `No hay cuotas de ${months[month - 1].toLowerCase()} para emitir.`
                                            : `Va a emitir ${preview.count} ${preview.count === 1 ? "cuota" : "cuotas"}.`}
                                    </p>
                                    {preview.outOfPeriod.students > 0 && (
                                        <p className="text-muted-foreground">
                                            {outOfPeriodText(preview.outOfPeriod, months[month - 1])}
                                        </p>
                                    )}
                                    {preview.skippedDeleted > 0 && (
                                        <p className="text-muted-foreground">
                                            {alumnos(preview.skippedDeleted)} no la {preview.skippedDeleted === 1 ? "recibe porque se le" : "reciben porque se les"} eliminó.
                                        </p>
                                    )}
                                    {preview.skipped > 0 && (
                                        <p className="text-muted-foreground">
                                            {alumnos(preview.skipped)} ya {preview.skipped === 1 ? "tiene" : "tienen"} una cuota de {months[month - 1].toLowerCase()} sin curso: revisalos en su ficha.
                                        </p>
                                    )}
                                </>
                            )}
                        </div>
                    )}

                    {mode === "ENROLLMENT" && (
                        <div className="space-y-1 animate-in fade-in">
                            <label className="text-[9px] font-bold text-muted-foreground uppercase">Valor Base de la Matrícula ($)</label>
                            <input 
                                type="number" 
                                min="1"
                                placeholder="Ej: 15000"
                                value={enrollmentAmount || ""}
                                onChange={(e) => setEnrollmentAmount(parseFloat(e.target.value))}
                                className="w-full bg-background border border-border/40 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500/30 shadow-sm"
                            />
                            <p className="text-[10px] text-muted-foreground mt-1.5 leading-tight">
                                Se generará una matrícula por <b>cada inscripción activa</b> que aún no tenga la suya en el año seleccionado. El alumno que cursa dos materias recibe dos matrículas; si tiene precio propio de matrícula, se usa ese en lugar de este monto.
                            </p>

                            {/* FIN-14: el alcance del año lectivo, antes de apretar. Sólo
                                cuentan los cursos que empiezan en ese año; los cursos sin
                                fecha entran únicamente en el año en curso. */}
                            {reachedEnrollments === null ? (
                                <p className="text-[10px] text-muted-foreground mt-2 leading-tight">
                                    Calculando el alcance de {year}…
                                </p>
                            ) : reachedEnrollments === 0 ? (
                                <p className="text-[10px] font-semibold text-amber-600 mt-2 leading-tight">
                                    {isCurrentYear
                                        ? `No hay inscripciones activas en ${year}, así que no hay a quién emitirle matrícula.`
                                        : `Todavía no hay cursos que empiecen en ${year}, así que no hay a quién emitirle matrícula. Armá los cursos ${year} e inscribí a los alumnos primero.`}
                                </p>
                            ) : (
                                <p className="text-[10px] font-semibold text-blue-600 mt-2 leading-tight">
                                    Alcanza a {reachedEnrollments} {reachedEnrollments === 1 ? "inscripción" : "inscripciones"} de {year}. De esas, se emite sólo a las que todavía no tienen su matrícula.
                                </p>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
