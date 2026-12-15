"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Season } from "@/lib/seasons";
import { useSeason } from "./useSeason";
import { GOLD, GREEN, RED } from "./shapes";

/** Una copa chica: el borde en el origen y el pie 27,5 más abajo. */
function Glass({ x, y, rotate }: { x: number; y: number; rotate: number }) {
    return (
        <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
            <path d="M-3.9 3.6 L3.9 3.6 C3.7 9.6 2.6 14.3 0 15.9 C-2.6 14.3 -3.7 9.6 -3.9 3.6 Z" fill="#f5b301" />
            <circle cx={-1.2} cy={8.4} r={0.85} fill="#ffffff" />
            <circle cx={1.3} cy={11.6} r={0.7} fill="#ffffff" />
            <path d="M-4.5 0 L4.5 0 C4.5 9 3 15 0 17 C-3 15 -4.5 9 -4.5 0 Z" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" />
            <path d="M0 17 L0 26.4 M-4.3 27.6 Q0 25.9 4.3 27.6" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" />
        </g>
    );
}

/** El dibujito de cada temporada, en una caja de 36 × 36. */
const DRAWINGS: Partial<Record<Season, ReactNode>> = {
    // Las dos copas del brindis chocando, con su destello.
    CHRISTMAS: (
        <>
            <Glass x={13.6} y={7} rotate={16} />
            <Glass x={22.4} y={7} rotate={-16} />
            <path d="M18 5 L18 1.2 M14.9 5.5 L13 2.6 M21.1 5.5 L23 2.6" fill="none" stroke="#f5b301" strokeWidth={1.7} strokeLinecap="round" />
        </>
    ),
    // La corona de los Reyes, dorada, con sus tres piedras.
    EPIPHANY: (
        <>
            <path
                d="M7.5 25 L5.6 12.2 L12.2 17.4 L18 8.6 L23.8 17.4 L30.4 12.2 L28.5 25 Z"
                fill={GOLD}
                stroke="currentColor"
                strokeWidth={1.7}
                strokeLinejoin="round"
            />
            <rect x={7} y={25} width={22} height={4.6} rx={1.3} fill={GOLD} stroke="currentColor" strokeWidth={1.7} />
            <circle cx={5.6} cy={10.6} r={1.7} fill={GOLD} stroke="currentColor" strokeWidth={1.4} />
            <circle cx={18} cy={6.8} r={1.9} fill={GOLD} stroke="currentColor" strokeWidth={1.4} />
            <circle cx={30.4} cy={10.6} r={1.7} fill={GOLD} stroke="currentColor" strokeWidth={1.4} />
            <circle cx={12.5} cy={27.3} r={1.2} fill={GREEN} />
            <circle cx={18} cy={27.3} r={1.4} fill={RED} />
            <circle cx={23.5} cy={27.3} r={1.2} fill={GREEN} />
            <path d="M11.4 21.6 L13.2 20.2" stroke="#ffffff" strokeWidth={1.2} strokeLinecap="round" opacity={0.8} />
        </>
    ),
};

/** El dibujito de la temporada que se pide, o nada si no tiene. */
export function SeasonDrawing({ season, size = 34, className }: { season: Season; size?: number; className?: string }) {
    const drawing = DRAWINGS[season];
    if (!drawing) return null;
    return (
        <svg
            aria-hidden="true"
            width={size}
            height={size}
            viewBox="0 0 36 36"
            className={cn("shrink-0 text-[#2e3192] dark:text-indigo-300", className)}
        >
            {drawing}
        </svg>
    );
}

/**
 * El dibujito junto al título de las páginas de trabajo: el mismo en todas,
 * mientras la temporada esté prendida. Sin temporada no ocupa lugar.
 */
export function SeasonSticker({ size = 34, className }: { size?: number; className?: string }) {
    const season = useSeason();
    if (!season) return null;
    return <SeasonDrawing season={season} size={size} className={cn("inline-block align-middle", className)} />;
}

/**
 * El título de una página de trabajo con el dibujito de la temporada pegado a la
 * última palabra: si no entra en el renglón, bajan juntos y el dibujito nunca
 * queda solo. Sin temporada prendida, es el texto tal cual.
 */
export function SeasonTitle({ text }: { text: string }) {
    const season = useSeason();
    if (!season) return <>{text}</>;
    const cut = text.lastIndexOf(" ") + 1;
    return (
        <>
            {text.slice(0, cut)}
            <span className="whitespace-nowrap">
                {text.slice(cut)}
                <SeasonSticker className="ml-2" />
            </span>
        </>
    );
}
