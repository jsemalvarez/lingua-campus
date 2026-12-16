import { Around, CardArt, edged, lineArt, lineWidth, polar } from "./cardArt";
import { Line } from "./pieces";
import { GOLD, GREEN, RED, round as r } from "./shapes";

const LIGHT_GOLD = "#fcd34d";

/** Una estrella en línea: cuatro puntas largas, cuatro cortas y un puntito entre cada dos. */
function GuidingStar({ rad, color }: { rad: number; color: string }) {
    const points = Array.from({ length: 16 }, (_, i) => {
        const length = i % 4 === 0 ? 1 : i % 4 === 2 ? 0.56 : 0.26;
        return polar((i * Math.PI) / 8 - Math.PI / 2, rad * length).join(",");
    });
    return (
        <>
            <polygon points={points.join(" ")} {...lineArt(color, lineWidth(rad))} />
            {[0, 1, 2, 3].map((i) => {
                const [x, y] = polar((i * Math.PI) / 2 + Math.PI / 4, rad * 0.78);
                return <circle key={i} cx={x} cy={y} r={rad > 30 ? 2.2 : 1.5} fill={color} />;
            })}
            <circle r={r(rad * 0.09)} fill="#ffffff" />
        </>
    );
}

/** Una corona en línea, de `2 × rad` de ancho. */
function LineCrown({ rad, color }: { rad: number; color: string }) {
    const at = (x: number, y: number) => `${r((x * rad) / 60)} ${r((y * rad) / 60)}`;
    const w = lineWidth(rad);
    const balls: [number, number, number][] = [[-58, -33, 0.075], [0, -47, 0.085], [58, -33, 0.075]];
    return (
        <>
            <path d={`M${at(-50, 32)} L${at(-58, -22)} L${at(-30, 6)} L${at(0, -36)} L${at(30, 6)} L${at(58, -22)} L${at(50, 32)} Z`} {...lineArt(color, w)} />
            <Line d={`M${at(-48, 47)} L${at(48, 47)}`} color={color} w={w + 0.4} />
            {balls.map(([x, y, size]) => (
                <circle key={x} cx={r((x * rad) / 60)} cy={r((y * rad) / 60)} r={r(rad * size)} fill={color} />
            ))}
            {[-24, 0, 24].map((x) => (
                <circle key={x} cx={r((x * rad) / 60)} cy={r((19 * rad) / 60)} r={r(rad * 0.07)} fill={LIGHT_GOLD} />
            ))}
        </>
    );
}

/** La corona dorada, con el forro rojo y sus piedras: la misma de los títulos, en grande. */
function GoldenCrown() {
    return (
        <>
            <path d="M-47 30 C-44 -14 44 -14 47 30 Z" fill="#b4233c" />
            <Line d="M-22 -2 C-26 8 -27 18 -27 28 M22 -2 C26 8 27 18 27 28" color="#7f1d33" w={2.4} opacity={0.6} />
            <path d="M-52 40 L-61 -20 L-31 11 L0 -38 L31 11 L61 -20 L52 40 Z" fill={GOLD} {...edged()} />
            <path d="M0 -30 L26 13 L31 17 L55 -8 L48 37 H0 Z" fill="#e09a00" opacity={0.55} />
            <Line d="M-46 26 L-51 0" color="#fff3c4" w={3.4} opacity={0.85} />
            <path d="M0 2 L8 13 L0 25 L-8 13 Z" fill="#38bdf8" {...edged(1.6, "#fff3c4")} />
            <circle cx={-27} cy={25} r={4.2} fill="#f472b6" />
            <circle cx={27} cy={25} r={4.2} fill="#f472b6" />
            <rect x={-56} y={38} width={112} height={20} rx={7} fill={GOLD} {...edged()} />
            <circle cy={48} r={5.8} fill={RED} />
            <circle cx={-24} cy={48} r={4.6} fill={GREEN} />
            <circle cx={24} cy={48} r={4.6} fill={GREEN} />
            {[-41, -12, 12, 41].map((x) => (
                <circle key={x} cx={x} cy={48} r={2} fill="#fff7d6" />
            ))}
            <circle cx={-61} cy={-26} r={7} fill={LIGHT_GOLD} {...edged(2.6)} />
            <circle cx={61} cy={-26} r={7} fill={LIGHT_GOLD} {...edged(2.6)} />
            <circle cy={-45} r={8} fill={RED} {...edged(2.6)} />
        </>
    );
}

/** Reyes, en la tarjeta del saludo: tres coronas, como los tres Reyes, y las estrellas que los guían. */
export function ReyesArt({ width }: { width: number }) {
    return (
        <CardArt width={width}>
            <Around spot="topLeft" motion="bloom"><GuidingStar rad={50} color={LIGHT_GOLD} /></Around>
            <Around spot="topRight" motion="hatch" tilt={12}><LineCrown rad={40} color="#f9a8d4" /></Around>
            <Around spot="right" motion="bloom"><GuidingStar rad={30} color="#c4b5fd" /></Around>
            <Around spot="bottomLeft" motion="hatch" tilt={-12}><LineCrown rad={29} color="#7dd3fc" /></Around>
            <Around spot="top" motion="bloom"><GuidingStar rad={21} color="#5fd3b5" /></Around>
            <g transform="translate(172 170)"><GoldenCrown /></g>
        </CardArt>
    );
}
