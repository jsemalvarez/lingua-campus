"use client";

import { LEAF_COLORS, Line, OvalLeaf, PlaneLeaf } from "./pieces";
import { Cloud, Falling, Halo, SceneFrame, VerticalGradient, useSvgId, type SceneProps } from "./sceneKit";
import { NAVY, RED, round as r } from "./shapes";

/** El hierro del farol y de las patas del banco. */
const IRON = "#33261d";
const BARK = "#6b3f22";
const SHADE = "#7c2d12";

/** La copa de cada árbol: el color del medio, el de la luz y el de la sombra. */
const CROWNS = {
    orange: { base: "#ea6a12", light: "#fba73b", dark: "#c2470c" },
    golden: { base: "#eeb01c", light: "#fcd75b", dark: "#c98509" },
    reddish: { base: "#d6401f", light: "#f2784b", dark: "#a12a14" },
};

/** Las hojas caídas: [x, y, tamaño, giro, color]. */
const ON_GROUND = [
    [22, 150, 0.55, 20, 0], [118, 156, 0.6, -30, 1], [150, 140, 0.4, 60, 2], [214, 158, 0.6, 10, 1],
    [330, 158, 0.55, -50, 0], [404, 148, 0.5, 35, 2], [446, 160, 0.65, -12, 1], [520, 152, 0.6, 70, 0],
    [72, 162, 0.6, 130, 3], [256, 148, 0.4, 100, 3], [490, 142, 0.42, 15, 3],
];

/** Las que vienen cayendo: [x, y, tamaño, color, cuánto tardan, desde cuándo]. */
const IN_AIR = [
    [128, 50, 0.62, 0, 7, 0], [204, 34, 0.5, 1, 8.5, -3], [250, 74, 0.55, 2, 7.6, -5],
    [318, 46, 0.6, 1, 9, -1.6], [412, 62, 0.55, 0, 8, -4.2], [396, 26, 0.45, 3, 9.4, -6.5],
];

/** La arboleda del fondo: lomitas de distinto ancho y alto, una al lado de la otra. */
const FAR_TREES = (() => {
    const bumps = [[34, 26], [46, 36], [28, 20], [52, 40], [38, 30]];
    let d = "M0 122";
    for (let x = 0, i = 0; x < 560; i++) {
        const [w, h] = bumps[i % bumps.length];
        d += ` q${w / 2} ${-h} ${w} 0`;
        x += w;
    }
    return `${d} V170 H0 Z`;
})();

/** Un árbol con el pie en (x, y); `flip` lo da vuelta para que no sean todos iguales. */
function Tree({ x, y, scale, crown, flip = false }: { x: number; y: number; scale: number; crown: keyof typeof CROWNS; flip?: boolean }) {
    const { base, light, dark } = CROWNS[crown];
    return (
        <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
            <ellipse cx={4} cy={1} rx={30} ry={4} fill={SHADE} opacity={0.2} />
            <path d="M-4.5 0 C-3 -12 -3.4 -24 -4 -34 L4 -34 C3.4 -24 3.4 -12 5.5 0 Z" fill={BARK} />
            <Line d="M0 -28 L-12 -42 M0 -24 L12 -40" color={BARK} w={3} />
            <g fill={dark}>
                <circle cx={-20} cy={-46} r={17} />
                <circle cx={20} cy={-46} r={17} />
                <circle cy={-42} r={17} />
            </g>
            <g fill={base}>
                <circle cx={-13} cy={-60} r={19} />
                <circle cx={14} cy={-59} r={18} />
                <circle cy={-72} r={16} />
                <circle cx={-24} cy={-50} r={11} />
                <circle cx={25} cy={-51} r={10} />
            </g>
            <g fill={light}>
                <circle cx={-8} cy={-70} r={9} opacity={0.75} />
                <circle cx={-19} cy={-57} r={7} opacity={0.6} />
                <circle cx={9} cy={-62} r={6} opacity={0.5} />
            </g>
        </g>
    );
}

/** El banco de la plaza, con el libro abierto y la taza que alguien dejó. */
function Bench() {
    return (
        <g transform="translate(286 138)">
            <ellipse cy={2} rx={46} ry={4} fill={SHADE} opacity={0.25} />
            <Line d="M-33 0 V-15 M33 0 V-15 M-33 -15 V-34 M33 -15 V-34" color={IRON} w={3} />
            <rect x={-40} y={-35} width={80} height={5} rx={2} fill="#a2602f" />
            <rect x={-40} y={-27.5} width={80} height={5} rx={2} fill="#a2602f" />
            <rect x={-42} y={-16} width={84} height={5.5} rx={2} fill="#bd7438" />
            <g transform="translate(-14 -18.5)">
                <path
                    d="M0 0 C-4 -3 -10 -3.4 -15 -2 L-13 2.4 C-8.6 1 -4 1.4 0 3.4 C4 1.4 8.6 1 13 2.4 L15 -2 C10 -3.4 4 -3 0 0 Z"
                    fill="#fffdf5"
                    stroke={NAVY}
                    strokeWidth={1.1}
                    strokeLinejoin="round"
                />
                <Line d="M0 0 V3.2" color={NAVY} w={1} />
            </g>
            <g transform="translate(18 -22.5)">
                <path d="M-4.6 -3.6 H4.6 V2.6 A3.6 3.6 0 0 1 1 6 H-1 A3.6 3.6 0 0 1 -4.6 2.6 Z" fill={RED} />
                <Line d="M4.8 -2 H6 A2.4 2.4 0 0 1 6 2.8 H4.6" color={RED} w={1.5} />
                <Line d="M-1.6 -6.4 q-1.6 -2 0 -4 M1.8 -6.4 q-1.6 -2 0 -4" color="#ffffff" w={1.2} opacity={0.8} />
            </g>
        </g>
    );
}

function StreetLamp() {
    return (
        <g transform="translate(356 136)">
            <Halo x={0} y={-64} radius={30} color="#fde68a" />
            <Line d="M0 0 V-54" color={IRON} w={3} />
            <rect x={-5} y={-3} width={10} height={4} rx={1.5} fill={IRON} />
            <path d="M-6.5 -72 H6.5 L4.4 -55 H-4.4 Z" fill="#fff3c4" stroke={IRON} strokeWidth={1.6} strokeLinejoin="round" />
            <path d="M-8.6 -72 L0 -79 L8.6 -72 Z" fill={IRON} />
        </g>
    );
}

/** Otoño: la plaza con los árboles dorados, las hojas que caen y un libro abierto en el banco. */
export function AutumnScene(props: SceneProps) {
    const sky = `otono-cielo-${useSvgId()}`;
    return (
        <SceneFrame label="La plaza en otoño: los árboles dorados, las hojas que caen y un libro abierto en el banco" {...props}>
            <defs>
                <VerticalGradient id={sky} y1={0} y2={122} stops={[[0, "#3f5675"], [0.5, "#8ea6bb"], [0.88, "#f3d2a2"], [1, "#f9e0b9"]]} />
            </defs>
            <rect width={560} height={170} fill={`url(#${sky})`} />
            <Halo x={238} y={98} radius={58} color="#fff3d6" delay={1} />
            <circle cx={238} cy={98} r={19} fill="#fffaf0" opacity={0.95} />
            <Cloud x={120} y={26} scale={1} color="#e2e8f0" opacity={0.4} />
            <Cloud x={330} y={20} scale={0.8} color="#e2e8f0" opacity={0.35} />
            <path d={FAR_TREES} fill="#c07a45" opacity={0.6} />
            <path d="M0 126 Q140 112 300 122 T560 118 V170 H0 Z" fill="#cf9244" />
            <path d="M0 150 Q160 136 320 148 T560 142 V170 H0 Z" fill="#bd7c33" />
            {/* El senderito que se va hacia el fondo. */}
            <path d="M196 170 Q236 148 320 142 Q392 137 424 121 L438 121 Q420 141 366 150 Q310 159 300 170 Z" fill="#ecca93" />

            <Tree x={402} y={124} scale={0.62} crown="golden" />
            <Tree x={176} y={128} scale={0.82} crown="golden" flip />
            <Tree x={62} y={138} scale={1.16} crown="orange" />
            <Tree x={536} y={128} scale={0.9} crown="golden" />
            <Tree x={470} y={140} scale={1.2} crown="reddish" flip />
            <StreetLamp />
            <Bench />

            {ON_GROUND.map(([x, y, size, turn, color]) => (
                <g key={x} transform={`translate(${x} ${y}) rotate(${turn}) scale(${size} ${r(size * 0.7)})`}>
                    <PlaneLeaf {...LEAF_COLORS[color]} w={1.2} />
                </g>
            ))}
            {IN_AIR.map(([x, y, size, color, seconds, delay], i) => {
                const Leaf = i % 2 ? OvalLeaf : PlaneLeaf;
                return (
                    <Falling key={x} x={x} y={y} seconds={seconds} delay={delay}>
                        <g transform={`rotate(${i * 47}) scale(${size})`}>
                            <Leaf {...LEAF_COLORS[color]} w={1.1} />
                        </g>
                    </Falling>
                );
            })}
        </SceneFrame>
    );
}
