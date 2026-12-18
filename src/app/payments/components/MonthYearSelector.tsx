'use client';

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { instituteMonth } from "@/lib/dates";

interface MonthYearSelectorProps {
    currentMonth: number;
    currentYear: number;
}

export function MonthYearSelector({ currentMonth, currentYear }: MonthYearSelectorProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();

    const months = [
        "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
        "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];

    const years: number[] = [];
    const activeYear = instituteMonth().year;
    // Permitir seleccionar desde 2 años anteriores hasta 1 año futuro
    for (let y = activeYear - 2; y <= activeYear + 1; y++) {
        years.push(y);
    }

    const handleChange = (newMonth: number, newYear: number) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set("month", newMonth.toString());
        params.set("year", newYear.toString());
        // Resetear la paginación al cambiar de mes para evitar desbordamientos
        params.delete("page"); 
        router.push(`${pathname}?${params.toString()}`);
    };

    const option = "bg-white dark:bg-zinc-900 text-foreground font-semibold font-sans";
    const select = "h-9 bg-transparent text-sm font-semibold font-sans focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md cursor-pointer text-foreground pr-1";

    return (
        <div className="flex items-center gap-2.5 text-sm font-semibold">
            <span className="text-muted-foreground whitespace-nowrap">Métricas de</span>
            <div className="flex items-center gap-2 bg-white dark:bg-zinc-900 border border-border/60 rounded-xl px-3 shadow-sm">
                <select
                    aria-label="Mes de las métricas"
                    value={currentMonth}
                    onChange={(e) => handleChange(parseInt(e.target.value, 10), currentYear)}
                    className={select}
                >
                    {months.map((m, idx) => (
                        <option key={idx} value={idx + 1} className={option}>
                            {m}
                        </option>
                    ))}
                </select>
                <span aria-hidden className="text-border">|</span>
                <select
                    aria-label="Año de las métricas"
                    value={currentYear}
                    onChange={(e) => handleChange(currentMonth, parseInt(e.target.value, 10))}
                    className={select}
                >
                    {years.map((y) => (
                        <option key={y} value={y} className={option}>
                            {y}
                        </option>
                    ))}
                </select>
            </div>
        </div>
    );
}
