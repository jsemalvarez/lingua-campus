"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ColorSwatches } from "../components/ColorSwatches";
import { createDraftCourseAction } from "../draftActions";
import { hintClass, inputClass, labelClass } from "../components/formStyles";

/**
 * «+ Curso»: un grupo desde cero (FEAT-40). Pide lo mínimo y nace en borrador; los
 * días, el docente y la cuota se completan en su pantalla, que es adonde lleva.
 */
export function NewDraftForm({ levels }: { levels: string[] }) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState("");
    const [level, setLevel] = useState("");
    const [name, setName] = useState("");
    const [renamed, setRenamed] = useState(false);
    const [color, setColor] = useState("#3b82f6");

    const pickLevel = (value: string) => {
        setLevel(value);
        // El nombre arranca siendo el nivel, hasta que alguien lo cambia a mano.
        if (!renamed) setName(value);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        startTransition(async () => {
            const res = await createDraftCourseAction({ name, level, color });
            if (!res.success) {
                setError(res.error);
                return;
            }
            router.push(`/courses/${res.courseId}`);
        });
    };

    return (
        <form onSubmit={submit} className="flex flex-col gap-6">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-3">
                <BookOpen size={24} style={{ color }} aria-hidden="true" />
                Crear Nuevo Curso
            </h1>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="n-nivel" className={labelClass}>Nivel</label>
                    <select id="n-nivel" required className={inputClass} value={level} onChange={(e) => pickLevel(e.target.value)}>
                        <option value="" disabled>Elegí el nivel</option>
                        {levels.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                    {levels.length === 0 && (
                        <p className={hintClass}>Todavía no hay niveles. <Link href="/courses/levels" className="font-semibold text-primary hover:underline">Cargá el primero</Link>.</p>
                    )}
                </div>
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="n-nombre" className={labelClass}>Nombre del curso</label>
                    <input
                        id="n-nombre"
                        required
                        className={inputClass}
                        value={name}
                        onChange={(e) => { setName(e.target.value); setRenamed(e.target.value.trim() !== ""); }}
                    />
                </div>
            </div>

            <div className="flex flex-col gap-1.5">
                <span id="l-color" className={labelClass}>Color</span>
                <ColorSwatches value={color} onChange={setColor} labelId="l-color" />
            </div>

            {error && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}

            <div className="pt-5 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-sm leading-relaxed text-muted-foreground flex-1">
                    Queda en borrador. Los días, el docente y la cuota los definís después.
                </p>
                <div className="flex flex-col-reverse sm:flex-row gap-2.5">
                    <Link href="/courses" className="inline-flex items-center justify-center h-11 px-5 rounded-md border border-input text-sm font-bold hover:bg-muted/50 transition-colors">Cancelar</Link>
                    <Button type="submit" disabled={isPending} className="h-11 px-5 premium-gradient border-none font-bold">
                        {isPending ? "Creando…" : "Crear el borrador"}
                    </Button>
                </div>
            </div>
        </form>
    );
}
