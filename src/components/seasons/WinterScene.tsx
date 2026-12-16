"use client";

import { Line } from "./pieces";
import { Falling, Halo, SceneFrame, Stars, VerticalGradient, useSvgId, type SceneProps } from "./sceneKit";
import { CORAL, GOLD, GREEN, NAVY, RED } from "./shapes";

const SNOW = "#f0f9ff";
/** La madera pintada del marco de la ventana. */
const FRAME = "#f3e3c8";
const SHADE = "#3b2416";
const FUR = "#f0a045";
const FUR_DARK = "#c8742a";
/** Los ojos cerrados y la boca del gato. */
const FACE = "#4a2c17";

/** Los copos que caen del otro lado del vidrio: [x, y, radio, cuánto tardan, desde cuándo]. */
const FLAKES = [
    [176, 34, 2, 7, 0], [206, 60, 1.6, 8.4, -3], [238, 28, 2.1, 7.8, -5], [262, 70, 1.5, 9, -1.4],
    [300, 40, 2, 8, -4], [330, 66, 1.7, 7.4, -6], [356, 30, 1.6, 9.2, -2.2], [382, 58, 2, 8.2, -5.4],
];

/** Los libros del estante: [x, ancho, alto, color]. */
const SHELF_BOOKS: [number, number, number, string][] = [
    [6, 9, 30, RED], [16, 8, 36, NAVY], [25, 10, 27, GOLD], [36, 8, 33, GREEN], [45, 9, 29, "#7c3aed"],
];

function Pine({ x, y, scale }: { x: number; y: number; scale: number }) {
    return (
        <g transform={`translate(${x} ${y}) scale(${scale})`}>
            <path d="M0 -34 L10 -18 H5 L14 -4 H-14 L-5 -18 H-10 Z" fill="#0f3b4c" />
            <path
                d="M0 -34 L5 -26 L1.6 -27.6 L0 -25 L-2 -27.6 L-5 -26 Z M5 -18 L9 -11.6 L4 -13.4 L0 -10.6 L-4 -13.4 L-9 -11.6 L-5 -18 Z"
                fill="#e0f2fe"
                opacity={0.9}
            />
            <rect x={-1.6} y={-4} width={3.2} height={5} fill={SHADE} />
        </g>
    );
}

/** Lo que se ve por la ventana: la noche, la montaña, los pinos y la nieve que cae. */
function Outside({ sky }: { sky: string }) {
    return (
        <>
            <rect x={150} y={12} width={250} height={112} fill={sky} />
            <path d="M351 24 A12 12 0 1 0 364 38 A10 10 0 1 1 351 24 Z" fill="#fefce8" />
            <Stars at={[[184, 26, 1, 0], [230, 42, 0.9, 1.2], [300, 24, 1, 2]]} />
            <path d="M150 108 L190 66 L212 86 L246 44 L288 92 L316 66 L352 102 L400 74 V124 H150 Z" fill="#3d6ea5" />
            <path
                d="M190 66 L200 75.4 L194 79 L189 74.6 L182 81 L177 79.6 Z M246 44 L262 62.4 L254 67 L247 60 L240 68 L231 62.4 Z M316 66 L328 78 L321 81.6 L315 77 L308 82 L303 78.6 Z"
                fill={SNOW}
            />
            <path d="M150 116 Q210 100 276 112 T400 106 V124 H150 Z" fill="#dbeefb" />
            <Pine x={176} y={114} scale={0.9} />
            <Pine x={200} y={118} scale={0.7} />
            <Pine x={372} y={114} scale={1} />
            <Pine x={348} y={118} scale={0.7} />
            {FLAKES.map(([x, y, radius, seconds, delay]) => (
                <Falling key={x} x={x} y={y} seconds={seconds} delay={delay}>
                    <circle r={radius} fill="#ffffff" />
                </Falling>
            ))}
        </>
    );
}

/** Una cortina recogida; la derecha es la misma, dada vuelta. */
function Curtain({ side }: { side: "left" | "right" }) {
    return (
        <g transform={side === "left" ? "translate(136 4)" : "translate(414 4) scale(-1 1)"}>
            <path d="M0 0 H40 C38 34 28 66 4 88 L6 124 H-14 V0 Z" fill="#b4233c" />
            <Line d="M6 2 C6 40 2 66 -4 86 M20 2 C19 34 12 58 2 78" color="#7f1d33" w={1.6} opacity={0.6} />
            <rect x={-14} y={85} width={21} height={6} rx={2.5} fill="#fbbf24" />
        </g>
    );
}

function Shelf() {
    return (
        <g transform="translate(446 70)">
            <rect width={100} height={5} rx={1.5} fill="#c98a4b" />
            <rect x={10} y={5} width={4} height={8} fill="#8a5a33" />
            <rect x={86} y={5} width={4} height={8} fill="#8a5a33" />
            {SHELF_BOOKS.map(([x, width, height, color]) => (
                <g key={x}>
                    <rect x={x} y={-height} width={width} height={height} rx={1.2} fill={color} />
                    <Line d={`M${x + 2.4} ${5 - height} H${x + width - 2.4}`} color="#ffffff" w={1.3} opacity={0.7} />
                </g>
            ))}
            <g transform="translate(78 0)">
                <path d="M-9 -13 H9 L6.6 0 H-6.6 Z" fill={CORAL} />
                <Line d="M0 -13 C-1 -22 -8 -25 -12 -24 M0 -13 C0 -24 4 -30 9 -31 M0 -13 C3 -20 9 -21 14 -18" color="#4ade80" w={3} />
            </g>
        </g>
    );
}

function TableLamp() {
    return (
        <g transform="translate(56 130)">
            <Halo x={0} y={-56} radius={72} color="#fbbf24" />
            <ellipse cy={1} rx={15} ry={4} fill={SHADE} opacity={0.5} />
            <path d="M-13 0 C-12 -6 12 -6 13 0 Z" fill="#fcd34d" />
            <Line d="M0 -4 V-40" color="#fcd34d" w={3.4} />
            <path d="M-13 -74 H13 L24 -42 H-24 Z" fill="#fff3c4" />
            <Line d="M-24 -42 H24" color={GOLD} w={2.4} />
        </g>
    );
}

function BookPile() {
    return (
        <g transform="translate(118 130)">
            <rect x={-30} y={-10} width={58} height={10} rx={1.6} fill={NAVY} />
            <rect x={-26} y={-19} width={52} height={9} rx={1.6} fill={GREEN} />
            <rect x={-28} y={-28} width={46} height={9} rx={1.6} fill={RED} />
            <Line d="M-22 -5 H-8 M-18 -14.5 H-2 M-20 -23.5 H-6" color="#ffffff" w={1.6} opacity={0.75} />
        </g>
    );
}

/** El chocolate caliente, con sus malvaviscos y el vapor. */
function Mug() {
    return (
        <g transform="translate(206 133)">
            <ellipse cx={2} cy={1} rx={22} ry={3.6} fill={SHADE} opacity={0.4} />
            <Line d="M14 -20 H18.5 A7 7 0 0 1 18.5 -6 H13" color={RED} w={4} />
            <path d="M-15 -27 H15 V-7 A8 8 0 0 1 7 0 H-7 A8 8 0 0 1 -15 -7 Z" fill={RED} />
            <ellipse cy={-27} rx={15} ry={4} fill="#5b2c12" />
            <rect x={-8} y={-31} width={8} height={6} rx={2} fill="#ffffff" />
            <rect x={1} y={-30} width={7.4} height={5.4} rx={2} fill="#fff7ed" />
            <path d="M0 -8 C-7 -13 -5 -19 0 -15.6 C5 -19 7 -13 0 -8 Z" fill="#ffffff" />
            <Line d="M-6 -37 q-5 -6 0 -12 q4 -5 0 -10 M7 -37 q-5 -6 0 -12 q4 -5 0 -10" color="#ffffff" w={2.2} className="season-glow" />
        </g>
    );
}

/** El gato dormido, hecho un ovillo: el lomo, la cola que da la vuelta y la cabeza apoyada. */
function Cat() {
    return (
        <g transform="translate(324 134)">
            <ellipse cy={1} rx={54} ry={4.6} fill={SHADE} opacity={0.4} />
            <path d="M-46 -2 C-50 -30 -22 -42 4 -40 C34 -38 52 -22 48 -2 C46 2 -44 2 -46 -2 Z" fill={FUR} />
            <Line d="M0 -39.6 q-2 7 -1 12 M14 -38 q-1 7 1 11 M27 -33 q0 6 3 9" color={FUR_DARK} w={3.2} opacity={0.8} />
            <path d="M44 -14 C56 4 22 3 -6 0 C-10 -0.4 -10 -6 -5 -6.4 C14 -7 30 -6 34 -14 Z" fill={FUR_DARK} />
            <path d="M-43 -28 L-42 -42 L-31 -34 Z M-15 -31 L-11 -44 L-22 -36 Z" fill={FUR} />
            <path d="M-40.6 -31 L-40 -38 L-34.6 -34 Z M-16.6 -33 L-14 -39.6 L-20 -35.6 Z" fill="#f9c6b0" />
            <ellipse cx={-28} cy={-17} rx={19} ry={16.5} fill={FUR} />
            <Line d="M-28 -33 V-27 M-33.6 -32 L-32.4 -27 M-22.4 -32 L-23.6 -27" color={FUR_DARK} w={2.2} opacity={0.8} />
            <Line d="M-38.6 -17 q3.6 3.4 7.2 0 M-24.6 -17 q3.6 3.4 7.2 0" color={FACE} w={1.8} />
            <path d="M-30 -12 H-26 L-28 -9.6 Z" fill="#e0697a" />
            <Line d="M-28 -9.6 V-8 M-28 -8 q-2.4 2.4 -4.6 0.6 M-28 -8 q2.4 2.4 4.6 0.6" color={FACE} w={1.2} />
            <Line d="M-43 -12 L-54 -14 M-43 -9 L-53 -7 M-13 -12 L-4 -14 M-13 -9 L-4 -8" color="#fff7ed" w={1.1} opacity={0.8} />
        </g>
    );
}

function Yarn() {
    return (
        <g transform="translate(416 144)">
            <ellipse cx={1} cy={12} rx={15} ry={3} fill={SHADE} opacity={0.35} />
            <circle r={12} fill={GREEN} />
            <Line d="M-10 -5 C-4 -10 6 -9 10 -4 M-11.6 1 C-4 -5 7 -4 11.6 2 M-9 7 C-3 1 6 1 9.6 7 M-4 -11 C2 -4 2 5 -2 11.6" color="#1f7a64" w={1.5} />
            <Line d="M10 8 C24 16 34 6 46 14" color={GREEN} w={2} />
        </g>
    );
}

/** Invierno, visto desde adentro: la nieve queda del otro lado del vidrio y adentro duerme el gato. */
export function WinterScene(props: SceneProps) {
    const id = useSvgId();
    const wall = `invierno-pared-${id}`;
    const sky = `invierno-cielo-${id}`;
    const table = `invierno-mesa-${id}`;
    const pane = `invierno-vidrio-${id}`;
    return (
        <SceneFrame label="Una ventana en invierno: afuera, la montaña nevada; adentro, el gato dormido, los libros y una taza caliente" {...props}>
            <defs>
                <VerticalGradient id={wall} y1={0} y2={130} stops={[[0, "#5b3a4e"], [1, "#3a2440"]]} />
                <VerticalGradient id={sky} y1={12} y2={124} stops={[[0, "#0b1f4b"], [0.6, "#2563a8"], [1, "#8fd0f2"]]} />
                <VerticalGradient id={table} y1={126} y2={170} stops={[[0, "#b9763d"], [1, "#7a4824"]]} />
                <clipPath id={pane}><rect x={150} y={12} width={250} height={112} rx={6} /></clipPath>
            </defs>
            <rect width={560} height={170} fill={`url(#${wall})`} />
            <g clipPath={`url(#${pane})`}><Outside sky={`url(#${sky})`} /></g>
            <rect x={150} y={12} width={250} height={112} rx={6} fill="none" stroke={FRAME} strokeWidth={7} />
            <Line d="M233 14 V122 M317 14 V122" color={FRAME} w={4.5} />
            <Curtain side="left" />
            <Curtain side="right" />
            <Shelf />

            <rect y={126} width={560} height={44} fill={`url(#${table})`} />
            <rect y={126} width={560} height={4} fill="#d99a5b" />
            <Line d="M30 150 H150 M240 160 H400 M452 148 H540" color="#5f3517" w={1.4} opacity={0.35} />
            <TableLamp />
            <BookPile />
            <Mug />
            <Cat />
            <Yarn />
        </SceneFrame>
    );
}
