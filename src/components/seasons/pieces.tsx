import { round as r } from "./shapes";

/**
 * Las piezas que se repiten en los dibujos de una temática: el mismo huevo cuelga
 * de la guirnalda, está junto al título y aparece en la escena. Cada dibujo las
 * ubica, las gira y las agranda.
 */

/** Un trazo redondeado, sin relleno. Sin color, toma el del texto. */
export function Line({ d, color = "currentColor", w, opacity, className }: { d: string; color?: string; w: number; opacity?: number; className?: string }) {
    return (
        <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" opacity={opacity} className={className} />
    );
}

// ─── Pascuas ─────────────────────────────────────────────────────────────────

/** Un huevo pintado, en una caja de 36 × 36 (mide 24 × 31, con centro en 18, 19). */
export function Egg({ color, line = "#ffffff" }: { color: string; line?: string }) {
    return (
        <>
            <path d="M18 3.5 C25.2 3.5 30 12.02 30 21.33 C30 30.16 24.6 34.5 18 34.5 C11.4 34.5 6 30.16 6 21.33 C6 12.02 10.8 3.5 18 3.5 Z" fill={color} />
            <Line d="M7.68 20.86 L11.12 17.76 L14.56 20.86 L18 17.76 L21.44 20.86 L24.88 17.76 L28.32 20.86" color={line} w={1.6} opacity={0.9} />
            <g fill={line} opacity={0.85}>
                <circle cx={13.8} cy={12.8} r={1.44} />
                <circle cx={22.2} cy={12.8} r={1.44} />
                <circle cx={18} cy={28.3} r={1.68} />
            </g>
        </>
    );
}

/** La cara del conejo, con las orejas: la cabeza tiene centro en (0, 0) y radio 8. */
export function BunnyHead({ line, w }: { line: string; w: number }) {
    return (
        <>
            {[-1, 1].map((side) => (
                <g key={side} transform={`rotate(${side * 9} ${side * 3.6} -12)`}>
                    <ellipse cx={side * 3.6} cy={-12} rx={2.9} ry={7.6} fill="#ffffff" stroke={line} strokeWidth={w} />
                    <ellipse cx={side * 3.6} cy={-11.6} rx={1.2} ry={5} fill="#f9a8d4" />
                </g>
            ))}
            <circle r={8} fill="#ffffff" stroke={line} strokeWidth={w} />
            {[-1, 1].map((side) => (
                <g key={side}>
                    <circle cx={side * 2.9} cy={-0.9} r={1.05} fill="#334155" />
                    <circle cx={side * 4.9} cy={2.2} r={1.4} fill="#f9a8d4" opacity={0.7} />
                </g>
            ))}
            <path d="M-1.1 1.7 L1.1 1.7 L0 3 Z" fill="#ec4899" />
        </>
    );
}

// ─── Otoño ───────────────────────────────────────────────────────────────────

/** Los colores de las hojas secas: el relleno y el borde. */
export const LEAF_COLORS = [
    { fill: "#ea580c", edge: "#9a3412" },
    { fill: "#f5b301", edge: "#a16207" },
    { fill: "#dc2626", edge: "#7f1d1d" },
    { fill: "#d97706", edge: "#92400e" },
];

/** El contorno de las hojas, de unos 20 de alto y con centro en (0, 0). */
export const PLANE_LEAF = "M0 -10.5 L2.3 -5.6 L6.4 -7.6 L5.6 -2.6 L10.4 -1.6 L6.6 2.4 L7.4 6.2 L2 5.4 L0 7.4 L-2 5.4 L-7.4 6.2 L-6.6 2.4 L-10.4 -1.6 L-5.6 -2.6 L-6.4 -7.6 L-2.3 -5.6 Z";
export const OVAL_LEAF = "M0 -10 C7 -6 7 4 0 9 C-7 4 -7 -6 0 -10 Z";

interface LeafProps {
    fill: string;
    edge: string;
    /** El grosor del borde y de las nervaduras. */
    w?: number;
}

/** Una hoja de plátano, de las de la plaza: centro en (0, 0), con el cabito para abajo. */
export function PlaneLeaf({ fill, edge, w = 1 }: LeafProps) {
    return (
        <>
            <path
                d={PLANE_LEAF}
                fill={fill}
                stroke={edge}
                strokeWidth={w}
                strokeLinejoin="round"
            />
            <Line d="M0 -6.5 L0 12 M0 3 L5 -2.4 M0 3 L-5 -2.4" color={edge} w={w} opacity={0.75} />
        </>
    );
}

/** Una hoja alargada, con el cabito para abajo. */
export function OvalLeaf({ fill, edge, w = 1 }: LeafProps) {
    return (
        <>
            <path d={OVAL_LEAF} fill={fill} stroke={edge} strokeWidth={w} strokeLinejoin="round" />
            <Line d="M0 -6.5 L0 12.5 M0 -1 L3 -3.6 M0 -1 L-3 -3.6 M0 4 L3.4 1 M0 4 L-3.4 1" color={edge} w={w} opacity={0.7} />
        </>
    );
}

// ─── Invierno ────────────────────────────────────────────────────────────────

/** Un copo de seis puntas con centro en (x, y). */
export function Snowflake({ x, y, radius, color, w }: { x: number; y: number; radius: number; color: string; w: number }) {
    const arms = Array.from({ length: 6 }, (_, i) => {
        const angle = (i * Math.PI) / 3 + Math.PI / 6;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        /** Un punto del brazo: a qué distancia del centro y cuánto hacia el costado. */
        const at = (along: number, side: number) =>
            `${r(x + (c * along - s * side) * radius)} ${r(y + (s * along + c * side) * radius)}`;
        return `M${at(0, 0)} L${at(1, 0)} M${at(0.9, 0.26)} L${at(0.62, 0)} L${at(0.9, -0.26)}`;
    });
    return <Line d={arms.join(" ")} color={color} w={w} />;
}

// ─── Primavera ───────────────────────────────────────────────────────────────

/** Una flor de cinco pétalos con centro en (x, y); `radius` es el de cada pétalo. */
export function Petals({ x, y, radius, color, center = "#fff7d6" }: { x: number; y: number; radius: number; color: string; center?: string }) {
    return (
        <>
            {Array.from({ length: 5 }, (_, i) => {
                const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
                return <circle key={i} cx={r(x + Math.cos(angle) * radius * 1.15)} cy={r(y + Math.sin(angle) * radius * 1.15)} r={radius} fill={color} />;
            })}
            <circle cx={x} cy={y} r={r(radius * 0.68)} fill={center} />
        </>
    );
}

/** Una mariposa con las alas abiertas: va de −18 a 18. El cuerpo, sin color, toma el del texto. */
export function Butterfly({ top, bottom, body = "currentColor" }: { top: string; bottom: string; body?: string }) {
    return (
        <>
            {[-1, 1].map((side) => (
                <g key={side}>
                    <ellipse cx={side * 9} cy={-6} rx={9} ry={11} fill={top} transform={`rotate(${side * 25} ${side * 9} -6)`} />
                    <ellipse cx={side * 7} cy={9} rx={6} ry={7} fill={bottom} transform={`rotate(${side * -20} ${side * 7} 9)`} />
                    <circle cx={side * 10} cy={-7} r={3} fill="#ffffff" opacity={0.55} />
                </g>
            ))}
            <Line d="M0 -11 L0 14" color={body} w={2.8} />
            <Line d="M0 -11 C-2 -16 -4 -18 -6 -19 M0 -11 C2 -16 4 -18 6 -19" color={body} w={1.5} />
        </>
    );
}

// ─── Halloween ───────────────────────────────────────────────────────────────

/** El contorno del fantasmita. */
export const GHOST = "M-8 11 L-8 -3 A8 8 0 0 1 8 -3 L8 11 L5.3 8.5 L2.7 11 L0 8.5 L-2.7 11 L-5.3 8.5 Z";

/** El fantasmita que sonríe: 16 de ancho por 22 de alto, con centro en (0, 0). */
export function GhostShape({ line = "currentColor", w }: { line?: string; w: number }) {
    return (
        <>
            <path
                d={GHOST}
                fill="#ffffff"
                stroke={line}
                strokeWidth={w}
                strokeLinejoin="round"
            />
            {[-1, 1].map((side) => (
                <g key={side}>
                    <circle cx={side * 2.9} cy={-2.6} r={1.4} fill="#334155" />
                    <circle cx={side * 5} cy={0.6} r={1.2} fill="#f9a8d4" opacity={0.8} />
                </g>
            ))}
            <Line d="M-1.8 1.2 Q0 3.2 1.8 1.2" color="#334155" w={1.1} />
        </>
    );
}
