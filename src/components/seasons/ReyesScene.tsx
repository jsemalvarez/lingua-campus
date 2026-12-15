"use client";

import { useId } from "react";
import { GOLD, GREEN, RED } from "./shapes";

/** Uno de los Reyes en su camello (caja: 50 × 44); cambian la manta y la túnica. */
function King({ x, y, scale, blanket, robe }: { x: number; y: number; scale: number; blanket: string; robe: string }) {
    const ink = "#1b1c4f";
    return (
        <g transform={`translate(${x} ${y}) scale(${scale})`}>
            <path d="M2.6 24 Q0 28 0.6 32" fill="none" stroke={ink} strokeWidth={1.4} strokeLinecap="round" />
            <path d="M2 30 C1 23 5 19 10 19 C12 12 17 10 20 15 C23 10 29 10 31 17 C32 21 35 22 38 19 L43 9 C44 7 47 7 48 9 L49.5 11 L46.5 12 L43.5 24 C42.6 28 40 30 36.5 30.5 L36 44 L33.2 44 L32.4 31 L29.8 31 L29.4 44 L26.6 44 L26 31 L13 31 L12.4 44 L9.6 44 L9.2 31 L6.6 31 L6 44 L3.2 44 L3.4 31.5 C2.6 31 2 30.6 2 30 Z" fill={ink} />
            <rect x={11.4} y={12.4} width={6.2} height={6.2} rx={0.8} fill={blanket} />
            <path d="M14.5 12.4 V18.6 M11.4 15.5 H17.6" stroke="#ffffff" strokeWidth={1} opacity={0.85} />
            <path d="M21.2 17.6 L25.4 6.8 L29.6 17.6 Z" fill={robe} />
            <circle cx={25.4} cy={5.2} r={2.6} fill={ink} />
            <path d="M23 3.2 L23.3 -0.2 L24.4 1.3 L25.4 -0.8 L26.4 1.3 L27.5 -0.2 L27.8 3.2 Z" fill={GOLD} />
        </g>
    );
}

/** Las estrellas del cielo de Reyes: las que tienen demora titilan. */
const SKY: [number, number, number, number?][] = [
    [42.43, 30, 1.4, 0], [101.83, 18, 1], [159.11, 44, 1.4], [226.99, 22, 1, 0.9],
    [277.91, 52, 1.4], [337.31, 16, 1], [394.59, 40, 1.4, 1.8], [31.82, 78, 1.4],
    [127.29, 84, 1, 2.7], [265.18, 92, 1.4],
];

/**
 * Reyes: los tres en camello, siguiendo la estrella por las dunas. Es el
 * «Lugar libre» de Reyes: va en el banner del alumno y en el saludo del tutor.
 * Lleva su propio cielo, así que sirve sobre fondo claro u oscuro.
 */
export function ReyesScene({ width = 380, className = "block rounded-2xl border border-white/10 shadow-2xl" }: { width?: number; className?: string }) {
    const night = `reyes-noche-${useId().replace(/:/g, "")}`;
    return (
        <svg role="img" aria-label="Los tres Reyes en camello, siguiendo la estrella por las dunas" width={width} height={Math.round((width * 170) / 560)} viewBox="0 0 560 170" className={className}>
            <defs>
                <linearGradient id={night} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#17184a" />
                    <stop offset="1" stopColor="#2e3192" />
                </linearGradient>
            </defs>
            <rect width={560} height={170} fill={`url(#${night})`} />
            {SKY.map(([cx, cy, rad, delay]) => (
                <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={rad} fill="#ffffff" opacity={0.7}
                    className={delay === undefined ? undefined : "season-glow"}
                    style={delay === undefined ? undefined : { animationDelay: `${delay}s` }} />
            ))}
            <path d="M458 46 Q400 68 330 72" fill="none" stroke={GOLD} strokeWidth={2} strokeLinecap="round" strokeDasharray="0.5 7" opacity={0.6} />
            <circle className="season-glow" cx={470} cy={38} r={24} fill={GOLD} />
            <path d="M470 14 L470 62 M446 38 L494 38" stroke={GOLD} strokeWidth={1.2} strokeLinecap="round" opacity={0.55} />
            <polygon points="470,25 473.17,33.63 482.36,33.98 475.14,39.67 477.64,48.52 470,43.4 462.36,48.52 464.86,39.67 457.64,33.98 466.83,33.63" fill={GOLD} />
            <circle cx={466.5} cy={35} r={1.8} fill="#ffffff" opacity={0.85} />
            <path d="M0 124 Q110 98 240 118 T560 108 V170 H0 Z" fill="#b7844a" />
            <path d="M0 150 Q150 128 300 146 T560 140 V170 H0 Z" fill="#d4a15f" />
            <King x={78} y={105.52} scale={0.92} blanket={RED} robe={GREEN} />
            <King x={184} y={100.32} scale={0.97} blanket={GREEN} robe={RED} />
            <King x={292} y={101} scale={1} blanket={GOLD} robe="#0ea5e9" />
        </svg>
    );
}
