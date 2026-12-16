"use client";

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Season } from "@/lib/seasons";
import { useSeason } from "./useSeason";
import { Egg, GhostShape, LEAF_COLORS, Line, OvalLeaf, Petals, PlaneLeaf, Snowflake } from "./pieces";
import { CORAL, GOLD, GOLD_EDGE, GREEN, NAVY, RED, SKY, round as r, starPoints } from "./shapes";

/** Los colores de las luces: los del campus más dos cálidos. */
const BULBS = ["#38b397", "#2e3192", "#f5b301", "#f97316", "#0ea5e9"];

/** La piedra del centro de cada corona de Reyes, una de cada color, en este orden. */
const GEMS = [GREEN, RED, NAVY];

/** Los colores de los banderines de Verano, en este orden. */
const FLAGS = [GOLD, SKY, CORAL, GREEN];

/** Los huevos de Pascuas: cuatro pintados de blanco y el de chocolate, con su línea de caramelo. */
const EGGS = [
    { color: "#f472b6" }, { color: "#38bdf8" }, { color: "#fbbf24" }, { color: "#92400e", line: "#fcd34d" }, { color: "#34d399" },
];

/** La lana de guantes y gorros de Invierno; los oscuros, más claros en modo oscuro. */
const WOOL = ["text-[#e5484d]", "text-[#2e3192] dark:text-indigo-300", "text-[#38b397]", "text-[#7c3aed] dark:text-violet-400"];

/** Las flores de Primavera, en este orden. */
const BLOSSOMS = ["#ec4899", GOLD, "#a855f7", SKY, CORAL];

interface Ornament {
    /** El lugar en la guirnalda, de izquierda a derecha, desde 0. */
    index: number;
    x: number;
    y: number;
    angle: number;
    color: string;
    delay: number;
}

/** Una luz de Navidad, con su brillo que titila. */
function Bulb({ x, y, angle, color, delay }: Ornament) {
    return (
        <g transform={`translate(${r(x)} ${r(y)}) rotate(${r(angle)}) scale(0.8)`}>
            <circle className="season-glow" cx={0} cy={15} r={13} fill={color} style={{ animationDelay: `${r(delay)}s` }} />
            <rect x={-3.2} y={-1} width={6.4} height={7} rx={1.6} fill="currentColor" />
            <path d="M-5 6 C-7.5 12 -5.5 20 0 22.5 C5.5 20 7.5 12 5 6 Z" fill={color} />
            <ellipse cx={-2} cy={11.5} rx={1.3} ry={3.2} fill="#ffffff" opacity={0.6} />
        </g>
    );
}

/**
 * Lo que cuelga del alambre en Reyes: dos estrellas y una corona, y así. Cuelgan
 * más derechas que las luces (la mitad de la inclinación del alambre).
 */
function ReyesOrnament({ x, y, angle, delay, index }: Ornament) {
    const crown = index % 3 === 1;
    return (
        <g transform={`translate(${r(x)} ${r(y)}) rotate(${r(angle * 0.5)})`}>
            {crown ? (
                <>
                    <path d="M0 0 L0 5" stroke="currentColor" strokeWidth={1} opacity={0.7} />
                    {/* El borde de la corona, azul del campus; en modo oscuro, más claro. */}
                    <g className="text-[#2e3192] dark:text-indigo-300">
                        <path
                            d="M-6.6 16 L-7.4 7.6 L-3.4 11 L0 5.4 L3.4 11 L7.4 7.6 L6.6 16 Z"
                            fill={GOLD}
                            stroke="currentColor"
                            strokeWidth={1.2}
                            strokeLinejoin="round"
                        />
                        <rect x={-6.8} y={15} width={13.6} height={3.2} rx={1} fill={GOLD} stroke="currentColor" strokeWidth={1.2} />
                    </g>
                    <circle cx={0} cy={16.6} r={1.1} fill={GEMS[Math.floor(index / 3) % GEMS.length]} />
                </>
            ) : (
                <>
                    <path d="M0 0 L0 6" stroke="currentColor" strokeWidth={1} opacity={0.7} />
                    <circle className="season-glow" cx={0} cy={13} r={10} fill={GOLD} style={{ animationDelay: `${r(delay)}s` }} />
                    <polygon points={starPoints(0, 13.4, 7, 3)} fill={GOLD} stroke={GOLD_EDGE} strokeWidth={0.8} strokeLinejoin="round" />
                    <circle cx={-1.8} cy={11.8} r={1} fill="#ffffff" opacity={0.8} />
                </>
            )}
        </g>
    );
}

/**
 * Algo que se mece despacio desde donde está atado, cada pieza a su ritmo. Adentro
 * se dibuja desde (0, 0), que es el punto del alambre, para abajo. `tilt` es
 * cuánto sigue la inclinación del alambre: 1, pegado a él; 0, siempre derecho.
 */
function Swinging({ x, y, angle, index, tilt = 0.5, scale = 0.84, children }: Pick<Ornament, "x" | "y" | "angle" | "index"> & { tilt?: number; scale?: number; children: ReactNode }) {
    return (
        <g
            className="season-swing"
            style={{
                transformOrigin: `${r(x)}px ${r(y)}px`,
                animationDuration: `${r(3.2 + (index % 5) * 0.35)}s`,
                animationDelay: `${r(-((index * 0.53) % 3))}s`,
            }}
        >
            <g transform={`translate(${r(x)} ${r(y)}) rotate(${r(angle * tilt)}) scale(${scale})`}>{children}</g>
        </g>
    );
}

/** El hilito del que cuelga una pieza. */
function Thread({ length }: { length: number }) {
    return <Line d={`M0 0 L0 ${length}`} w={1.2} opacity={0.6} />;
}

/** Un banderín de playa: va atado al alambre, así que sigue su inclinación. */
function Pennant(o: Ornament) {
    const color = FLAGS[o.index % FLAGS.length];
    return (
        <Swinging {...o} tilt={1} scale={1}>
            <polygon points="-7,0 7,0 0,15" fill={color} stroke={color} strokeWidth={1} strokeLinejoin="round" />
            <polygon points="-3.2,1.6 0,1.6 -1.2,6.4" fill="#ffffff" opacity={0.35} />
        </Swinging>
    );
}

function EasterOrnament(o: Ornament) {
    return (
        <Swinging {...o}>
            <Thread length={6} />
            <g transform="translate(0 16) scale(0.66) translate(-18 -19)">
                <Egg {...EGGS[o.index % EGGS.length]} />
            </g>
        </Swinging>
    );
}

/** Una hoja seca colgada del cabito, apenas torcida. */
function LeafOrnament(o: Ornament) {
    const Leaf = o.index % 2 ? OvalLeaf : PlaneLeaf;
    return (
        <Swinging {...o}>
            <g transform={`translate(0 14) rotate(${[180, 168, 190][o.index % 3]})`}>
                <Leaf {...LEAF_COLORS[o.index % LEAF_COLORS.length]} w={1.1} />
            </g>
        </Swinging>
    );
}

/** Un guante, un copo, un gorro, un copo, y así. */
function WinterOrnament(o: Ornament) {
    if (o.index % 2) {
        return (
            <Swinging {...o}>
                <Thread length={6} />
                <Snowflake x={0} y={14} radius={8} color={SKY} w={1.7} />
            </Swinging>
        );
    }
    return (
        <Swinging {...o}>
            <Thread length={5} />
            <g className={WOOL[(o.index / 2) % WOOL.length]}>
                {o.index % 4 === 0 ? (
                    <>
                        <path d="M-5 9 C-6.6 15 -6.6 26 0 26 C5.4 26 5.8 19.5 5 9 Z" fill="currentColor" />
                        <path d="M4.4 9.5 C7.6 10.5 11 15 10 18.6 C9.2 21 5.8 20 4.6 16.5 Z" fill="currentColor" />
                        <rect x={-6} y={5} width={12} height={5} rx={2} fill="#ffffff" stroke="currentColor" strokeWidth={1.2} />
                        <Line d="M-3.6 17 L-1.8 15.2 L0 17 L1.8 15.2 L3.4 17" color="#ffffff" w={1.2} opacity={0.85} />
                    </>
                ) : (
                    <>
                        <path d="M-8 20 C-8 8 8 8 8 20 Z" fill="currentColor" />
                        <Line d="M-5 17 L-2.5 14.6 L0 17 L2.5 14.6 L5 17" color="#ffffff" w={1.2} opacity={0.85} />
                        <rect x={-9.2} y={19} width={18.4} height={5} rx={2.4} fill="#ffffff" stroke="currentColor" strokeWidth={1.2} />
                        <circle cy={8} r={3} fill="#ffffff" stroke="currentColor" strokeWidth={1.2} />
                    </>
                )}
            </g>
        </Swinging>
    );
}

function FlowerOrnament(o: Ornament) {
    return (
        <Swinging {...o}>
            <Line d="M0 0 L0 10" color="#15803d" w={1.5} opacity={0.85} />
            <path d="M0 5 C3 3 6 4 7 6 C4 7.5 1.5 7 0 5 Z" fill="#22c55e" />
            <Petals x={0} y={15.5} radius={4.6} color={BLOSSOMS[o.index % BLOSSOMS.length]} />
        </Swinging>
    );
}

/** Una calabaza que brilla, un fantasmita, una calabaza, y así. */
function HalloweenOrnament(o: Ornament) {
    if (o.index % 3 === 1) {
        return (
            <Swinging {...o}>
                <Thread length={6} />
                <g transform="translate(0 16)"><GhostShape w={1.3} /></g>
            </Swinging>
        );
    }
    return (
        <Swinging {...o}>
            <circle className="season-glow" cy={16} r={14} fill={CORAL} style={{ animationDelay: `${r(o.delay)}s` }} />
            <Thread length={7} />
            <ellipse cy={16} rx={11} ry={8.5} fill={o.index % 2 ? "#f59e0b" : CORAL} />
            <Line d="M0 7.8 C-4.5 9.5 -4.5 22.5 0 24.2 M0 7.8 C4.5 9.5 4.5 22.5 0 24.2" color="#c2410c" w={1.2} opacity={0.55} />
            <Line d="M0 8 L1.6 4" color="#15803d" w={2.4} />
        </Swinging>
    );
}

/** En qué puntos de cada curva cuelga algo: lo más chico va más junto. */
const THREE = [0.25, 0.5, 0.75];
const FOUR = [0.2, 0.4, 0.6, 0.8];
const FIVE = [0.12, 0.31, 0.5, 0.69, 0.88];

/** Qué cuelga en cada temática, y cada cuánto. */
const GARLANDS: Record<Season, { spread: number[]; Piece: ComponentType<Ornament> }> = {
    CHRISTMAS: { spread: THREE, Piece: Bulb },
    EPIPHANY: { spread: THREE, Piece: ReyesOrnament },
    SUMMER: { spread: FIVE, Piece: Pennant },
    EASTER: { spread: THREE, Piece: EasterOrnament },
    AUTUMN: { spread: FIVE, Piece: LeafOrnament },
    WINTER: { spread: FOUR, Piece: WinterOrnament },
    SPRING: { spread: FOUR, Piece: FlowerOrnament },
    HALLOWEEN: { spread: THREE, Piece: HalloweenOrnament },
};

/** Dónde cuelga el alambre dentro del dibujo: el componente se corre esto hacia arriba. */
const WIRE_Y = 4;

interface SeasonGarlandProps {
    /** Cantidad fija de curvas (la tarjeta del login lleva dos). */
    swags?: number;
    /** Si no hay cantidad fija, el ancho aproximado de cada curva: se reparten a lo ancho. */
    swagWidth?: number;
    /** Cuánto cae cada curva. */
    sag?: number;
    /** Posición: el componente ocupa el ancho de su caja y el alambre va en su borde de arriba. */
    className?: string;
}

/**
 * La guirnalda de la temporada (espacio «Franja»): un alambre en curvas con sus
 * piezas colgando: luces en Navidad, estrellas y coronas en Reyes, banderines en
 * Verano, huevos en Pascuas, hojas en Otoño, guantes, gorros y copos en Invierno,
 * flores en Primavera, y calabazas y fantasmitas en Halloween. Se mide al ancho de
 * su caja, así que las curvas terminan justo en el borde en cualquier pantalla. No
 * recibe clics.
 */
export function SeasonGarland({ swags, swagWidth = 220, sag = 10, className }: SeasonGarlandProps) {
    const season = useSeason();
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const n = swags ?? Math.max(1, Math.round(width / swagWidth));
    const swag = width / n;
    const low = WIRE_Y + 2 * sag;
    const height = WIRE_Y + sag + 34;

    let wire = `M0 ${WIRE_Y}`;
    for (let i = 0; i < n; i++) wire += ` Q${r(i * swag + swag / 2)} ${low} ${r((i + 1) * swag)} ${WIRE_Y}`;

    const { spread, Piece } = GARLANDS[season ?? "CHRISTMAS"];
    const ornaments: Ornament[] = [];
    if (width > 0) {
        let k = 0;
        for (let i = 0; i < n; i++) {
            for (const t of spread) {
                ornaments.push({
                    index: k,
                    x: i * swag + swag * t,
                    y: WIRE_Y + 2 * t * (1 - t) * (low - WIRE_Y),
                    angle: (Math.atan((2 * (1 - 2 * t) * (low - WIRE_Y)) / swag) * 180) / Math.PI,
                    color: BULBS[k % BULBS.length],
                    delay: (k * 0.43) % 2.6,
                });
                k++;
            }
        }
    }

    return (
        <div
            ref={ref}
            aria-hidden="true"
            className={cn("pointer-events-none select-none text-[#4d4d4d] dark:text-zinc-400", className)}
            style={{ height: 0, marginTop: -WIRE_Y }}
        >
            {width > 0 && (
                <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block overflow-visible">
                    <path d={wire} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" opacity={0.5} />
                    {Array.from({ length: n + 1 }, (_, i) => (
                        <circle key={i} cx={r(i * swag)} cy={WIRE_Y} r={2.2} fill="currentColor" />
                    ))}
                    {ornaments.map((o) => <Piece key={o.index} {...o} />)}
                </svg>
            )}
        </div>
    );
}
