import { RED } from "./shapes";

/** La tela: va de x = −13 a 13, con la punta en y = −12 y el borde ondulado en y = 0. */
export const CANOPY = "M-13 0 C-12 -8 -6 -12 0 -12 C6 -12 12 -8 13 0 Q9.75 -2.5 6.5 0 Q3.25 -2.5 0 0 Q-3.25 -2.5 -6.5 0 Q-9.75 -2.5 -13 0 Z";
/** Los dos gajos claros; los otros dos son el rojo de la tela. */
export const LIGHT_PANELS = "M0 -12 C-3 -9 -5.5 -5 -6.5 0 Q-3.25 -2.5 0 0 Z M0 -12 C4 -10 6 -5 6.5 0 Q9.75 -2.5 13 0 C12 -8 6 -12 0 -12 Z";

/**
 * La sombrilla de playa de Verano, roja y blanca, con el palo hasta y = 16. La
 * comparten el dibujito del título y la escena de la playa: cada uno la ubica,
 * la inclina y la agranda, y el borde toma el color del texto.
 */
export function BeachUmbrella({ strokeWidth, light = "#ffffff" }: { strokeWidth: number; light?: string }) {
    const line = { fill: "none", stroke: "currentColor", strokeWidth } as const;
    return (
        <>
            <path d="M0 0 L0 16 M0 -12 L0 -14.2" {...line} strokeLinecap="round" />
            <path d={CANOPY} fill={RED} />
            <path d={LIGHT_PANELS} fill={light} />
            <path d={CANOPY} {...line} strokeLinejoin="round" />
        </>
    );
}
