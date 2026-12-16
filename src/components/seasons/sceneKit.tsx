"use client";

import { useId, type ReactNode } from "react";

/**
 * Lo que comparten las escenas apaisadas (560 × 170) de las temáticas: el marco y
 * las cosas que aparecen en más de una. Van en el pie del login y llevan su propio
 * cielo, así que sirven sobre fondo claro u oscuro.
 */

export interface SceneProps {
    width?: number;
    className?: string;
}

/** Un id para los degradés que no se pisa entre dos escenas de la misma página. */
export function useSvgId(): string {
    return useId().replace(/[^\w-]/g, "");
}

/** El marco de la escena. `label` es lo que escucha quien no la ve. */
export function SceneFrame({ label, width = 380, className = "block rounded-2xl border border-white/10 shadow-2xl", children }: SceneProps & { label: string; children: ReactNode }) {
    return (
        <svg role="img" aria-label={label} width={width} height={Math.round((width * 170) / 560)} viewBox="0 0 560 170" className={className}>
            {children}
        </svg>
    );
}

/** Un degradé de arriba hacia abajo, entre `y1` e `y2`: cada parada es [dónde, color]. */
export function VerticalGradient({ id, y1, y2, stops }: { id: string; y1: number; y2: number; stops: [number, string][] }) {
    return (
        <linearGradient id={id} x1="0" y1={y1} x2="0" y2={y2} gradientUnits="userSpaceOnUse">
            {stops.map(([offset, color]) => (
                <stop key={offset} offset={offset} stopColor={color} />
            ))}
        </linearGradient>
    );
}

/** El resplandor de una luz: se apaga hacia el borde y respira despacio. */
export function Halo({ x, y, radius, color, delay = 0 }: { x: number; y: number; radius: number; color: string; delay?: number }) {
    const id = `halo-${useSvgId()}`;
    return (
        <>
            <radialGradient id={id}>
                <stop offset="0.25" stopColor={color} />
                <stop offset="1" stopColor={color} stopOpacity={0} />
            </radialGradient>
            <circle className="season-halo" cx={x} cy={y} r={radius} fill={`url(#${id})`} style={{ animationDelay: `${delay}s` }} />
        </>
    );
}

export function Cloud({ x, y, scale, color, opacity }: { x: number; y: number; scale: number; color: string; opacity: number }) {
    return (
        <g transform={`translate(${x} ${y}) scale(${scale})`} fill={color} opacity={opacity}>
            <ellipse rx={26} ry={8} />
            <circle cx={-9} cy={-5} r={8} />
            <circle cx={4} cy={-8} r={10.5} />
            <circle cx={15} cy={-3} r={7} />
        </g>
    );
}

/** Las estrellas del cielo: las que tienen demora titilan. */
export function Stars({ at }: { at: [x: number, y: number, radius: number, delay?: number][] }) {
    return (
        <>
            {at.map(([x, y, radius, delay]) => (
                <circle
                    key={`${x}-${y}`}
                    cx={x}
                    cy={y}
                    r={radius}
                    fill="#ffffff"
                    opacity={delay === undefined ? 0.7 : undefined}
                    className={delay === undefined ? undefined : "season-glow"}
                    style={delay === undefined ? undefined : { animationDelay: `${delay}s` }}
                />
            ))}
        </>
    );
}

/** Algo que cae despacio (una hoja, un pétalo, un copo) alrededor de (x, y). */
export function Falling({ x, y, seconds, delay, children }: { x: number; y: number; seconds: number; delay: number; children: ReactNode }) {
    return (
        <g transform={`translate(${x} ${y})`}>
            <g className="season-fall" style={{ animationDuration: `${seconds}s`, animationDelay: `${delay}s` }}>
                {children}
            </g>
        </g>
    );
}
