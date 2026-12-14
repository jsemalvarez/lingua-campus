"use client";

import { useSeason } from "./useSeason";

/**
 * La bajada del Resumen («Bienvenido/a de nuevo, Ana. Esto está pasando hoy.»).
 * En temporada, el saludo cambia y lo demás queda igual (espacio «Saludo»).
 */
export function SeasonGreeting({ name }: { name: string }) {
    const season = useSeason();
    if (season === "CHRISTMAS") {
        return (
            <>
                <span className="font-semibold text-[#1f7a64] dark:text-primary">¡Felices fiestas, {name}!</span> Esto está pasando hoy.
            </>
        );
    }
    return <>Bienvenido/a de nuevo, {name}. Esto está pasando hoy.</>;
}
