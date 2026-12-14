"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Los colores de las luces: los del campus más dos cálidos. */
const BULBS = ["#38b397", "#2e3192", "#f5b301", "#f97316", "#0ea5e9"];

const r = (n: number) => Math.round(n * 100) / 100;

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
 * La guirnalda de luces de Navidad: un alambre en curvas con tres luces por
 * curva, que titilan despacio. Se mide al ancho de su caja, así que las curvas
 * terminan justo en el borde en cualquier pantalla. No recibe clics.
 */
export function SeasonGarland({ swags, swagWidth = 220, sag = 10, className }: SeasonGarlandProps) {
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

    const bulbs: { x: number; y: number; angle: number; color: string; delay: number }[] = [];
    if (width > 0) {
        let k = 0;
        for (let i = 0; i < n; i++) {
            for (const t of [0.25, 0.5, 0.75]) {
                bulbs.push({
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
                    {bulbs.map((b, i) => (
                        <g key={i} transform={`translate(${r(b.x)} ${r(b.y)}) rotate(${r(b.angle)}) scale(0.8)`}>
                            <circle className="season-glow" cx={0} cy={15} r={13} fill={b.color} style={{ animationDelay: `${r(b.delay)}s` }} />
                            <rect x={-3.2} y={-1} width={6.4} height={7} rx={1.6} fill="currentColor" />
                            <path d="M-5 6 C-7.5 12 -5.5 20 0 22.5 C5.5 20 7.5 12 5 6 Z" fill={b.color} />
                            <ellipse cx={-2} cy={11.5} rx={1.3} ry={3.2} fill="#ffffff" opacity={0.6} />
                        </g>
                    ))}
                </svg>
            )}
        </div>
    );
}
