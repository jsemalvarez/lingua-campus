import { Around, CardArt, EDGE, edged, lineArt, lineWidth } from "./cardArt";
import { GHOST, Line } from "./pieces";
import { CORAL, round as r } from "./shapes";

/** El borde de la cara de la calabaza. */
const FACE = "#9a3412";
const LIT = "#fef08a";
const SUGAR = "#fcd34d";

/** El fantasmita en línea, que sonríe. */
function LineGhost({ rad, color }: { rad: number; color: string }) {
    const scale = rad / 12;
    const w = r(lineWidth(rad) / scale);
    return (
        <g transform={`scale(${r(scale)})`}>
            <path d={GHOST} {...lineArt(color, w)} />
            {[-1, 1].map((side) => (
                <g key={side}>
                    <circle cx={side * 2.9} cy={-2.6} r={1.25} fill={color} />
                    <circle cx={side * 5} cy={0.8} r={1} fill="#f9a8d4" opacity={0.8} />
                </g>
            ))}
            <Line d="M-2 1.2 Q0 3.4 2 1.2" color={color} w={r(w * 0.85)} />
        </g>
    );
}

/** Un caramelo en línea, con su espiral. */
function LineCandy({ rad, color }: { rad: number; color: string }) {
    const scale = rad / 19;
    const w = r(lineWidth(rad) / scale);
    return (
        <g transform={`scale(${r(scale)})`}>
            <path d="M-9 0 L-19 -7.5 L-16.5 0 L-19 7.5 Z M9 0 L19 -7.5 L16.5 0 L19 7.5 Z" {...lineArt(color, w)} />
            <circle r={9.5} {...lineArt(color, w)} />
            <Line d="M0 0 C2 -2.5 5 0 3 3 C0 6.5 -6 3 -5 -2 C-4 -6.5 2 -7 5 -4.5" color={SUGAR} w={r(w * 0.9)} />
        </g>
    );
}

const STEM = "M0 -44 C0 -56 5 -64 14 -68";

/** La calabaza de los títulos, en grande: con ojos redondos y un solo diente, para que no asuste a los más chicos. */
function HappyPumpkin() {
    return (
        <>
            <Line d={STEM} color={EDGE} w={15} />
            <Line d={STEM} color="#16a34a" w={9.4} />
            <ellipse rx={66} ry={50} fill={CORAL} {...edged()} />
            <ellipse rx={40} ry={49} fill="#fb8533" />
            <ellipse rx={17} ry={48.5} fill="#ffa057" opacity={0.75} />
            <Line d="M0 -49 C-22 -43 -22 43 0 49 M0 -49 C22 -43 22 43 0 49 M-32 -43 C-58 -28 -58 28 -32 43 M32 -43 C58 -28 58 28 32 43" color="#c2410c" w={2.6} opacity={0.45} />
            {[-23, 23].map((x) => (
                <g key={x}>
                    <ellipse cx={x} cy={-13} rx={8.5} ry={11.5} fill={LIT} {...edged(2, FACE)} />
                    <circle cx={x + 2} cy={-10} r={3.6} fill={FACE} />
                </g>
            ))}
            <path d="M-33 10 C-18 17 18 17 33 10 C30 30 14 37 0 37 C-14 37 -30 30 -33 10 Z" fill={LIT} {...edged(2, FACE)} />
            <path d="M4 15 H16 V23 H4 Z" fill="#fb8533" {...edged(2, FACE)} />
            <ellipse cx={-41} cy={5} rx={6} ry={4.4} fill="#fca5a5" opacity={0.7} />
            <ellipse cx={41} cy={5} rx={6} ry={4.4} fill="#fca5a5" opacity={0.7} />
        </>
    );
}

/** Halloween, en la tarjeta del saludo: la calabaza que sonríe, dos fantasmitas que flotan y caramelos. */
export function HalloweenArt({ width }: { width: number }) {
    return (
        <CardArt width={width}>
            <Around spot="topLeft" motion="float" tilt={-8}><LineGhost rad={46} color={EDGE} /></Around>
            <Around spot="topRight" motion="hatch" tilt={-22}><LineCandy rad={38} color="#f9a8d4" /></Around>
            <Around spot="right" motion="float" tilt={8}><LineGhost rad={27} color="#c4b5fd" /></Around>
            <Around spot="bottomLeft" motion="hatch" tilt={20}><LineCandy rad={27} color="#5fd3b5" /></Around>
            <Around spot="top" motion="hatch" tilt={-14}><LineCandy rad={19} color="#fdba74" /></Around>
            <g transform="translate(172 176)"><HappyPumpkin /></g>
        </CardArt>
    );
}
