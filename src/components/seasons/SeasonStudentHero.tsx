"use client";

import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";
import type { Season } from "@/lib/seasons";
import { Burst, Cheers } from "./SeasonFireworks";
import { ReyesScene } from "./ReyesScene";

/**
 * Lo de temporada del banner del alumno, que es siempre oscuro (los colores van
 * fijos, no cambian con el tema):
 * - la «Frase del alumno» (espacio 5): una frase de la fecha en inglés con su
 *   traducción, en lugar de «Inspiración de hoy»;
 * - el «Lugar libre» (espacio 4): un dibujo en lugar de la tarjeta «LEARNING».
 * El saludo (espacio 2) sale de `SEASON_HELLO`.
 * En temporada, la tarjeta del tutor es igual a esta, y la de Dirección,
 * Secretaría y profes (`SeasonStaffHeader`) usa el mismo dibujo, más chico.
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
function ChristmasArt({ width }: { width: number }) {
    return (
        <svg aria-hidden="true" width={width} height={Math.round((width * 250) / 340)} viewBox="0 0 340 250" className="block shrink-0">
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

/**
 * Dónde va el dibujo, y con eso su tamaño:
 * - `side`: a la derecha de la tarjeta grande (alumno y tutor), en pantallas anchas;
 * - `below`: debajo de la frase, en el celular: la escena de Reyes, que es apaisada, ocupa todo el ancho;
 * - `low`: a la derecha de la tarjeta baja (Dirección, Secretaría y profes);
 * - `lowBelow`: debajo del saludo de la tarjeta baja, en el celular.
 */
export type SeasonArtPlace = "side" | "below" | "low" | "lowBelow";

const CHRISTMAS_WIDTH: Record<SeasonArtPlace, number> = { side: 340, below: 240, low: 230, lowBelow: 180 };
const REYES_WIDE = "block w-full h-auto rounded-2xl border border-white/10";

const ART: Partial<Record<Season, (place: SeasonArtPlace) => ReactNode>> = {
    CHRISTMAS: (place) => <ChristmasArt width={CHRISTMAS_WIDTH[place]} />,
    EPIPHANY: (place) =>
        place === "side" ? <ReyesScene /> :
        place === "low" ? <ReyesScene width={428} className="block rounded-2xl border border-white/10 shadow-2xl" /> :
        <ReyesScene className={REYES_WIDE} />,
};

/** El dibujo del lugar libre de la tarjeta, o `null` si la temporada no tiene. */
export function SeasonBannerArt({ season, place = "side" }: { season: Season; place?: SeasonArtPlace }) {
    const Art = ART[season];
    return Art ? <>{Art(place)}</> : null;
}

/**
 * El dibujo debajo de la frase, sólo en el celular y en pantallas medianas, donde
 * no entra a la derecha. Navidad va centrado; Reyes, a todo el ancho.
 */
export function SeasonBelowArt({ season, place = "below", className = "lg:hidden mt-6" }: { season: Season | null; place?: "below" | "lowBelow"; className?: string }) {
    if (!hasSeasonBannerArt(season)) return null;
    return (
        <div className={`${className} max-w-md flex justify-center`}>
            <SeasonBannerArt season={season} place={place} />
        </div>
    );
}

export function hasSeasonBannerArt(season: Season | null): season is Season {
    return !!season && !!ART[season];
}
