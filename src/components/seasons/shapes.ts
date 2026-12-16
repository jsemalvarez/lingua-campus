/** Colores y formas que comparten los dibujos de las temáticas (lienzo «Navidad en el campus»). */

export const GOLD = "#f5b301";
/** El borde de lo dorado: estrellas y el capuchón de las pelotitas. */
export const GOLD_EDGE = "#d19a00";
export const GREEN = "#38b397";
export const RED = "#e5484d";
export const NAVY = "#2e3192";
export const SKY = "#0ea5e9";
export const CORAL = "#f97316";

/** A dos decimales, para que el SVG no cargue números largos. */
export const round = (n: number) => Math.round(n * 100) / 100;

/** Los puntos de una estrella con centro en (cx, cy): `outer` es el radio de las puntas e `inner`, el de los huecos. */
export function starPoints(cx: number, cy: number, outer: number, inner: number, tips = 5): string {
    const points: string[] = [];
    for (let i = 0; i < tips * 2; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / tips;
        const radius = i % 2 ? inner : outer;
        points.push(`${round(cx + radius * Math.cos(angle))},${round(cy + radius * Math.sin(angle))}`);
    }
    return points.join(" ");
}
