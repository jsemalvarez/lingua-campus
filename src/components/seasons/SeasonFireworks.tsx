"use client";

const r = (n: number) => Math.round(n * 100) / 100;

/** Un fuego artificial: doce rayos y doce puntas, que se abre y se apaga en loop. */
export function Burst({ cx, cy, rad, color, delay }: { cx: number; cy: number; rad: number; color: string; delay: number }) {
    const rays = [];
    for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const b = a + Math.PI / 12;
        rays.push(
            <path key={`r${i}`} d={`M${r(Math.cos(a) * rad * 0.34)} ${r(Math.sin(a) * rad * 0.34)} L${r(Math.cos(a) * rad * 0.8)} ${r(Math.sin(a) * rad * 0.8)}`} />,
            <circle key={`c${i}`} cx={r(Math.cos(b) * rad)} cy={r(Math.sin(b) * rad)} r={rad > 30 ? 2.4 : 1.9} fill={color} stroke="none" />
        );
    }
    return (
        <g transform={`translate(${cx} ${cy})`}>
            <g className="season-pop" style={{ animationDelay: `${delay}s` }} fill="none" stroke={color} strokeWidth={rad > 30 ? 2.8 : 2.2} strokeLinecap="round">
                {rays}
            </g>
        </g>
    );
}

/**
 * Los fuegos del fondo del login, detrás de la tarjeta. Se dibujan sobre una
 * pantalla de referencia (escritorio o celular) que se estira a cubrir la real,
 * así quedan siempre hacia las esquinas y lejos del formulario.
 */
export function LoginFireworks() {
    return (
        <>
            <svg aria-hidden="true" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full hidden md:block opacity-45">
                <Burst cx={150} cy={150} rad={54} color="#38b397" delay={0} />
                <Burst cx={250} cy={250} rad={30} color="#f5b301" delay={1.3} />
                <Burst cx={1290} cy={720} rad={62} color="#2e3192" delay={0.7} />
                <Burst cx={1180} cy={800} rad={34} color="#f97316" delay={2} />
                <Burst cx={1300} cy={140} rad={26} color="#0ea5e9" delay={2.6} />
                <Burst cx={120} cy={760} rad={28} color="#a855f7" delay={1.8} />
            </svg>
            <svg aria-hidden="true" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full md:hidden opacity-45">
                <Burst cx={40} cy={70} rad={26} color="#38b397" delay={0} />
                <Burst cx={350} cy={120} rad={22} color="#f5b301" delay={1.2} />
                <Burst cx={330} cy={760} rad={30} color="#2e3192" delay={2.1} />
                <Burst cx={56} cy={800} rad={20} color="#f97316" delay={0.6} />
            </svg>
        </>
    );
}

/** Los colores del brindis: el de la bebida, el de las burbujas y el del destello. */
interface CheersColors {
    drink?: string;
    bubble?: string;
    spark?: string;
}

/** Una copa grande del brindis (caja de la copa: 28 × 92, el borde en el origen). */
function Flute({ x, y, rotate, drink, bubble }: { x: number; y: number; rotate: number; drink: string; bubble: string }) {
    return (
        <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
            <path d="M-13 15 L13 15 C12.4 35 8 51 0 56 C-8 51 -12.4 35 -13 15 Z" fill={drink} />
            <circle cx={-3.5} cy={30} r={1.7} fill={bubble} />
            <circle cx={4} cy={38} r={1.4} fill={bubble} />
            <circle cx={-1} cy={46} r={1.2} fill={bubble} />
            <path d="M-14 0 L14 0 C14 30 9 52 0 58 C-9 52 -14 30 -14 0 Z" fill="none" stroke="currentColor" strokeWidth={3} strokeLinejoin="round" />
            <path d="M0 58 L0 90" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" />
            <path d="M-15 92 Q0 87 15 92" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" />
        </g>
    );
}

/**
 * Las dos copas que se tocan y su destello, sin el svg: para ponerlas dentro de
 * otro dibujo (el banner del alumno). El trazo de las copas es `currentColor`.
 */
export function Cheers({ drink = "#f5b301", bubble = "#ffffff", spark = "#f5b301" }: CheersColors) {
    return (
        <>
            <Flute x={60} y={30} rotate={14} drink={drink} bubble={bubble} />
            <Flute x={90} y={30} rotate={-14} drink={drink} bubble={bubble} />
            <path d="M75 23 L75 11 M68 25 L62 16 M82 25 L88 16" fill="none" stroke={spark} strokeWidth={3} strokeLinecap="round" />
        </>
    );
}

/** El brindis: dos copas que se tocan y su destello. */
export function Toast({ width = 27, height = 29, className }: { width?: number; height?: number; className?: string }) {
    return (
        <svg aria-hidden="true" width={width} height={height} viewBox="20 8 110 118" className={className ?? "shrink-0 text-[#2e3192] dark:text-indigo-300"}>
            <Cheers />
        </svg>
    );
}
