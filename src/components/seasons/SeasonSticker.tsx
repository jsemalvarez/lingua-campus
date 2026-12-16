"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Season } from "@/lib/seasons";
import { useSeason } from "./useSeason";
import { BeachUmbrella } from "./BeachUmbrella";
import { Egg, LEAF_COLORS, Line, Petals, PlaneLeaf } from "./pieces";
import { CORAL, GOLD, GREEN, RED } from "./shapes";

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
    // La sombrilla de playa, clavada en un montoncito de arena.
    SUMMER: (
        <>
            <path d="M7.5 33.6 Q18 27.4 28.5 33.6 Z" fill={GOLD} stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
            <g transform="translate(17 16.4) rotate(-12) scale(1.12)">
                <BeachUmbrella strokeWidth={1.45} />
            </g>
        </>
    ),
    EASTER: <Egg color="#f472b6" />,
    // Un libro abierto, con una hoja seca de señalador.
    AUTUMN: (
        <>
            <path
                d="M18 16.4 C14.4 13.8 9.4 13.2 4 14.4 V30.6 C9.4 29.4 14.4 30 18 32.6 C21.6 30 26.6 29.4 32 30.6 V14.4 C26.6 13.2 21.6 13.8 18 16.4 Z"
                fill="#fffdf5"
                stroke="currentColor"
                strokeWidth={1.7}
                strokeLinejoin="round"
            />
            <Line d="M18 16.4 V32.6" w={1.7} />
            <Line d="M7.6 19 C10 18.7 12.4 18.9 14.6 19.8 M7.6 23.4 C10 23.1 12.4 23.3 14.6 24.2 M21.4 24.2 C23.6 23.3 26 23.1 28.4 23.4" w={1.2} opacity={0.45} />
            <g transform="translate(23.4 10.2) rotate(24) scale(0.86)">
                <PlaneLeaf {...LEAF_COLORS[0]} w={1.3} />
            </g>
        </>
    ),
    // Una taza de chocolate caliente, con malvaviscos.
    WINTER: (
        <>
            <Line d="M13.4 10.4 C11.2 8 15.2 6.2 13.2 3.4 M19.4 10.4 C17.2 8 21.2 6.2 19.2 3.4" w={1.7} opacity={0.7} />
            <Line d="M25.4 17.4 H27.6 A4.3 4.3 0 0 1 27.6 26 H25" w={1.8} />
            <path d="M6.8 14 H25.6 V26 A6 6 0 0 1 19.6 32 H12.8 A6 6 0 0 1 6.8 26 Z" fill={RED} stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" />
            <rect x={9.4} y={11.4} width={6} height={4.8} rx={1.6} fill="#ffffff" stroke="currentColor" strokeWidth={1.2} />
            <rect x={16.6} y={11.8} width={5.8} height={4.6} rx={1.6} fill="#ffffff" stroke="currentColor" strokeWidth={1.2} />
            <path d="M16.2 27.4 C10.6 23.6 12.2 18.8 16.2 21.4 C20.2 18.8 21.8 23.6 16.2 27.4 Z" fill="#ffffff" />
        </>
    ),
    SPRING: (
        <>
            <Line d="M18 22 Q18.5 30 15.5 34" color="#16a34a" w={2} />
            <path d="M17 29 C12.5 26.8 9 28.6 8.5 31.4 C12 32.6 15.4 31.6 17 29 Z" fill="#22c55e" />
            <Petals x={18} y={15} radius={6.5} color="#f472b6" center="#fde68a" />
        </>
    ),
    // Una calabaza que sonríe.
    HALLOWEEN: (
        <>
            <Line d="M18 10 C18 7.5 19 5.5 21 4.2" color="#15803d" w={2.6} />
            <ellipse cx={18} cy={21} rx={14} ry={11} fill={CORAL} />
            <Line d="M18 10 C12.5 12 12.5 30 18 32 M18 10 C23.5 12 23.5 30 18 32" color="#c2410c" w={1.3} opacity={0.55} />
            <path d="M10.5 19 L14.5 19 L12.5 15.5 Z M21.5 19 L25.5 19 L23.5 15.5 Z M11 23 Q18 29.5 25 23 Q21.5 25.2 18 24.8 Q14.5 25.2 11 23 Z" fill="#7c2d12" />
        </>
    ),
};

/** El color del borde: el azul del campus, salvo en Verano, que va en ámbar, y en Otoño, en marrón. */
const OUTLINE = "text-[#2e3192] dark:text-indigo-300";
const OUTLINES: Partial<Record<Season, string>> = {
    SUMMER: "text-[#a16207] dark:text-amber-300",
    AUTUMN: "text-[#7c2d12] dark:text-orange-300",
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
            className={cn("shrink-0", OUTLINES[season] ?? OUTLINE, className)}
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
