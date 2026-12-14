"use client";

import { useId, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import type { Season } from "@/lib/seasons";
import { Burst, Cheers } from "./SeasonFireworks";
import { GOLD, GREEN, RED } from "./shapes";

/**
 * Lo de temporada del banner del alumno, que es siempre oscuro (los colores van
 * fijos, no cambian con el tema):
 * - la «Frase del alumno» (espacio 5): una frase de la fecha en inglés con su
 *   traducción, en lugar de «Inspiración de hoy»;
 * - el «Lugar libre» (espacio 4): un dibujo en lugar de la tarjeta «LEARNING».
 * El saludo (espacio 2) sale de `SEASON_HELLO`.
 */

/** La frase del día: el rótulo, la frase en inglés y su traducción. */
export const SEASON_PHRASE: Partial<Record<Season, { label: string; en: string; es: string }>> = {
    CHRISTMAS: {
        label: "Para las fiestas",
        en: "Merry Christmas and a Happy New Year!",
        es: "¡Feliz Navidad y feliz año nuevo!",
    },
    EPIPHANY: {
        label: "Para Reyes",
        en: "Happy Three Kings' Day!",
        es: "¡Felices Reyes!",
    },
};

/** La caja de la frase, en el mismo lugar y con la misma forma que la de todos los días. */
export function SeasonPhrase({ season }: { season: Season }) {
    const phrase = SEASON_PHRASE[season];
    if (!phrase) return null;
    return (
        <div className="mt-6 p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm max-w-md flex gap-3 items-start">
            <Sparkles className="text-primary h-5 w-5 shrink-0 mt-0.5" aria-hidden />
            <div className="space-y-1">
                <span className="text-[9px] font-black uppercase tracking-[0.15em] text-primary/90">{phrase.label}</span>
                <p lang="en" className="text-slate-200 text-sm md:text-base font-semibold leading-relaxed italic">
                    “{phrase.en}”
                </p>
                <p className="text-slate-400 text-[13px]">{phrase.es}</p>
            </div>
        </div>
    );
}

/** Las fiestas: fuegos artificiales y el brindis, sobre el azul del banner. */
function ChristmasArt() {
    return (
        <svg aria-hidden="true" width={340} height={250} viewBox="0 0 340 250" className="block">
            <Burst cx={82} cy={70} rad={54} color="#5fd3b5" delay={0} />
            <Burst cx={250} cy={56} rad={40} color="#fcd34d" delay={0.9} />
            <Burst cx={300} cy={170} rad={30} color="#8b8ef0" delay={1.8} />
            <Burst cx={40} cy={182} rad={24} color="#fb923c" delay={2.5} />
            <Burst cx={174} cy={26} rad={20} color="#7dd3fc" delay={1.4} />
            {[[150, 92], [214, 140], [24, 112], [318, 104], [120, 228], [286, 232]].map(([cx, cy]) => (
                <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={1.6} fill="#ffffff" opacity={0.55} />
            ))}
            <g transform="translate(108 104)" className="text-slate-200">
                <Cheers drink="#fcd34d" bubble="#fff7d6" spark="#fcd34d" />
            </g>
        </svg>
    );
}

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

/** Reyes: los tres en camello, siguiendo la estrella por las dunas. */
function ReyesArt() {
    const night = `reyes-noche-${useId().replace(/:/g, "")}`;
    return (
        <svg role="img" aria-label="Los tres Reyes en camello, siguiendo la estrella por las dunas" width={380} height={115} viewBox="0 0 560 170" className="block rounded-2xl border border-white/10 shadow-2xl">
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

const ART: Partial<Record<Season, () => ReactNode>> = {
    CHRISTMAS: ChristmasArt,
    EPIPHANY: ReyesArt,
};

/** El dibujo del lugar libre del banner, o `null` si la temporada no tiene. */
export function SeasonBannerArt({ season }: { season: Season }) {
    const Art = ART[season];
    return Art ? <Art /> : null;
}

export function hasSeasonBannerArt(season: Season | null): season is Season {
    return !!season && !!ART[season];
}
