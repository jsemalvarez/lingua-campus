import { Around, CardArt, edged, lineArt, lineWidth, polar } from "./cardArt";
import { Line } from "./pieces";
import { round as r } from "./shapes";

const CARAMEL = "#fcd34d";
const BOW = "#f472b6";

interface PopProps {
    rad: number;
    color: string;
    /** El color del centro de la flor, o el de los puntos del huevo. */
    accent: string;
}

/** Una flor en línea, de ocho pétalos con un puntito entre cada dos. */
function Flower({ rad, color, accent }: PopProps) {
    const half = r(rad * 0.24);
    const tip = r(rad * 0.98);
    const base = r(rad * 0.26);
    const petal = `M${base} 0 C${r(rad * 0.42)} ${-half} ${tip} ${r(-half * 1.15)} ${rad} 0 C${tip} ${r(half * 1.15)} ${r(rad * 0.42)} ${half} ${base} 0 Z`;
    return (
        <>
            {Array.from({ length: 8 }, (_, i) => {
                const [x, y] = polar(((i * 45 - 67.5) * Math.PI) / 180, rad * 0.93);
                return (
                    <g key={i}>
                        <path d={petal} transform={`rotate(${i * 45})`} {...lineArt(color, lineWidth(rad))} />
                        <circle cx={x} cy={y} r={rad > 30 ? 2.2 : 1.6} fill={color} />
                    </g>
                );
            })}
            <circle r={r(rad * 0.15)} fill={accent} />
        </>
    );
}

/** Un huevo pintado en línea, de `2 × rad` de alto: con un zigzag o con dos rayas. */
function LineEgg({ rad, color, accent, pattern }: PopProps & { pattern: "zigzag" | "stripes" }) {
    const wide = r(rad * 0.76);
    const w = rad > 30 ? 2.8 : 2.2;
    const shell =
        `M0 ${-rad} C${r(wide * 0.62)} ${-rad} ${wide} ${r(-rad * 0.36)} ${wide} ${r(rad * 0.22)} C${wide} ${r(rad * 0.74)} ${r(wide * 0.56)} ${rad} 0 ${rad} ` +
        `C${r(-wide * 0.56)} ${rad} ${-wide} ${r(rad * 0.74)} ${-wide} ${r(rad * 0.22)} C${-wide} ${r(-rad * 0.36)} ${r(-wide * 0.62)} ${-rad} 0 ${-rad} Z`;
    /** Una fila de puntos de lado a lado; `y`, `half` y `size`, en proporción al alto. */
    const dots = (y: number, half: number, count: number, size: number) =>
        Array.from({ length: count }, (_, i) => (
            <circle key={`${y}-${i}`} cx={r(wide * half * ((2 * i) / (count - 1) - 1))} cy={r(rad * y)} r={r(rad * size)} fill={accent} />
        ));
    const stripe = (y: number, half: number) => `M${r(-wide * half)} ${r(rad * y)} Q0 ${r(rad * (y + 0.1))} ${r(wide * half)} ${r(rad * y)}`;
    const zigzag = Array.from({ length: 7 }, (_, i) => `${i ? "L" : "M"}${r(wide * 0.86 * (i / 3 - 1))} ${r(rad * (i % 2 ? -0.06 : 0.18))}`).join(" ");
    return (
        <>
            <path d={shell} {...lineArt(color, w)} />
            {pattern === "zigzag" ? (
                <>
                    {dots(-0.44, 0.42, 3, 0.075)}
                    <Line d={zigzag} color={color} w={w} />
                    {dots(0.52, 0.5, 4, 0.075)}
                </>
            ) : (
                <>
                    <Line d={`${stripe(-0.26, 0.78)} ${stripe(0.48, 0.84)}`} color={color} w={w} />
                    {dots(0.16, 0.62, 4, 0.09)}
                </>
            )}
        </>
    );
}

/** El huevo de chocolate con su moño: 96 de ancho, con centro en (250, 150). */
function ChocolateEgg() {
    return (
        <>
            <path
                d="M250 88 C278.8 88 298 122.1 298 159.3 C298 194.64 276.4 212 250 212 C223.6 212 202 194.64 202 159.3 C202 122.1 221.2 88 250 88 Z"
                fill="#8a4a24"
                {...edged()}
            />
            <path d="M230 108 C237.2 108 242 118 242 127 C242 136.4 236.6 141 230 141 C223.4 141 218 136.4 218 127 C218 118 222.8 108 230 108 Z" fill="#b86a3a" opacity={0.6} />
            <Line d="M206 171 L219 156 L231 171 L243 156 L255 171 L267 156 L279 171 L293 156" color={CARAMEL} w={5} />
            {[[222, 185], [237, 187], [252, 187.5], [267, 187], [281, 184]].map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r={2.6} fill={CARAMEL} />
            ))}
            <path d="M250 90 C236 72 219 79 228 96 C237 101 246 96 250 90 Z M250 90 C264 72 281 79 272 96 C263 101 254 96 250 90 Z" fill={BOW} />
            <Line d="M249 92 C246 101 241 107 235 111 M251 92 C254 101 259 107 265 111" color={BOW} w={4.5} />
            <circle cx={250} cy={90} r={5.4} fill="#ec4899" />
        </>
    );
}

/**
 * Pascuas, en la tarjeta del saludo: el huevo de chocolate y, alrededor, tres
 * flores y dos huevos pintados (con más flores parecía primavera).
 */
export function EasterArt({ width }: { width: number }) {
    return (
        <CardArt width={width}>
            <Around spot="topLeft" motion="bloom"><Flower rad={52} color="#f9a8d4" accent={CARAMEL} /></Around>
            <Around spot="topRight" motion="hatch" tilt={14}><LineEgg rad={38} color="#fde68a" accent="#fb923c" pattern="zigzag" /></Around>
            <Around spot="right" motion="bloom"><Flower rad={30} color="#c4b5fd" accent={CARAMEL} /></Around>
            <Around spot="bottomLeft" motion="hatch" tilt={-14}><LineEgg rad={27} color="#7dd3fc" accent={CARAMEL} pattern="stripes" /></Around>
            <Around spot="top" motion="bloom"><Flower rad={20} color="#5fd3b5" accent={CARAMEL} /></Around>
            <g transform="translate(-54 26) scale(0.92)"><ChocolateEgg /></g>
        </CardArt>
    );
}
