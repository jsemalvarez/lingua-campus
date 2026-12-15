"use client";

import { useTenant } from "@/components/providers/TenantProvider";
import { DESIGNED_SEASONS, type Season } from "@/lib/seasons";

/**
 * La temporada que se ve en este campus, o `null`. Viene del instituto del host
 * (el layout raíz la pone en el contexto), así que llega igual al login, que
 * todavía no tiene sesión. Una temporada sin diseño cuenta como apagada.
 */
export function useSeason(): Season | null {
    const season = useTenant()?.season ?? null;
    return season && DESIGNED_SEASONS.includes(season) ? season : null;
}
