import { CANOPY, LIGHT_PANELS } from "./BeachUmbrella";
import { Around, CardArt, EDGE, edged, lineArt, lineWidth, polar } from "./cardArt";
import { Line } from "./pieces";
import { RED, round as r } from "./shapes";

const SUN = "#fcd34d";
const CREAM = "#fff7ed";

/** El sol en línea: seis rayos y, entre ellos, seis puntitos. */
function LineSun({ rad, color }: { rad: number; color: string }) {
    const w = lineWidth(rad);
    return (
        <>
            <circle r={r(rad * 0.44)} {...lineArt(color, w)} />
            {Array.from({ length: 6 }, (_, i) => {
                const angle = (i * Math.PI) / 3;
                const [x, y] = polar(angle + Math.PI / 6, rad * 0.76);
                return (
                    <g key={i}>
                        <Line d={`M${polar(angle, rad * 0.62).join(" ")} L${polar(angle, rad).join(" ")}`} color={color} w={w + 0.2} />
                        <circle cx={x} cy={y} r={rad > 30 ? 2.3 : 1.6} fill={color} />
                    </g>
                );
            })}
        </>
    );
}

/** Una estrella de mar en línea, con las puntas redondas y puntitos en cada brazo. */
function Starfish({ rad, color, accent }: { rad: number; color: string; accent: string }) {
    const arms = [0, 1, 2, 3, 4].map((i) => -Math.PI / 2 + (i * 2 * Math.PI) / 5);
    const at = (angle: number, distance: number) => polar(angle, rad * distance).join(" ");
    /** De un lado de la punta al otro, y por el hueco hasta la punta que sigue. */
    const outline = arms.map((a) => `Q${at(a, 1.1)} ${at(a + 0.19, 0.86)} Q${at(a + Math.PI / 5, 0.3)} ${at(a + (2 * Math.PI) / 5 - 0.19, 0.86)}`);
    return (
        <>
            <path d={`M${at(arms[0] - 0.19, 0.86)} ${outline.join(" ")} Z`} {...lineArt(color, lineWidth(rad))} />
            {arms.map((a) =>
                [[0.34, 0.055], [0.6, 0.045]].map(([distance, size]) => {
                    const [x, y] = polar(a, rad * distance);
                    return <circle key={`${a}-${distance}`} cx={x} cy={y} r={r(rad * size)} fill={accent} />;
                })
            )}
            <circle r={r(rad * 0.07)} fill={accent} />
        </>
    );
}

/** Un caracol de los de abanico, en línea. */
function Shell({ rad, color }: { rad: number; color: string }) {
    const at = (x: number, y: number) => `${r((x * rad) / 20)} ${r((y * rad) / 20)}`;
    const w = lineWidth(rad);
    return (
        <>
            <path
                d={`M${at(-5, 14)} L${at(-18, -3)} C${at(-20, -9)} ${at(-14, -12)} ${at(-12, -10)} C${at(-11, -17)} ${at(-5, -18)} ${at(-4, -14)} C${at(-2, -19)} ${at(2, -19)} ${at(4, -14)} C${at(5, -18)} ${at(11, -17)} ${at(12, -10)} C${at(14, -12)} ${at(20, -9)} ${at(18, -3)} L${at(5, 14)} Z`}
                {...lineArt(color, w)}
            />
            <Line d={`M${at(-2.4, 12)} L${at(-10, -6)} M${at(0, 12)} L${at(0, -11)} M${at(2.4, 12)} L${at(10, -6)}`} color={color} w={w - 0.5} />
            <Line d={`M${at(-7, 17.5)} L${at(7, 17.5)}`} color={SUN} w={w + 0.4} />
        </>
    );
}

/** La sombrilla de los títulos, en grande, clavada en la arena y con una pelota al lado. */
function UmbrellaOnSand() {
    return (
        <>
            <path d="M106 228 Q140 199 172 200 Q208 199 240 228 Z" fill="#f0c36b" {...edged()} />
            {[[134, 219], [152, 212], [176, 221], [196, 211], [216, 220]].map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r={1.6} fill="#b7843a" opacity={0.7} />
            ))}
            <g transform="translate(170 150) rotate(-10) scale(4.7)">
                <Line d="M0 -1 L0 12.6" color={EDGE} w={1.15} />
                <path d={CANOPY} fill={RED} />
                <path d={LIGHT_PANELS} fill={CREAM} />
                <path d={CANOPY} fill="none" {...edged(0.64)} />
                <circle cy={-13} r={1} fill={SUN} {...edged(0.5)} />
            </g>
            <g transform="translate(216 209)">
                <circle r={13} fill="#38bdf8" {...edged(2.6)} />
                <path d="M0 -11.6 C-8 -7 -8 7 0 11.6 C-3 5 -3 -5 0 -11.6 Z M0 -11.6 C8 -7 8 7 0 11.6 C11 10 12 -9 0 -11.6 Z" fill={CREAM} opacity={0.95} />
            </g>
        </>
    );
}

/** Verano, en la tarjeta del saludo: la sombrilla y, alrededor, el sol, estrellas de mar y caracoles. */
export function BeachArt({ width }: { width: number }) {
    return (
        <CardArt width={width}>
            <Around spot="topLeft" motion="bloom"><LineSun rad={48} color={SUN} /></Around>
            <Around spot="topRight" motion="bloom" tilt={10}><Starfish rad={38} color="#fdba74" accent="#fb7185" /></Around>
            <Around spot="right" motion="hatch" tilt={14}><Shell rad={27} color="#f9a8d4" /></Around>
            <Around spot="bottomLeft" motion="bloom" tilt={-12}><Starfish rad={26} color="#7dd3fc" accent={SUN} /></Around>
            <Around spot="top" motion="hatch" tilt={-8}><Shell rad={18} color="#5fd3b5" /></Around>
            <UmbrellaOnSand />
        </CardArt>
    );
}
