"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * El historial de pagos de las familias, de a páginas (FIN-39). Los pagos ya vienen
 * todos con la pantalla: cambiar de página no vuelve a pedir nada.
 *
 * Antes se cortaba en los primeros y no había cómo llegar al resto, ni a sus recibos.
 */
export function usePages<T>(items: T[], pageSize: number) {
    const [wanted, setWanted] = useState(1);
    const listTop = useRef<HTMLHeadingElement>(null);

    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const page = Math.min(wanted, totalPages);

    const goTo = (next: number) => {
        setWanted(next);
        // Los botones están debajo del último renglón: si el comienzo de la lista quedó
        // fuera de la pantalla, la página nueva se leería desde el final.
        const top = listTop.current;
        if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: "start" });
    };

    return { visible: items.slice((page - 1) * pageSize, page * pageSize), page, totalPages, goTo, listTop };
}

const buttonClass = "flex items-center gap-1 min-h-11 px-2.5 rounded-xl text-xs font-bold border border-border bg-card disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted transition-colors";

/** «Anterior · Página 1 de 5 · Siguiente». Con una sola página no aparece. */
export function PaymentPager({ page, totalPages, goTo }: { page: number; totalPages: number; goTo: (page: number) => void }) {
    if (totalPages <= 1) return null;

    return (
        <nav aria-label="Páginas del historial de pagos" className="flex items-center justify-between gap-2">
            <button type="button" disabled={page <= 1} onClick={() => goTo(page - 1)} className={buttonClass}>
                <ChevronLeft size={14} className="max-[359px]:hidden" /> Anterior
            </button>
            <span aria-live="polite" className="text-[11px] sm:text-xs text-muted-foreground font-medium whitespace-nowrap">
                Página {page} de {totalPages}
            </span>
            <button type="button" disabled={page >= totalPages} onClick={() => goTo(page + 1)} className={buttonClass}>
                Siguiente <ChevronRight size={14} className="max-[359px]:hidden" />
            </button>
        </nav>
    );
}
