"use client";

import { useSeason } from "./useSeason";

/**
 * La bajada del «Resumen del instituto» («Bienvenido/a de nuevo, Ana. Las principales
 * novedades, al día.»), la de Dirección y Secretaría.
 * En temporada, el saludo cambia y lo demás queda igual (espacio «Saludo»).
 */
export function SeasonGreeting({ name }: { name: string }) {
    const season = useSeason();
    if (season === "CHRISTMAS") {
        return (
            <>
                <span className="font-semibold text-[#1f7a64] dark:text-primary">¡Felices fiestas, {name}!</span> Las principales novedades, al día.
            </>
        );
    }
    return <>Bienvenido/a de nuevo, {name}. Las principales novedades, al día.</>;
}
