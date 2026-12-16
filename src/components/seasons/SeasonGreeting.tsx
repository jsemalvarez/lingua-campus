"use client";

import type { Season } from "@/lib/seasons";
import { useSeason } from "./useSeason";

/**
 * El saludo de cada temporada, antes del nombre: «¡Felices fiestas, Ana!». Lo
 * usan esta bajada y las tarjetas del saludo: la del alumno, la del tutor y la
 * baja de Dirección, Secretaría y profes.
 */
export const SEASON_HELLO: Partial<Record<Season, string>> = {
    CHRISTMAS: "¡Felices fiestas",
    EPIPHANY: "¡Felices Reyes",
    SUMMER: "¡Buen verano",
    EASTER: "¡Felices Pascuas",
    AUTUMN: "¡Feliz otoño",
    WINTER: "¡Feliz invierno",
    SPRING: "¡Feliz primavera",
    HALLOWEEN: "¡Feliz Halloween",
};

/**
 * La bajada del Resumen («Bienvenido/a de nuevo, Ana. Las principales novedades,
 * al día.»): la de «Resumen del instituto», de Dirección y Secretaría, y la de
 * «Resumen de tus clases», de los profes.
 * En temporada, el saludo cambia y lo demás queda igual (espacio «Saludo»).
 */
export function SeasonGreeting({ name }: { name: string }) {
    const season = useSeason();
    const hello = season ? SEASON_HELLO[season] : undefined;
    if (hello) {
        return (
            <>
                <span className="font-semibold text-[#1f7a64] dark:text-primary">{hello}, {name}!</span> Las principales novedades, al día.
            </>
        );
    }
    return <>Bienvenido/a de nuevo, {name}. Las principales novedades, al día.</>;
}
