"use client";

import { Egg, Line } from "./pieces";
import { Cloud, SceneFrame, Stars, VerticalGradient, useSvgId, type SceneProps } from "./sceneKit";
import { round as r } from "./shapes";

const PINK = "#f472b6";
const BLUSH = "#f9a8d4";
const CARAMEL = "#fcd34d";
/** El mimbre de la canasta. */
const WICKER = "#92400e";

/** Los mechones de pasto, por su lugar a lo ancho. */
const TUFTS = [10, 46, 96, 208, 246, 356, 398, 508, 540];
const DAISIES: [number, number, string][] = [
    [26, 158, "#ffffff"], [102, 161, "#fbcfe8"], [252, 160, "#ffffff"], [410, 161, "#fbcfe8"], [486, 160, "#ffffff"],
];

/** Un huevo de `height` de alto, con centro en (x, y). */
function PaintedEgg({ x, y, height, color, tilt = 0 }: { x: number; y: number; height: number; color: string; tilt?: number }) {
    return (
        <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${r(height / 31)}) translate(-18 -19)`}>
            <Egg color={color} />
        </g>
    );
}

/** El conejo sentado: la cabeza tiene centro en (0, 0) y radio 32. */
function Rabbit() {
    return (
        <>
            {[-1, 1].map((side) => (
                <g key={side} transform={`rotate(${side * 10} ${side * 14} -52)`}>
                    <ellipse cx={side * 14} cy={-52} rx={11} ry={34} fill="#f8fafc" />
                    <ellipse cx={side * 14} cy={-50} rx={5} ry={24} fill={BLUSH} />
                </g>
            ))}
            <ellipse cy={66} rx={37} ry={46} fill="#f1f5f9" />
            <ellipse cy={72} rx={23} ry={32} fill="#ffffff" />
            <ellipse cx={-22} cy={104} rx={17} ry={10} fill="#e2e8f0" />
            <ellipse cx={22} cy={104} rx={17} ry={10} fill="#e2e8f0" />
            <circle r={32} fill="#f8fafc" />
            {[-1, 1].map((side) => (
                <g key={side}>
                    <ellipse cx={side * 13} cy={47} rx={7} ry={12} fill="#e2e8f0" transform={`rotate(${side * -24} ${side * 13} 47)`} />
                    <circle cx={side * 11} cy={-4} r={3.6} fill="#1e293b" />
                    <circle cx={side * 11 + 1} cy={-5.2} r={1.2} fill="#ffffff" />
                    <circle cx={side * 19} cy={8} r={5} fill={BLUSH} opacity={0.6} />
                </g>
            ))}
            <path d="M-3.5 5.5 L3.5 5.5 L0 9.5 Z" fill={PINK} />
            <Line d="M0 9.5 L0 13 M0 13 C-3 16 -6 15 -7 13 M0 13 C3 16 6 15 7 13" color="#94a3b8" w={1.8} />
            <Line d="M-24 6 L-38 3 M-24 10 L-38 12 M24 6 L38 3 M24 10 L38 12" color="#94a3b8" w={1.3} />
        </>
    );
}

/** El huevo de chocolate con su moño: 96 de ancho por 124 de alto, con centro en (0, 0). */
function ChocolateEgg() {
    return (
        <g transform="translate(-250 -150)">
            <path d="M250 88 C278.8 88 298 122.1 298 159.3 C298 194.64 276.4 212 250 212 C223.6 212 202 194.64 202 159.3 C202 122.1 221.2 88 250 88 Z" fill="#7c3f1d" />
            <path d="M232 106 C239.2 106 244 117 244 129 C244 140.4 238.6 146 232 146 C225.4 146 220 140.4 220 129 C220 117 224.8 106 232 106 Z" fill="#a0522d" opacity={0.55} />
            <Line d="M207 168 L219 154 L231 168 L243 154 L255 168 L267 154 L279 168 L292 154" color={CARAMEL} w={5} />
            <Line d="M212 142 L222 134 L232 142 L242 134 L252 142 L262 134 L272 142 L282 134 L288 140" color={CARAMEL} w={2.6} opacity={0.85} />
            <path d="M250 90 C236 74 222 80 230 95 C238 99 246 95 250 90 Z M250 90 C264 74 278 80 270 95 C262 99 254 95 250 90 Z" fill={PINK} />
            <circle cx={250} cy={90} r={5} fill="#ec4899" />
        </g>
    );
}

function Basket() {
    return (
        <>
            <Line d="M-27 -6 C-25 -46 25 -46 27 -6" color={WICKER} w={4} />
            <PaintedEgg x={-13} y={-10} height={22} color={PINK} tilt={-14} />
            <PaintedEgg x={13} y={-10} height={22} color="#34d399" tilt={14} />
            <PaintedEgg x={0} y={-13} height={25} color="#fbbf24" />
            <path d="M-31 -6 H31 L25 22 H-25 Z" fill="#c98a4b" />
            <Line d="M-28.5 3 H28.5 M-27 12.5 H27 M-18 -5 L-14.5 21 M-6 -5 L-5 21 M6 -5 L5 21 M18 -5 L14.5 21" color={WICKER} w={1.5} opacity={0.6} />
            <rect x={-33} y={-9} width={66} height={6} rx={3} fill="#a16207" />
        </>
    );
}

/** Pascuas: un jardín al amanecer, con el conejo, el huevo de chocolate y los huevos escondidos en el pasto. */
export function EasterScene(props: SceneProps) {
    const sky = `pascuas-cielo-${useSvgId()}`;
    return (
        <SceneFrame label="El jardín al amanecer: el conejo, el huevo de chocolate y los huevos pintados en el pasto" {...props}>
            <defs>
                <VerticalGradient id={sky} y1={0} y2={122} stops={[[0, "#4338ca"], [0.45, "#a78bfa"], [0.8, "#fbcfe8"], [1, "#fef3c7"]]} />
            </defs>
            <rect width={560} height={170} fill={`url(#${sky})`} />
            <Stars at={[[42, 16, 1.2, 0], [214, 14, 1, 1.1], [330, 24, 1.2, 1.9], [506, 12, 1, 0.5]]} />
            <Cloud x={84} y={44} scale={0.9} color="#fdf2f8" opacity={0.75} />
            <Cloud x={386} y={34} scale={1.1} color="#fdf2f8" opacity={0.7} />
            <Cloud x={528} y={58} scale={0.7} color="#fdf2f8" opacity={0.6} />

            <path d="M0 118 Q96 84 200 110 T400 102 T560 110 V170 H0 Z" fill="#5bbf95" />
            <path d="M0 138 Q130 106 270 130 T560 122 V170 H0 Z" fill="#2fa37a" />
            <g transform="translate(146 88) scale(0.64)"><Rabbit /></g>
            <ellipse cx={298} cy={152} rx={36} ry={5} fill="#14532d" opacity={0.25} />
            <g transform="translate(298 111) scale(0.66)"><ChocolateEgg /></g>
            <g transform="translate(452 136)"><Basket /></g>

            {/* El pasto de adelante, que tapa los pies de todo. */}
            <path d="M0 156 Q70 142 150 153 T320 151 T470 154 T560 148 V170 H0 Z" fill="#15803d" />
            {TUFTS.map((x, i) => {
                const y = 158 + (i % 3) * 3;
                return <Line key={x} d={`M${x} ${y} q-2 -8 -5 -10 M${x} ${y} q0 -9 1 -13 M${x} ${y} q2 -7 6 -9`} color="#86efac" w={1.5} opacity={0.8} />;
            })}
            <PaintedEgg x={58} y={146} height={25} color="#38bdf8" tilt={-16} />
            <PaintedEgg x={214} y={149} height={22} color="#fbbf24" tilt={12} />
            <PaintedEgg x={372} y={150} height={23} color="#c084fc" tilt={-10} />
            <PaintedEgg x={520} y={149} height={24} color={PINK} tilt={14} />
            {DAISIES.map(([x, y, color]) => (
                <g key={x} transform={`translate(${x} ${y})`} fill={color}>
                    <circle cx={-2} r={1.7} />
                    <circle cx={2} r={1.7} />
                    <circle cy={-2} r={1.7} />
                    <circle cy={2} r={1.7} />
                    <circle r={1.4} fill="#fde68a" />
                </g>
            ))}
        </SceneFrame>
    );
}
