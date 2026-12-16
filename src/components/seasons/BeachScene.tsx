"use client";

import { useId } from "react";
import { CORAL, GOLD, RED, SKY, round as r } from "./shapes";
import { BeachUmbrella } from "./BeachUmbrella";

/** El azul de la noche que llega: el faro, las rocas, las gaviotas y el fondo del mar. */
const DUSK = "#1e1b4b";
/** El borde de lo que está en la arena. */
const SHADE = "#7c2d12";

/** Las primeras estrellas: las que tienen demora titilan. */
const STARS: [number, number, number, number?][] = [
    [38, 18, 1.2, 0], [86, 34, 0.9], [148, 12, 1.2, 1.3], [262, 20, 0.9], [210, 8, 1.1, 2.1],
];

/** El reflejo del sol en el agua: la altura de cada raya y su largo. */
const GLINTS = [[118, 52], [126, 40], [134, 28], [142, 18], [151, 10], [161, 6]];

const WAVES = [[24, 128], [64, 146], [300, 156], [470, 136], [500, 158]];

function Gull({ x, y, scale }: { x: number; y: number; scale: number }) {
    const wing = `q${r(5 * scale)} ${r(-5 * scale)} ${r(10 * scale)} 0`;
    return (
        <path
            d={`M${x} ${y} ${wing} ${wing}`}
            fill="none"
            stroke={DUSK}
            strokeWidth={r(1.8 * Math.max(scale, 0.8))}
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    );
}

/** La pelota de playa, con centro en (x, y). */
function Ball({ x, y }: { x: number; y: number }) {
    return (
        <g transform={`translate(${x} ${y})`}>
            <circle r={7.4} fill="#ffffff" />
            <path d="M0 0 L-7.4 0 A7.4 7.4 0 0 1 0 -7.4 Z" fill={RED} />
            <path d="M0 0 L7.4 0 A7.4 7.4 0 0 1 0 7.4 Z" fill={SKY} />
            <path d="M0 0 L0 7.4 A7.4 7.4 0 0 1 -7.4 0 Z" fill={GOLD} />
            <circle r={7.4} fill="none" stroke={SHADE} strokeWidth={0.9} />
            <circle cx={-2.6} cy={-2.8} r={1.3} fill="#ffffff" opacity={0.7} />
        </g>
    );
}

/**
 * Verano: la playa al atardecer, con la sombrilla, el sol que se esconde en el
 * mar y un faro a lo lejos. Va en el pie del login. Tiene la misma forma que la
 * escena de Reyes (560 × 170) y también lleva su propio cielo, así que sirve sobre
 * fondo claro u oscuro.
 */
export function BeachScene({ width = 380, className = "block rounded-2xl border border-white/10 shadow-2xl" }: { width?: number; className?: string }) {
    const id = useId().replace(/:/g, "");
    const sky = `verano-cielo-${id}`;
    const sea = `verano-mar-${id}`;
    return (
        <svg role="img" aria-label="La playa al atardecer: la sombrilla, el sol que se esconde en el mar y el faro" width={width} height={Math.round((width * 170) / 560)} viewBox="0 0 560 170" className={className}>
            <defs>
                <linearGradient id={sky} x1="0" y1="0" x2="0" y2="110" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#312e81" />
                    <stop offset="0.5" stopColor="#be185d" />
                    <stop offset="0.82" stopColor={CORAL} />
                    <stop offset="1" stopColor="#fbbf24" />
                </linearGradient>
                <linearGradient id={sea} x1="0" y1="110" x2="0" y2="170" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#9a3412" />
                    <stop offset="1" stopColor={DUSK} />
                </linearGradient>
            </defs>

            <rect width={560} height={110} fill={`url(#${sky})`} />
            {STARS.map(([cx, cy, rad, delay]) => (
                <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={rad} fill="#ffffff" opacity={0.75}
                    className={delay === undefined ? undefined : "season-glow"}
                    style={delay === undefined ? undefined : { animationDelay: `${delay}s` }} />
            ))}
            <circle className="season-glow" cx={392} cy={110} r={52} fill="#fde68a" />
            <circle cx={392} cy={110} r={30} fill="#fef3c7" />
            <Gull x={196} y={44} scale={1} />
            <Gull x={228} y={30} scale={0.7} />
            <Gull x={292} y={54} scale={0.8} />

            {/* El faro en silueta, con la luz prendida. El mar y las rocas le tapan el pie. */}
            <path className="season-glow" d="M520 59 L430 44 L430 74 Z" fill="#fde68a" style={{ animationDelay: "0.6s" }} />
            <path d="M514 104 L516.4 63 L523.6 63 L526 104 Z" fill={DUSK} />
            <rect x={515.2} y={54.4} width={9.6} height={8.8} rx={1} fill="#fde68a" />
            <path d="M513.4 55 L520 48.6 L526.6 55 Z" fill={DUSK} />
            <path d="M512.6 63.4 L527.4 63.4" stroke={DUSK} strokeWidth={2} strokeLinecap="round" />

            <rect y={110} width={560} height={60} fill={`url(#${sea})`} />
            {GLINTS.map(([y, w]) => (
                <path key={y} d={`M${392 - w / 2} ${y} L${392 + w / 2} ${y}`} stroke="#fde68a" strokeWidth={2.2} strokeLinecap="round" opacity={r(0.85 - (y - 118) * 0.012)} />
            ))}
            {WAVES.map(([x, y]) => (
                <path key={`${x}-${y}`} d={`M${x} ${y} q6 -3.5 12 0 t12 0`} fill="none" stroke="#fdba74" strokeWidth={1.4} strokeLinecap="round" opacity={0.45} />
            ))}
            <path d="M458 118 Q474 101 498 104 Q522 97 546 102 Q556 104 560 107 V124 Q522 119 458 118 Z" fill={DUSK} />

            {/* La arena, con la sombrilla y la pelota. */}
            <path d="M0 124 Q74 113 152 122 Q232 131 284 170 H0 Z" fill="#e8b26a" />
            <path d="M0 152 Q92 139 192 153 Q216 159 230 170 H0 Z" fill="#d4954f" />
            <ellipse cx={128} cy={147} rx={34} ry={4.5} fill={SHADE} opacity={0.22} />
            <Ball x={186} y={141} />
            <g transform="translate(106 94) rotate(-14) scale(3.3)" className="text-[#431407]">
                <BeachUmbrella strokeWidth={0.55} light="#fff7ed" />
            </g>
        </svg>
    );
}
