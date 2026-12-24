"use client";

import { useState, useTransition } from "react";
import { finishCourseAction, reopenCourseAction } from "../actions";
import { Button } from "@/components/ui/Button";
import { CheckCircle2, AlertTriangle, RotateCcw, X } from "lucide-react";
import { useRouter } from "next/navigation";

interface CourseCycleButtonProps {
    /** Finalizar el curso, o reabrirlo si se finalizó por error (FIN-37). */
    mode: "finish" | "reopen";
    courseId: string;
    courseName: string;
    /** Los alumnos que cambian: los activos al finalizar, los finalizados al reabrir. */
    studentCount: number;
}

function alumnos(n: number, singular: string, plural: string): string {
    return n === 1 ? `su alumno ${singular}` : `sus ${n} alumnos ${plural}`;
}

/**
 * Lo que dice la confirmación es lo que pasa, sin asustar (FIN-37): antes
 * preguntaba sólo «¿Finalizar curso …?», y no decía que se podía deshacer.
 */
function confirmText(mode: "finish" | "reopen", courseName: string, n: number): string {
    if (mode === "finish") {
        const quienes = n > 0 ? `${alumnos(n, "pasa", "pasan")} a «Finalizado», ` : "";
        return `Finalizar ${courseName}: ${quienes}el curso deja de emitir cuotas y la asistencia y las notas quedan de sólo lectura. Si fue un error, Dirección lo puede reabrir.`;
    }
    const quienes = n > 0
        ? `${alumnos(n, "vuelve", "vuelven")} a estar cursando y, si el curso se dicta este mes, se les emite la cuota si no la tienen.`
        : "vuelve a estar activo.";
    return `Reabrir ${courseName}: ${quienes}`;
}

export function CourseCycleButton({ mode, courseId, courseName, studentCount }: CourseCycleButtonProps) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const [showConfirm, setShowConfirm] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const finishing = mode === "finish";

    const handleConfirm = () => {
        setError(null);
        startTransition(async () => {
            const result = finishing
                ? await finishCourseAction(courseId)
                : await reopenCourseAction(courseId);
            if (result.success) {
                // Dentro de la transición: la confirmación sigue en «Procesando…» hasta que
                // la página muestra el cambio. Cerrada antes, volvía el botón de recién.
                startTransition(() => {
                    setShowConfirm(false);
                    router.refresh();
                });
            } else {
                setError(result.error || (finishing ? "No se pudo finalizar el curso" : "No se pudo reabrir el curso"));
            }
        });
    };

    if (showConfirm) {
        return (
            <div className="flex flex-col gap-3 p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-xl animate-in fade-in zoom-in-95 duration-200 max-w-md">
                <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
                    <AlertTriangle size={20} className="shrink-0 mt-0.5" />
                    <p className="text-sm font-medium leading-relaxed">{confirmText(mode, courseName, studentCount)}</p>
                </div>
                {error && <p className="text-sm font-semibold text-red-600 dark:text-red-400">{error}</p>}
                <div className="flex items-center justify-end gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-9 px-3 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded-lg"
                        onClick={() => { setShowConfirm(false); setError(null); }}
                        disabled={isPending}
                    >
                        <X size={16} className="mr-1" /> Cancelar
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-9 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg shadow-sm"
                        onClick={handleConfirm}
                        disabled={isPending}
                    >
                        {isPending ? "Procesando..." : finishing ? "Sí, finalizar" : "Sí, reabrir"}
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <Button
            onClick={() => setShowConfirm(true)}
            className={finishing
                ? "bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-2 rounded-xl shadow-lg shadow-emerald-600/20 transition-all hover:scale-105 active:scale-95 flex items-center gap-2"
                : "bg-background hover:bg-muted text-foreground border border-border font-bold px-6 py-2 rounded-xl transition-all active:scale-95 flex items-center gap-2"}
        >
            {finishing ? <CheckCircle2 size={18} /> : <RotateCcw size={18} />}
            {finishing ? "Finalizar Curso" : "Reabrir curso"}
        </Button>
    );
}
