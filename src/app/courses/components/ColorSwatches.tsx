"use client";

import { cn } from "@/lib/utils";

const COLORS = [
    { name: "Rojo", value: "#ef4444" },
    { name: "Naranja", value: "#f97316" },
    { name: "Ámbar", value: "#f59e0b" },
    { name: "Verde", value: "#22c55e" },
    { name: "Turquesa", value: "#14b8a6" },
    { name: "Azul", value: "#3b82f6" },
    { name: "Índigo", value: "#6366f1" },
    { name: "Violeta", value: "#a855f7" },
    { name: "Rosa", value: "#ec4899" },
];

/** El color del curso. Si el que tiene no es de los nueve —los de antes salían de una paleta más grande—, se suma. */
export function ColorSwatches({ value, onChange, labelId }: { value: string; onChange: (color: string) => void; labelId: string }) {
    const options = COLORS.some((c) => c.value === value.toLowerCase()) ? COLORS : [{ name: "El actual", value }, ...COLORS];

    return (
        <div role="group" aria-labelledby={labelId} className="flex flex-wrap -ml-1.5">
            {options.map((c) => {
                const on = c.value.toLowerCase() === value.toLowerCase();
                return (
                    <button
                        key={c.value}
                        type="button"
                        aria-label={c.name}
                        aria-pressed={on}
                        title={c.name}
                        onClick={() => onChange(c.value)}
                        className="h-11 w-11 flex items-center justify-center rounded-xl focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <span
                            className={cn("h-7 w-7 rounded-lg transition-transform", on ? "outline-2 outline-offset-3 outline-foreground" : "hover:scale-110")}
                            style={{ backgroundColor: c.value }}
                        />
                    </button>
                );
            })}
        </div>
    );
}
