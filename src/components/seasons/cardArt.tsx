import type { ReactNode } from "react";
import { round as r } from "./shapes";

/**
 * Lo que comparten los dibujos de la tarjeta del saludo (340 × 250): un objeto
 * lleno en el centro, apoyado en el azul de la tarjeta, y cinco cosas en línea
 * alrededor que aparecen y se van. Los cinco lugares son los de los fuegos de
 * Navidad. La tarjeta es siempre oscura, así que los colores van fijos.
 */

/** El borde claro de lo que va en el centro. */
export const EDGE = "#e2e8f0";

/** El grosor de lo que va en línea, según su radio. */
export const lineWidth = (rad: number) => (rad > 30 ? 2.6 : 2);

/** Trazo y relleno apenas, del mismo color: así va todo lo de alrededor. */
export const lineArt = (color: string, w: number) =>
    ({ fill: color, fillOpacity: 0.12, stroke: color, strokeWidth: w, strokeLinecap: "round", strokeLinejoin: "round" }) as const;

/** El borde de lo que va en el centro. */
export const edged = (w = 3, color = EDGE) =>
    ({ stroke: color, strokeWidth: w, strokeLinecap: "round", strokeLinejoin: "round" }) as const;

type Dot = [x: number, y: number];

const DOTS: Dot[] = [[150, 92], [236, 118], [24, 112], [318, 104], [120, 228], [286, 232]];

/** El marco del dibujo, con los puntitos del fondo. El centro va último, para que quede adelante. */
export function CardArt({ width, dots = DOTS, children }: { width: number; dots?: Dot[]; children: ReactNode }) {
    return (
        <svg aria-hidden="true" width={width} height={Math.round((width * 250) / 340)} viewBox="0 0 340 250" className="block shrink-0">
            {dots.map(([x, y]) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} fill="#ffffff" opacity={0.55} />
            ))}
            {children}
        </svg>
    );
}

/**
 * Los cinco lugares de alrededor. `phase` es en qué momento de su vuelta arranca
 * cada uno (de 0 a 1): están repartidos para que nunca falten a la vez dos que
 * están al lado.
 */
const SPOTS = {
    topLeft: { x: 80, y: 72, phase: 0.04 },
    topRight: { x: 258, y: 62, phase: 0.24 },
    bottomLeft: { x: 44, y: 182, phase: 0.44 },
    top: { x: 168, y: 28, phase: 0.64 },
    right: { x: 300, y: 172, phase: 0.84 },
};

/** Cómo se mueve cada cosa; los segundos son los de la clase, en `globals.css`. */
const MOTIONS = {
    bloom: { className: "season-bloom", seconds: 5 },
    hatch: { className: "season-hatch", seconds: 5 },
    leaf: { className: "season-leaf", seconds: 7 },
    float: { className: "season-float", seconds: 6 },
};

/** Una de las cosas de alrededor, dibujada con su centro en el origen. */
export function Around({ spot, motion, tilt, dx = 0, children }: { spot: keyof typeof SPOTS; motion: keyof typeof MOTIONS; tilt?: number; dx?: number; children: ReactNode }) {
    const { x, y, phase } = SPOTS[spot];
    const { className, seconds } = MOTIONS[motion];
    return (
        <g transform={`translate(${x + dx} ${y})${tilt ? ` rotate(${tilt})` : ""}`}>
            {/* La demora va en negativo para que la tarjeta ya abra con el dibujo andando. */}
            <g className={className} style={{ animationDelay: `${r(-phase * seconds)}s` }}>
                {children}
            </g>
        </g>
    );
}

/** Un punto a `distance` del origen, en el ángulo dado (en radianes). */
export const polar = (angle: number, distance: number): [x: number, y: number] => [r(Math.cos(angle) * distance), r(Math.sin(angle) * distance)];
