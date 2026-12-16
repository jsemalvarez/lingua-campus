"use client";

import { Butterfly, Line, Petals } from "./pieces";
import { Cloud, Falling, Halo, SceneFrame, VerticalGradient, useSvgId, type SceneProps } from "./sceneKit";
import { CORAL, GOLD, GREEN, NAVY, RED, SKY, round as r } from "./shapes";

const PINK = "#ec4899";
const VIOLET = "#a855f7";
const TRUNK = "#7c4a2d";
const SHADE = "#7c2d12";
const INK = "#334155";

/** La copa del lapacho, de atrás hacia adelante: [x, y, radio]. */
const BLOOM = {
    dark: [[-40, -62, 16], [38, -60, 16], [-22, -52, 15], [20, -50, 15], [0, -54, 16]],
    base: [[-32, -76, 19], [30, -76, 19], [-8, -82, 22], [12, -92, 19], [-18, -96, 17], [46, -68, 12], [-48, -68, 11]],
    light: [[-34, -82, 9], [-14, -98, 9], [10, -98, 9], [28, -82, 8], [-4, -78, 8], [42, -70, 5], [-46, -71, 5]],
};

/** Los pétalos que caen: [x, y, desde cuándo, cuánto tardan]. */
const PETALS_IN_AIR = [[390, 78, 0, 7], [412, 104, -3, 8.4], [470, 96, -5, 7.6], [500, 84, -1.5, 9], [372, 108, -4.4, 8.6], [524, 106, -6.2, 8]];
const PETALS_ON_GROUND = [[398, 146], [420, 152], [468, 148], [488, 154], [512, 146], [440, 160], [376, 156], [530, 158]];

/** Las flores de adelante: [x, y, alto, radio del pétalo, color, hacia dónde se curva]. */
const FLOWERS: [number, number, number, number, string, number][] = [
    [28, 164, 40, 8, PINK, 4], [52, 168, 28, 6.4, GOLD, -4], [78, 166, 46, 7.4, VIOLET, 5], [104, 169, 26, 6, CORAL, -3],
    [344, 168, 30, 6.6, "#ffffff", 4], [364, 170, 22, 5.4, GOLD, -3], [546, 168, 32, 6.6, VIOLET, -4],
];

/** La manta en perspectiva: más angosta atrás (y = 136) que adelante (y = 162). */
const BLANKET = (() => {
    const back = { left: 152, right: 290, y: 136 };
    const front = { left: 128, right: 314, y: 162 };
    /** Un punto de la manta: `u`, de izquierda a derecha; `v`, de atrás hacia adelante. */
    const at = (u: number, v: number) => {
        const left = back.left + (front.left - back.left) * v;
        const right = back.right + (front.right - back.right) * v;
        return `${r(left + (right - left) * u)} ${r(back.y + (front.y - back.y) * v)}`;
    };
    const cell = (u0: number, v0: number, u1: number, v1: number) => `M${at(u0, v0)} L${at(u1, v0)} L${at(u1, v1)} L${at(u0, v1)} Z`;
    const cols = 8;
    const rows = 3;
    const checks: string[] = [];
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            if ((i + j) % 2 === 0) checks.push(cell(i / cols, j / rows, (i + 1) / cols, (j + 1) / rows));
        }
    }
    return { cloth: cell(0, 0, 1, 1), checks: checks.join(" ") };
})();

function Flower({ x, y, height, radius, color, bend }: { x: number; y: number; height: number; radius: number; color: string; bend: number }) {
    const side = bend > 0 ? -1 : 1;
    return (
        <>
            <Line d={`M${x} ${y} Q${x + bend} ${y - height / 2} ${x} ${y - height}`} color="#15803d" w={2.2} />
            <path d={`M${x} ${r(y - height * 0.35)} q${side * 8} -7 ${side * 12} 0 q${side * -6} 5 ${side * -12} 0 Z`} fill="#22a45a" />
            <Petals x={x} y={y - height} radius={radius} color={color} />
        </>
    );
}

/** El lapacho, que florece acá en esta época. */
function Lapacho() {
    const tuft = (at: number[][]) => at.map(([x, y, radius]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={radius} />);
    return (
        <g transform="translate(446 138)">
            <ellipse cx={4} cy={2} rx={46} ry={5} fill="#14532d" opacity={0.22} />
            <path d="M-6 2 C-4 -14 -6 -28 -5 -44 L6 -44 C5 -28 5 -14 8 2 Z" fill={TRUNK} />
            <Line d="M0 -36 C-8 -50 -20 -56 -30 -58 M1 -38 C10 -52 22 -56 32 -56 M0 -40 V-66" color={TRUNK} w={4} />
            <g fill="#db2777">{tuft(BLOOM.dark)}</g>
            <g fill="#f472b6">{tuft(BLOOM.base)}</g>
            <g fill="#fbcfe8" fillOpacity={0.85}>{tuft(BLOOM.light)}</g>
        </g>
    );
}

function Kite() {
    return (
        <>
            {/* El hilo, que baja hasta la manta, y la cola con sus moños. */}
            <Line d="M300 38 C286 84 258 110 222 130" color="#ffffff" w={0.9} opacity={0.75} />
            <Line d="M291 58 C282 70 300 78 288 92" color="#ffffff" w={1.5} />
            {([[288.6, 68, 20, PINK], [293, 79, -30, "#7c3aed"], [288.6, 91, 10, SKY]] as const).map(([x, y, turn, color]) => (
                <path key={y} d="M0 0 L-6 -3.4 L-6 3.4 Z M0 0 L6 -3.4 L6 3.4 Z" fill={color} transform={`translate(${x} ${y}) rotate(${turn})`} />
            ))}
            <g transform="translate(300 38) rotate(24)">
                <path d="M0 -20 L14 -2 L0 22 L-14 -2 Z" fill="#fbbf24" />
                <path d="M0 -20 L14 -2 L0 -2 Z" fill={RED} />
                <path d="M0 22 L-14 -2 L0 -2 Z" fill={GREEN} />
                <Line d="M0 -20 V22 M-14 -2 H14" color="#ffffff" w={1.2} />
            </g>
        </>
    );
}

/** La manta a cuadros, con la manzana, el termo, el mate y el libro abierto. */
function Picnic() {
    return (
        <>
            <path d={BLANKET.cloth} fill="#fff7ed" />
            <path d={BLANKET.checks} fill={RED} />
            <g transform="translate(160 152)">
                <path d="M0 -8 C-4 -11 -9 -8 -8 -3 C-7 2 -3 3 0 1.6 C3 3 7 2 8 -3 C9 -8 4 -11 0 -8 Z" fill="#84cc16" />
                <Line d="M0 -8 C0 -11 1 -12.6 2.6 -13.4" color="#6b3f22" w={1.6} />
            </g>
            <g transform="translate(190 148)">
                <ellipse cx={1} cy={1} rx={9} ry={2.4} fill={SHADE} opacity={0.3} />
                <rect x={-7} y={-32} width={14} height={32} rx={3} fill={GREEN} />
                <rect x={-7} y={-24} width={14} height={3.4} fill="#1f7a64" />
                <rect x={-5} y={-41} width={10} height={10} rx={2.4} fill="#cbd5e1" />
                <rect x={-4.4} y={-20} width={2.6} height={16} rx={1.3} fill="#ffffff" opacity={0.4} />
                <Line d="M7 -27 H11 V-13 H7" color="#1f7a64" w={2} />
            </g>
            <g transform="translate(214 151)">
                <ellipse cy={1} rx={9} ry={2.2} fill={SHADE} opacity={0.3} />
                <Line d="M2 -13 L9 -25 L13 -26" color="#94a3b8" w={1.9} />
                <path d="M-7.6 -13 C-11 -4 -6 1 0 1 C6 1 11 -4 7.6 -13 Z" fill="#8a4b20" />
                <ellipse cy={-13} rx={7.6} ry={2.2} fill="#4d7c0f" />
                <Line d="M-7.6 -13 A7.6 2.2 0 0 0 7.6 -13" color="#cbd5e1" w={1.8} />
            </g>
            <g transform="translate(252 151) scale(1.2)">
                <path
                    d="M0 0 C-4 -4 -11 -4.4 -17 -2.6 L-20 4 C-13 2 -5 2.4 0 6 C5 2.4 13 2 20 4 L17 -2.6 C11 -4.4 4 -4 0 0 Z"
                    fill="#fffdf5"
                    stroke={NAVY}
                    strokeWidth={1.3}
                    strokeLinejoin="round"
                />
                <Line d="M0 0 V5.6 M-13.6 -0.6 C-10 -1.4 -6 -0.8 -3.4 0.8 M3.4 0.8 C6 -0.8 10 -1.4 13.6 -0.6" color={NAVY} w={0.9} opacity={0.7} />
            </g>
        </>
    );
}

/** Primavera: un picnic con mate, el barrilete y el lapacho en flor. El 21 de septiembre también es el Día del Estudiante. */
export function SpringScene(props: SceneProps) {
    const sky = `primavera-cielo-${useSvgId()}`;
    return (
        <SceneFrame label="El picnic de primavera: el lapacho en flor, la manta con el mate y un libro, y el barrilete" {...props}>
            <defs>
                <VerticalGradient id={sky} y1={0} y2={120} stops={[[0, "#2f9fe0"], [0.65, "#a5dcf7"], [1, "#e9f9ff"]]} />
            </defs>
            <rect width={560} height={170} fill={`url(#${sky})`} />
            <Halo x={66} y={38} radius={46} color="#fef08a" />
            <circle cx={66} cy={38} r={17} fill="#fde047" />
            <Cloud x={146} y={36} scale={1} color="#ffffff" opacity={0.95} />
            <Cloud x={226} y={70} scale={0.7} color="#ffffff" opacity={0.85} />
            <Cloud x={540} y={26} scale={1} color="#ffffff" opacity={0.9} />
            <path d="M0 116 Q100 82 220 106 T440 98 T560 106 V170 H0 Z" fill="#9be29f" />
            <path d="M0 134 Q140 104 290 126 T560 118 V170 H0 Z" fill="#5fca78" />
            <path d="M0 156 Q150 138 310 150 T560 144 V170 H0 Z" fill="#34b061" />

            <Kite />
            <Lapacho />
            {PETALS_ON_GROUND.map(([x, y], i) => (
                <ellipse key={x} cx={x} cy={y} rx={3.2} ry={1.6} fill={i % 2 ? "#fbcfe8" : "#f472b6"} />
            ))}
            {PETALS_IN_AIR.map(([x, y, delay, seconds], i) => (
                <Falling key={x} x={x} y={y} seconds={seconds} delay={delay}>
                    <ellipse rx={3.4} ry={2} fill={i % 2 ? "#f9a8d4" : PINK} transform={`rotate(${i * 40})`} />
                </Falling>
            ))}
            <Picnic />
            {FLOWERS.map(([x, y, height, radius, color, bend]) => (
                <Flower key={x} x={x} y={y} height={height} radius={radius} color={color} bend={bend} />
            ))}
            <g transform="translate(116 92) rotate(-14) scale(0.62)"><Butterfly top="#fb923c" bottom="#fcd34d" body={INK} /></g>
            <g transform="translate(364 66) rotate(16) scale(0.5)"><Butterfly top={VIOLET} bottom="#f9a8d4" body={INK} /></g>
        </SceneFrame>
    );
}
