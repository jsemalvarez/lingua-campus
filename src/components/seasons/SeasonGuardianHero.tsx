"use client";

import type { ReactNode } from "react";
import type { Season } from "@/lib/seasons";
import { Burst, Cheers } from "./SeasonFireworks";
import { ReyesScene } from "./ReyesScene";

/**
 * El «Lugar libre» del saludo del tutor (espacio 4): un dibujo a la derecha del
 * encabezado, sólo en pantallas anchas. El saludo (espacio 2) sale de
 * `SEASON_HELLO`. A diferencia del banner del alumno, acá el fondo es el de la
 * página: el azul pasa a índigo claro en el modo oscuro.
 */

/** Las fiestas: fuegos artificiales y el brindis. */
function ChristmasArt() {
    return (
        <svg aria-hidden="true" width={260} height={150} viewBox="0 0 260 150" className="block">
            <Burst cx={48} cy={48} rad={34} color="#38b397" delay={0} />
            <Burst cx={214} cy={40} rad={28} color="#f5b301" delay={1.1} />
            <g className="text-[#2e3192] dark:text-indigo-300">
                <Burst cx={226} cy={116} rad={18} color="currentColor" delay={2} />
            </g>
            <Burst cx={28} cy={120} rad={16} color="#f97316" delay={2.6} />
            {[[100, 22], [168, 96], [80, 92], [246, 78]].map(([cx, cy]) => (
                <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={1.6} fill="#f5b301" opacity={0.55} />
            ))}
            <g transform="translate(64 14) scale(1.05)" className="text-[#2e3192] dark:text-indigo-300">
                <Cheers />
            </g>
        </svg>
    );
}

function ReyesArt() {
    return <ReyesScene width={300} className="block rounded-2xl shadow-md" />;
}

const ART: Partial<Record<Season, () => ReactNode>> = {
    CHRISTMAS: ChristmasArt,
    EPIPHANY: ReyesArt,
};

/** El dibujo del saludo del tutor, o `null` si la temporada no tiene. */
export function SeasonGuardianArt({ season }: { season: Season | null }) {
    const Art = season ? ART[season] : undefined;
    if (!Art) return null;
    return (
        <div className="hidden lg:block shrink-0 mr-2">
            <Art />
        </div>
    );
}
