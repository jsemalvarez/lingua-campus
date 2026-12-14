"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Season } from "@/lib/seasons";
import { useSeason } from "./useSeason";

/**
 * Espacio «Junto al nombre», el octavo: lo que cuelga del borde de arriba de la
 * barra, al lado del nombre del instituto, en todas las pantallas y para todos.
 *
 * En el celular no entra al lado del nombre (entre la primera palabra y el
 * primer ícono quedan 3 px, medido a 375 de ancho), así que ahí va una sola
 * pieza colgando sobre la esquina de la letra del logo. Lo eligió él el
 * 13/12/2026; el diseño está en el tablero «Junto al nombre» del lienzo.
 *
 * Nada de esto recibe clics, y no se mece si el sistema pide menos movimiento.
 */

const r = (n: number) => Math.round(n * 100) / 100;

interface Bauble {
    /** Dónde cuelga, en el ancho del dibujo. */
    x: number;
    /** El largo del hilo, desde el borde de la barra. */
    len: number;
    /** El radio de la pelotita. */
    radius: number;
    color: string;
    /** Cuánto tarda en ir y volver, y desde qué punto arranca. */
    dur: number;
    delay: number;
    /** La franja blanca ondulada de la roja. */
    band?: boolean;
}

/** Una pelotita de Navidad colgada de un hilo que baja desde y = 0. */
function BaubleShape({ x, len, radius, color, dur, delay, band }: Bauble) {
    const cy = len + 3.4 + radius;
    const hx = x - radius * 0.38;
    const hy = cy - radius * 0.36;
    return (
        <g
            className="season-swing"
            style={{ transformOrigin: `${x}px 0px`, animationDuration: `${dur}s`, animationDelay: `${delay}s` }}
        >
            <path d={`M${x} 0 L${x} ${r(len + 0.5)}`} fill="none" stroke="currentColor" strokeWidth={1} opacity={0.7} />
            <rect x={r(x - 2.6)} y={len} width={5.2} height={3.8} rx={1} fill="#d19a00" />
            <circle cx={x} cy={r(cy)} r={radius} fill={color} />
            {band && (
                <path
                    d={`M${r(x - radius)} ${r(cy)} Q${r(x - radius / 2)} ${r(cy - 2.4)} ${x} ${r(cy)} T${r(x + radius)} ${r(cy)}`}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={1.3}
                    opacity={0.85}
                />
            )}
            <ellipse
                cx={r(hx)}
                cy={r(hy)}
                rx={r(radius * 0.2)}
                ry={r(radius * 0.34)}
                transform={`rotate(35 ${r(hx)} ${r(hy)})`}
                fill="#ffffff"
                opacity={0.55}
            />
        </g>
    );
}

const GREEN = "#38b397";
const RED = "#e5484d";
const GOLD = "#f5b301";

/**
 * Lo de cada temporada: `name`, el dibujo que va al lado del nombre (desde la
 * tablet), con su ancho; `corner`, la pieza sola de la esquina del logo (en el
 * celular), en una caja de 20 × 28 que cuelga desde x = 8.
 */
const DECO: Partial<Record<Season, { width: number; name: ReactNode; corner: ReactNode }>> = {
    // Tres pelotitas con hilos de distinto largo: verde, roja con su franja y dorada.
    CHRISTMAS: {
        width: 56,
        name: (
            <>
                <BaubleShape x={8} len={14} radius={6.8} color={GREEN} dur={3.4} delay={0} />
                <BaubleShape x={27} len={24} radius={8.6} color={RED} dur={4.1} delay={-1.2} band />
                <BaubleShape x={46} len={12} radius={6.2} color={GOLD} dur={3.7} delay={-2.3} />
            </>
        ),
        corner: <BaubleShape x={8} len={6} radius={5.8} color={RED} dur={3.8} delay={0} band />,
    },
};

/** El color de los hilos: el mismo gris que el alambre de la guirnalda. */
const WIRE = "text-[#4d4d4d] dark:text-zinc-400";

/**
 * Al lado del nombre. Ocupa el alto del logo (32 px) y el dibujo arranca 16 px
 * más arriba, en el borde de la barra (64 px de alto desde `sm`).
 */
export function SeasonNameDeco({ className }: { className?: string }) {
    const season = useSeason();
    const deco = season ? DECO[season] : undefined;
    if (!deco) return null;
    return (
        <span aria-hidden="true" className={cn("relative h-8 ml-1 shrink-0", className)} style={{ width: deco.width }}>
            <svg
                width={deco.width}
                height={48}
                viewBox={`0 0 ${deco.width} 48`}
                className={cn("pointer-events-none absolute left-0 -top-4 overflow-visible", WIRE)}
            >
                {deco.name}
            </svg>
        </span>
    );
}

/**
 * Sobre la esquina de arriba a la derecha del logo, colgando del borde de la
 * barra. Va adentro del cuadrado del logo (que tiene que ser `relative`): en el
 * celular mide 28 px y está a 14 del borde; desde `sm`, 32 y a 16.
 */
export function SeasonLogoDeco({ className }: { className?: string }) {
    const season = useSeason();
    const deco = season ? DECO[season] : undefined;
    if (!deco) return null;
    return (
        <svg
            aria-hidden="true"
            width={20}
            height={28}
            viewBox="0 0 20 28"
            className={cn(
                "pointer-events-none absolute left-[17px] -top-[14px] sm:left-[21px] sm:-top-4 overflow-visible",
                WIRE,
                className,
            )}
        >
            {deco.corner}
        </svg>
    );
}
