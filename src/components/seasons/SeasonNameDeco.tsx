"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Season } from "@/lib/seasons";
import { useSeason } from "./useSeason";
import { BunnyHead, Butterfly, GhostShape, LEAF_COLORS, PlaneLeaf, Snowflake } from "./pieces";
import { GOLD, GOLD_EDGE, GREEN, RED, SKY, round as r, starPoints } from "./shapes";

/**
 * Espacio «Junto al nombre», el octavo: lo que va al lado del nombre del
 * instituto, en todas las pantallas y para todos. En Navidad y en Reyes cuelga del
 * borde de arriba de la barra; en las demás es una sola pieza, quieta y a la altura
 * del nombre (lo pidió él el 15/12/2026, al ver el sol de Verano).
 *
 * En el celular no entra al lado del nombre (entre la primera palabra y el
 * primer ícono quedan 3 px, medido a 375 de ancho), así que ahí va una sola
 * pieza sobre la esquina de la letra del logo. Lo eligió él el
 * 13/12/2026; el diseño está en el tablero «Junto al nombre» del lienzo.
 *
 * Nada de esto recibe clics, y no se mece si el sistema pide menos movimiento.
 */

/** Cómo se mece cada pieza: cuánto tarda en ir y volver, y desde qué punto arranca. */
interface Swing {
    dur: number;
    delay: number;
}

/** La pieza se mece desde el punto de donde cuelga, (x, 0). */
const swingStyle = (x: number, { dur, delay }: Swing) => ({
    transformOrigin: `${x}px 0px`,
    animationDuration: `${dur}s`,
    animationDelay: `${delay}s`,
});

interface Bauble extends Swing {
    /** Dónde cuelga, en el ancho del dibujo. */
    x: number;
    /** El largo del hilo, desde el borde de la barra. */
    len: number;
    /** El radio de la pelotita. */
    radius: number;
    color: string;
    /** La franja blanca ondulada de la roja. */
    band?: boolean;
}

/** Una pelotita de Navidad colgada de un hilo que baja desde y = 0. */
function BaubleShape({ x, len, radius, color, band, ...swing }: Bauble) {
    const cy = len + 3.4 + radius;
    const hx = x - radius * 0.38;
    const hy = cy - radius * 0.36;
    return (
        <g className="season-swing" style={swingStyle(x, swing)}>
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

interface Star extends Swing {
    x: number;
    len: number;
    /** El radio de las puntas. */
    outer: number;
}

/** Una estrella de Reyes, con su brillo, colgada de un hilo que baja desde y = 0. */
function StarShape({ x, len, outer, ...swing }: Star) {
    const cy = len + outer * 0.95;
    return (
        <g className="season-swing" style={swingStyle(x, swing)}>
            <path d={`M${x} 0 L${x} ${r(len + 1)}`} fill="none" stroke="currentColor" strokeWidth={1} opacity={0.7} />
            <circle className="season-glow" cx={x} cy={r(cy)} r={r(outer * 1.5)} fill={GOLD} />
            <polygon points={starPoints(x, cy, outer, outer * 0.43)} fill={GOLD} stroke={GOLD_EDGE} strokeWidth={0.8} strokeLinejoin="round" />
            <circle cx={r(x - outer * 0.25)} cy={r(cy - outer * 0.2)} r={r(outer * 0.16)} fill="#ffffff" opacity={0.8} />
        </g>
    );
}

/** Una pieza quieta: dónde tiene el centro y cuánto mide del centro al borde. */
interface Still {
    x: number;
    y: number;
    radius: number;
}

/** El sol de Verano: no cuelga ni se mece; sólo brilla despacio. */
function SunShape({ x, y, radius }: Still) {
    const rays = Array.from({ length: 8 }, (_, i) => {
        const angle = (i * Math.PI) / 4 + Math.PI / 8;
        const at = (k: number) => `${r(x + Math.cos(angle) * radius * k)} ${r(y + Math.sin(angle) * radius * k)}`;
        return `M${at(0.7)} L${at(1)}`;
    });
    return (
        <>
            <circle className="season-glow" cx={x} cy={y} r={r(radius * 1.45)} fill={GOLD} />
            <path d={rays.join(" ")} fill="none" stroke={GOLD} strokeWidth={r(radius * 0.17)} strokeLinecap="round" />
            <circle cx={x} cy={y} r={r(radius * 0.55)} fill={GOLD} stroke={GOLD_EDGE} strokeWidth={0.8} />
            <circle cx={r(x - radius * 0.2)} cy={r(y - radius * 0.2)} r={r(radius * 0.14)} fill="#ffffff" opacity={0.8} />
        </>
    );
}

/** El conejito de Pascuas: las orejas para arriba, así que la cabeza va un poco más abajo. */
function BunnyShape({ x, y, radius }: Still) {
    return (
        <g transform={`translate(${x} ${r(y + radius * 0.36)}) scale(${r(radius / 11.6)})`}>
            <BunnyHead line="#94a3b8" w={1.1} />
        </g>
    );
}

function LeafShape({ x, y, radius }: Still) {
    return (
        <g transform={`translate(${x} ${r(y - radius * 0.04)}) rotate(16) scale(${r(radius / 10.8)})`}>
            <PlaneLeaf {...LEAF_COLORS[0]} w={1.2} />
        </g>
    );
}

/** El copo de Invierno, que brilla despacio. */
function FlakeShape({ x, y, radius }: Still) {
    return (
        <>
            <circle className="season-glow" cx={x} cy={y} r={r(radius * 1.35)} fill="#7dd3fc" />
            <Snowflake x={x} y={y} radius={radius} color={SKY} w={r(radius * 0.17)} />
        </>
    );
}

function ButterflyShape({ x, y, radius }: Still) {
    return (
        <g transform={`translate(${x} ${r(y + radius * 0.06)}) rotate(10) scale(${r(radius / 18)})`}>
            <Butterfly top="#ec4899" bottom={GOLD} />
        </g>
    );
}

/** El fantasmita de Halloween, que brilla despacio. */
function LittleGhost({ x, y, radius }: Still) {
    return (
        <>
            <circle className="season-glow" cx={x} cy={y} r={r(radius * 1.35)} fill="#a78bfa" />
            <g transform={`translate(${x} ${y}) rotate(6) scale(${r(radius / 11.4)})`}>
                <GhostShape w={1.2} />
            </g>
        </>
    );
}

/** Dónde va la pieza quieta: al lado del nombre, que va centrado en y = 32, y en la esquina del logo. */
const BY_NAME: Still = { x: 16, y: 32, radius: 11 };
const ON_CORNER: Still = { x: 10, y: 17, radius: 7.6 };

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
    // Las dos estrellas que guían a los Reyes, una grande y una chica, y un destello.
    EPIPHANY: {
        width: 56,
        name: (
            <>
                <StarShape x={12} len={14} outer={9} dur={4.2} delay={0} />
                <StarShape x={33} len={8} outer={5.5} dur={3.5} delay={-1.6} />
                <path
                    className="season-glow"
                    d="M44 22 L44 30 M40 26 L48 26"
                    stroke={GOLD}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    style={{ animationDelay: "-0.9s" }}
                />
            </>
        ),
        corner: <StarShape x={8} len={6} outer={6.8} dur={4} delay={0} />,
    },
    SUMMER: { width: 32, name: <SunShape {...BY_NAME} />, corner: <SunShape {...ON_CORNER} /> },
    EASTER: { width: 32, name: <BunnyShape {...BY_NAME} />, corner: <BunnyShape {...ON_CORNER} /> },
    AUTUMN: { width: 32, name: <LeafShape {...BY_NAME} />, corner: <LeafShape {...ON_CORNER} /> },
    WINTER: { width: 32, name: <FlakeShape {...BY_NAME} />, corner: <FlakeShape {...ON_CORNER} /> },
    SPRING: { width: 32, name: <ButterflyShape {...BY_NAME} />, corner: <ButterflyShape {...ON_CORNER} /> },
    HALLOWEEN: { width: 32, name: <LittleGhost {...BY_NAME} />, corner: <LittleGhost {...ON_CORNER} /> },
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
 * Sobre la esquina de arriba a la derecha del logo. El dibujo arranca en el borde
 * de la barra, de donde cuelga lo que cuelga. Va adentro del cuadrado del logo (que tiene que ser `relative`): en el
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
