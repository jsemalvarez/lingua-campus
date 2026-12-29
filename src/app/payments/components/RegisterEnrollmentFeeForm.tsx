"use client";

import { useTransition, useState, useRef } from "react";
import { instituteMonth } from "@/lib/dates";
import { generateStandaloneEnrollmentFeeAction, getStudentEnrollmentFeesAction } from "../actions";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { submitForm } from "@/lib/submitForm";
import { CheckCircle, AlertCircle, Calendar } from "lucide-react";
import { EntitySearch } from "./EntitySearch";

interface StudentInfo {
    id: string;
    name: string;
}

/** Una matrícula que el alumno ya tiene. Sin `course` es la anticipada: todavía no fue a ninguno. */
interface OwnedFee {
    id: string;
    year: number;
    course: string | null;
    amount: number;
    owed: number;
}

interface RegisterEnrollmentFeeFormProps {
    students: StudentInfo[];
}

export function RegisterEnrollmentFeeForm({ students }: RegisterEnrollmentFeeFormProps) {
    const [isPending, startTransition] = useTransition();
    const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
    const [errorMsg, setErrorMsg] = useState("");
    const [selectedStudent, setSelectedStudent] = useState<StudentInfo | null>(null);

    const { year: currentYear, month: currentMonth } = instituteMonth();
    const nextYear = currentYear + 1;
    // En noviembre y diciembre la matrícula anticipada es casi siempre la del año que
    // viene: con el año en curso elegido, salía una matrícula del año equivocado (FIN-38).
    const defaultYear = currentMonth >= 11 ? nextYear : currentYear;
    const [year, setYear] = useState(defaultYear);

    // Las que ya tiene. Publicar un curso las emite, así que casi todos la tienen por su
    // curso, y desde acá se les emitía otra sin que nadie lo notara (FIN-41).
    const [owned, setOwned] = useState<OwnedFee[]>([]);
    const [isReading, setIsReading] = useState(false);
    const [forAnotherCourse, setForAnotherCourse] = useState(false);
    const lastRead = useRef(0);

    const selectStudent = async (student: StudentInfo | null) => {
        const read = ++lastRead.current;
        setSelectedStudent(student);
        setOwned([]);
        setForAnotherCourse(false);
        setIsReading(!!student);
        if (!student) return;
        setStatus("idle");
        const res = await getStudentEnrollmentFeesAction(student.id);
        // La de un alumno elegido antes puede llegar después: no pisa a la nueva.
        if (read !== lastRead.current) return;
        if (res.success) {
            setOwned(res.fees);
        } else {
            setStatus("error");
            setErrorMsg(res.error);
        }
        setIsReading(false);
    };

    const ownedThisYear = owned.filter((f) => f.year === year);
    // Con una sin curso alcanza hasta que se sepa cuál es: no se suma otra.
    const hasLoose = ownedThisYear.some((f) => !f.course);
    const isBlocked = isReading || hasLoose || (ownedThisYear.length > 0 && !forAnotherCourse);

    const handleSubmit = async (formData: FormData) => {
        setStatus("idle");

        if (!selectedStudent) {
            setStatus("error");
            setErrorMsg("Debes seleccionar un alumno");
            return;
        }

        if (forAnotherCourse) formData.set("anotherCourse", "1");

        startTransition(async () => {
            const result = await generateStandaloneEnrollmentFeeAction(formData);
            if (result.success) {
                setStatus("success");
                selectStudent(null);
                setYear(defaultYear);
                const formEl = document.getElementById("enrollment-fee-form") as HTMLFormElement;
                if (formEl) formEl.reset();
                setTimeout(() => {
                    setStatus("idle");
                }, 2000);
            } else {
                setStatus("error");
                setErrorMsg(result.error ?? "No se pudo generar la matrícula");
            }
        });
    };

    return (
        <form id="enrollment-fee-form" onSubmit={(e) => submitForm(e, handleSubmit)} className="space-y-4">
            <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-800/50 mb-2">
                <p className="text-[11px] text-blue-700 dark:text-blue-300 leading-relaxed italic">
                    Utiliza este formulario para cobrar matrículas de forma anticipada (ej: inscripciones para el próximo año) sin necesidad de que el curso esté creado.
                </p>
            </div>

            <div className="space-y-1.5">
                <EntitySearch 
                    entities={students}
                    selectedEntity={selectedStudent}
                    onSelect={(s) => selectStudent(s as StudentInfo | null)}
                    placeholder="Buscar alumno..."
                    label="Alumno"
                    name="studentId"
                    colorTheme="emerald"
                />
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label className="text-sm font-semibold">Año Académico</label>
                    <select
                        name="year"
                        required
                        value={year}
                        onChange={(e) => {
                            setYear(Number(e.target.value));
                            setForAnotherCourse(false);
                        }}
                        className="w-full px-4 py-2 rounded-lg border border-input bg-background/50 text-sm outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                        <option value={currentYear}>{currentYear} (Actual)</option>
                        <option value={nextYear}>{nextYear} (Próximo)</option>
                    </select>
                </div>
                <div className="space-y-1.5">
                    <label className="text-sm font-semibold">Monto Total ($)</label>
                    <input
                        type="number"
                        name="amount"
                        min="1"
                        step="0.01"
                        required
                        placeholder="Ej: 45000"
                        className="w-full px-4 py-2 rounded-lg border border-input bg-background/50 text-sm outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                </div>
            </div>

            {ownedThisYear.length > 0 && (
                <div role="status" className="p-4 rounded-xl border border-amber-300/70 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-950/30 space-y-2 animate-in fade-in">
                    <p className="text-sm font-bold text-amber-900 dark:text-amber-200">Ya tiene la matrícula {year}</p>
                    <ul className="space-y-0.5 text-sm text-foreground/80">
                        {ownedThisYear.map((f) => (
                            <li key={f.id}>
                                {f.course ?? "Sin curso"} · ${formatCurrency(f.amount)} · {f.owed > 0.005 ? `debe $${formatCurrency(f.owed)}` : "pagada"}
                            </li>
                        ))}
                    </ul>
                    {hasLoose ? (
                        <p className="text-xs text-foreground/70">Se usa sola cuando lo inscribas en el curso.</p>
                    ) : (
                        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
                            <input
                                type="checkbox"
                                checked={forAnotherCourse}
                                onChange={(e) => setForAnotherCourse(e.target.checked)}
                                className="h-4 w-4 accent-emerald-700"
                            />
                            Es para un segundo curso
                        </label>
                    )}
                </div>
            )}

            {status === "success" && (
                <div className="flex items-center gap-2 p-3 mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-sm font-medium animate-in">
                    <CheckCircle size={16} /> Matrícula generada. Ya puede ser cobrada en la pestaña de "Cuotas".
                </div>
            )}

            {status === "error" && (
                <div className="flex items-center gap-2 p-3 mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-sm font-medium animate-in">
                    <AlertCircle size={16} /> {errorMsg}
                </div>
            )}

            <Button
                type="submit"
                className="w-full font-bold mt-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={isPending || isBlocked}
            >
                {isPending ? "Generando..." : "Generar Deuda de Matrícula (+)"}
            </Button>
        </form>
    );
}
