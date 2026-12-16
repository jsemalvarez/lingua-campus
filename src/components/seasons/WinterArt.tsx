import { Around, CardArt, EDGE, edged, lineWidth, polar } from "./cardArt";
import { Line } from "./pieces";
import { RED, round as r } from "./shapes";

/** Un copo en línea, con un puntito entre cada dos brazos; los grandes llevan doble ramita. */
function LineFlake({ rad, color }: { rad: number; color: string }) {
    const arms = Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3 + Math.PI / 6);
    const branches = rad > 24 ? [[0.88, 0.22, 0.66], [0.56, 0.2, 0.36]] : [[0.88, 0.22, 0.66]];
    const d = arms.map((angle) => {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        /** Un punto del brazo: a qué distancia del centro y cuánto hacia el costado. */
        const at = (along: number, side: number) => `${r(rad * (c * along - s * side))} ${r(rad * (s * along + c * side))}`;
        return `M0 0 L${at(1, 0)} ${branches.map(([tip, side, base]) => `M${at(tip, side)} L${at(base, 0)} L${at(tip, -side)}`).join(" ")}`;
    });
    return (
        <>
            <Line d={d.join(" ")} color={color} w={lineWidth(rad)} />
            {arms.map((angle, i) => {
                const [x, y] = polar(angle + Math.PI / 6, rad * 0.66);
                return <circle key={i} cx={x} cy={y} r={rad > 30 ? 2.2 : 1.5} fill={color} />;
            })}
        </>
    );
}

const HANDLE = "M44 -18 H56 C74 -18 74 28 52 28 H42";

/** La taza de los títulos, en grande: chocolate caliente con dos malvaviscos. */
function HotChocolate() {
    return (
        <>
            <Line d={HANDLE} color={EDGE} w={15} />
            <Line d={HANDLE} color={RED} w={9.4} />
            <path d="M-47 -38 H47 V30 C47 47 36 58 20 58 H-20 C-36 58 -47 47 -47 30 Z" fill={RED} {...edged()} />
            <Line d="M-39 -30 V26 C-39 38 -32 47 -22 50" color="#ffffff" w={3.4} opacity={0.35} />
            <ellipse cy={-38} rx={47} ry={10} fill="#5b2c12" {...edged()} />
            <rect x={-31} y={-56} width={28} height={21} rx={7} transform="rotate(-8 -16 -45)" fill="#ffffff" {...edged(1.6, "#cbd5e1")} />
            <rect x={2} y={-54} width={26} height={20} rx={7} transform="rotate(9 16 -44)" fill="#fff7ed" {...edged(1.6, "#cbd5e1")} />
            <path d="M0 34 C-28 16 -20 -8 0 6 C20 -8 28 16 0 34 Z" fill="#ffffff" />
            <Line d="M-14 -68 C-24 -78 -4 -84 -13 -96 M14 -68 C4 -78 24 -84 15 -96" color={EDGE} w={4} opacity={0.6} />
        </>
    );
}

/** Invierno, en la tarjeta del saludo: la taza de chocolate y los copos. */
export function WinterArt({ width }: { width: number }) {
    return (
        <CardArt width={width}>
            <Around spot="topLeft" motion="bloom"><LineFlake rad={50} color="#bae6fd" /></Around>
            <Around spot="topRight" motion="bloom"><LineFlake rad={38} color="#c4b5fd" /></Around>
            <Around spot="right" motion="bloom"><LineFlake rad={28} color="#7dd3fc" /></Around>
            <Around spot="bottomLeft" motion="bloom"><LineFlake rad={26} color="#f0f9ff" /></Around>
            <Around spot="top" motion="bloom"><LineFlake rad={19} color="#5fd3b5" /></Around>
            <g transform="translate(166 168)"><HotChocolate /></g>
        </CardArt>
    );
}
