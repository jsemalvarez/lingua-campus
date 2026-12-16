"use client";

import { GhostShape, Line } from "./pieces";
import { Halo, SceneFrame, Stars, VerticalGradient, useSvgId, type SceneProps } from "./sceneKit";
import { CORAL, round as r } from "./shapes";

/** La noche: la casa, el árbol, los murciélagos y la loma de adelante. */
const INK = "#160d33";
const MOON = "#fde68a";
const FIRE = "#fef08a";

/** Los cráteres de la luna: [x, y, radio]. */
const CRATERS = [[382, 44, 7], [440, 48, 5], [376, 72, 4], [438, 78, 6]];
/** Los murciélagos: [x, y, tamaño, giro]. */
const BATS = [[312, 54, 0.95, -8], [346, 26, 0.7, 10], [478, 34, 0.8, 8], [246, 62, 0.6, 0]];
const FENCE = [486, 500, 514, 528, 542, 556];
/** Los caramelos del pasto: [x, y, tamaño, giro, color]. */
const CANDIES: [number, number, number, number, string][] = [
    [262, 157, 0.55, -18, "#5fd3b5"], [330, 154, 0.6, 14, "#f472b6"], [386, 158, 0.5, -10, "#fcd34d"], [64, 156, 0.5, 20, "#a5b4fc"],
];

/** Una ventana prendida, con su cruz. */
function Lit({ x, y, width, height, delay }: { x: number; y: number; width: number; height: number; delay: number }) {
    return (
        <>
            <rect x={x} y={y} width={width} height={height} rx={1} fill="#fbbf24" />
            <rect className="season-glow" x={x - 2} y={y - 2} width={width + 4} height={height + 4} rx={2} fill={MOON} style={{ animationDelay: `${delay}s` }} />
            <Line d={`M${r(x + width / 2)} ${y} V${y + height} M${x} ${r(y + height / 2)} H${x + width}`} color={INK} w={1.2} />
        </>
    );
}

function House() {
    return (
        <>
            <path d="M372 124 V76 L366 76 L396 48 L408 58 V40 L403 40 L419 16 L435 40 L430 40 V66 L440 66 L456 84 L450 84 V124 Z" fill={INK} />
            <Line d="M419 16 V8 M419 9 L427 11" color={INK} w={1.8} />
            <path d="M381 60 V48 H388 V54 Z" fill={INK} />
            <Lit x={384} y={80} width={10} height={12} delay={0} />
            <Lit x={413} y={46} width={11} height={13} delay={0.8} />
            <Lit x={432} y={88} width={9} height={11} delay={1.7} />
            <path d="M404 124 V104 A8 8 0 0 1 420 104 V124 Z" fill={CORAL} />
            <circle cx={416} cy={113} r={1.1} fill={INK} />
        </>
    );
}

/** Una calabaza con centro en (x, y): con cara, está prendida por dentro y sonríe. */
function Pumpkin({ x, y, scale, face = false }: { x: number; y: number; scale: number; face?: boolean }) {
    return (
        <g transform={`translate(${x} ${y}) scale(${scale})`}>
            <Line d="M0 -48 C1 -58 7 -65 15 -68" color="#16a34a" w={8} />
            <ellipse rx={64} ry={50} fill={CORAL} />
            <ellipse cx={-30} cy={-14} rx={14} ry={22} fill="#fdba74" opacity={0.35} />
            <Line
                d="M0 -50 C-22 -44 -22 44 0 50 M0 -50 C22 -44 22 44 0 50 M-32 -43 C-60 -28 -60 28 -32 43 M32 -43 C60 -28 60 28 32 43"
                color="#c2410c"
                w={3}
                opacity={0.5}
            />
            {face && (
                <path
                    d="M-34 -6 L-12 -6 L-23 -28 Z M12 -6 L34 -6 L23 -28 Z M-38 8 Q0 48 38 8 Q27 17 17 14 L12 22 L6 16 L-6 16 L-12 22 L-17 14 Q-27 17 -38 8 Z"
                    fill={FIRE}
                />
            )}
        </g>
    );
}

/** Halloween: la casa en la loma contra la luna llena, calabazas que sonríen y un fantasmita. Sin nada de miedo: lo ven chicos de seis años. */
export function HalloweenScene(props: SceneProps) {
    const sky = `halloween-cielo-${useSvgId()}`;
    return (
        <SceneFrame label="La noche de Halloween: la casa en la loma, la luna llena, las calabazas prendidas y un fantasmita" {...props}>
            <defs>
                <VerticalGradient id={sky} y1={0} y2={130} stops={[[0, "#150c36"], [0.55, "#43208a"], [1, "#8b5cf6"]]} />
            </defs>
            <rect width={560} height={170} fill={`url(#${sky})`} />
            <Stars at={[
                [24, 20, 1.2, 0], [104, 30, 1], [150, 14, 1.3, 1.2], [214, 40, 1], [262, 16, 1.2, 2],
                [320, 30, 1], [500, 22, 1.2, 0.7], [540, 54, 1], [478, 60, 1],
            ]} />
            <Halo x={404} y={62} radius={92} color={MOON} />
            <circle cx={404} cy={62} r={46} fill={MOON} />
            {CRATERS.map(([x, y, radius]) => <circle key={x} cx={x} cy={y} r={radius} fill="#f5cf5b" opacity={0.7} />)}
            {BATS.map(([x, y, size, turn]) => (
                <path
                    key={x}
                    d="M0 2 C-3 -2 -6 -3 -8 -1 C-10 -5 -14 -6 -18 -3 C-15 -2 -14 1 -15 4 C-12 2 -9 3 -8 6 C-6 3 -3 3 0 6 C3 3 6 3 8 6 C9 3 12 2 15 4 C14 1 15 -2 18 -3 C14 -6 10 -5 8 -1 C6 -3 3 -2 0 2 Z M-2.6 0.5 L-2.2 -4 L-0.8 -1.6 L0.8 -1.6 L2.2 -4 L2.6 0.5 Z"
                    fill={INK}
                    transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}
                />
            ))}

            <path d="M0 130 Q90 112 190 126 Q300 138 360 122 Q410 110 470 122 Q520 130 560 124 V170 H0 Z" fill="#2a1658" />
            <House />
            {/* El árbol pelado. */}
            <Line
                d="M44 136 C46 112 42 96 46 74 M45 100 C34 92 28 82 26 66 M32 84 L20 78 M46 88 C58 80 64 70 66 54 M60 72 L74 68 M46 76 C44 64 40 56 42 42 M43 60 L34 50 M45 70 L54 46"
                color={INK}
                w={4}
            />
            <Line d="M26 66 L20 56 M66 54 L62 44 M66 56 L76 48 M42 42 L38 34 M54 46 L58 36" color={INK} w={2.2} />
            {FENCE.map((x) => <path key={x} d={`M${x - 3} 134 V112 L${x} 107 L${x + 3} 112 V134 Z`} fill={INK} />)}
            <Line d="M480 117 H560 M480 127 H560" color={INK} w={2.4} />
            <path d="M0 146 Q140 130 300 146 T560 140 V170 H0 Z" fill={INK} />

            <g transform="translate(286 96)">
                <g className="season-bob">
                    <g transform="rotate(6) scale(1.9)"><GhostShape line="#c4b5fd" w={0.5} /></g>
                </g>
            </g>
            <Halo x={172} y={130} radius={56} color="#fb923c" delay={0.4} />
            <Halo x={228} y={144} radius={34} color="#fb923c" delay={1.3} />
            <Halo x={454} y={144} radius={38} color="#fb923c" delay={2} />
            <Pumpkin x={172} y={130} scale={0.5} face />
            <Pumpkin x={112} y={144} scale={0.28} />
            <Pumpkin x={228} y={144} scale={0.3} face />
            <Pumpkin x={486} y={146} scale={0.27} />
            <Pumpkin x={454} y={144} scale={0.34} face />
            {CANDIES.map(([x, y, size, turn, color]) => (
                <g key={x} transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
                    <path d="M-9 0 L-19 -7 L-17 0 L-19 7 Z M9 0 L19 -7 L17 0 L19 7 Z" fill={color} />
                    <circle r={10} fill={color} />
                    <Line d="M-5 -6 C-1 -2 1 2 5 6" color="#ffffff" w={2.4} opacity={0.65} />
                </g>
            ))}
        </SceneFrame>
    );
}
