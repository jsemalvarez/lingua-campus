import { Around, CardArt, EDGE, edged, lineArt, lineWidth, polar } from "./cardArt";
import { Line } from "./pieces";
import { round as r } from "./shapes";

const POLLEN = "#fcd34d";

/** Una mariposa en línea que mueve las alas. */
function LineButterfly({ rad, top, bottom }: { rad: number; top: string; bottom: string }) {
    const scale = rad / 20;
    const w = r(lineWidth(rad) / scale);
    return (
        <g transform={`scale(${r(scale)})`}>
            <g className="season-flap">
                {[-1, 1].map((side) => (
                    <g key={side}>
                        <ellipse cx={side * 9.5} cy={-6} rx={9} ry={11} transform={`rotate(${side * 25} ${side * 9.5} -6)`} {...lineArt(top, w)} />
                        <ellipse cx={side * 7} cy={9.5} rx={5.6} ry={6.6} transform={`rotate(${side * -20} ${side * 7} 9.5)`} {...lineArt(bottom, w)} />
                        <circle cx={side * 10.5} cy={-7} r={2.2} fill={bottom} />
                    </g>
                ))}
            </g>
            <Line d="M0 -10 V14" color="#ffffff" w={r(w * 1.25)} />
            <Line d="M0 -10 C-2 -15 -4 -17.5 -6.5 -18.5 M0 -10 C2 -15 4 -17.5 6.5 -18.5" color="#ffffff" w={r(w * 0.8)} />
        </g>
    );
}

/** Una florcita en línea, de cinco pétalos. */
function LineFlower({ rad, color }: { rad: number; color: string }) {
    const at = (x: number, y: number) => `${r(rad * x)} ${r(rad * y)}`;
    const petal = `M${at(0.2, 0)} C${at(0.36, -0.46)} ${at(1.06, -0.42)} ${at(1, 0)} C${at(1.06, 0.42)} ${at(0.36, 0.46)} ${at(0.2, 0)} Z`;
    return (
        <>
            {[0, 1, 2, 3, 4].map((i) => (
                <path key={i} d={petal} transform={`rotate(${i * 72 - 90})`} {...lineArt(color, lineWidth(rad))} />
            ))}
            <circle r={r(rad * 0.17)} fill={POLLEN} />
        </>
    );
}

/** Una flor llena, con el borde claro por afuera; `radius` es el de cada pétalo. */
function Bloom({ x, y, radius, color, center }: { x: number; y: number; radius: number; color: string; center: string }) {
    const petals = [0, 1, 2, 3, 4].map((i) => polar(-Math.PI / 2 + (i * 2 * Math.PI) / 5, radius * 1.15));
    return (
        <g transform={`translate(${x} ${y})`}>
            {petals.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={radius + 2.6} fill={EDGE} />)}
            {petals.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={radius} fill={color} />)}
            <circle r={r(radius * 0.72)} fill={center} />
        </g>
    );
}

/** La maceta con sus tres flores. */
function FlowerPot() {
    return (
        <>
            <Line d="M172 190 C172 170 171 152 172 132 M168 190 C164 174 150 168 140 158 M176 190 C181 172 196 166 206 156" color="#22c55e" w={4.6} />
            <path d="M170 178 C156 180 144 174 141 184 C150 192 164 190 170 178 Z M175 172 C188 174 199 167 203 177 C195 186 181 184 175 172 Z" fill="#4ade80" />
            <Bloom x={135} y={150} radius={11.5} color="#fbbf24" center="#fff7d6" />
            <Bloom x={210} y={148} radius={11.5} color="#a78bfa" center="#fef3c7" />
            <Bloom x={172} y={120} radius={16.5} color="#f472b6" center="#fde68a" />
            <path d="M138 196 H206 L198 224 C197 228 194 230 190 230 H154 C150 230 147 228 146 224 Z" fill="#d9703a" {...edged()} />
            <rect x={131} y={184} width={82} height={15} rx={5} fill="#e8834b" {...edged()} />
            <Line d="M153 208 L156 222" color="#ffd9bf" w={3} opacity={0.6} />
        </>
    );
}

/**
 * Primavera, en la tarjeta del saludo: la maceta florecida y mariposas. Las
 * flores de alrededor son sólo dos, para que no se confunda con la de Pascuas.
 */
export function SpringArt({ width }: { width: number }) {
    return (
        <CardArt width={width} dots={[[130, 100], [232, 116], [24, 112], [318, 104], [112, 226], [270, 232]]}>
            <Around spot="topLeft" motion="hatch" tilt={-14}><LineButterfly rad={44} top="#7dd3fc" bottom="#c4b5fd" /></Around>
            <Around spot="topRight" motion="hatch" tilt={16}><LineButterfly rad={33} top="#fdba74" bottom={POLLEN} /></Around>
            <Around spot="right" motion="bloom"><LineFlower rad={27} color="#f9a8d4" /></Around>
            <Around spot="bottomLeft" motion="hatch" tilt={-18}><LineButterfly rad={24} top="#5fd3b5" bottom="#bef264" /></Around>
            <Around spot="top" motion="bloom"><LineFlower rad={19} color="#c4b5fd" /></Around>
            <FlowerPot />
        </CardArt>
    );
}
