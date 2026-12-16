import { Around, CardArt, edged, lineArt, lineWidth } from "./cardArt";
import { Line, OVAL_LEAF, PLANE_LEAF } from "./pieces";
import { round as r } from "./shapes";

const DRY_EDGE = "#9a3412";

const LEAVES = {
    plane: { shape: PLANE_LEAF, veins: "M0 -6 V12 M0 3 L4.6 -2 M0 3 L-4.6 -2" },
    oval: { shape: OVAL_LEAF, veins: "M0 -6 V13 M0 -1 L3 -3.6 M0 -1 L-3 -3.6 M0 4 L3.4 1 M0 4 L-3.4 1" },
};

/** Una hoja en línea: de plátano o alargada. */
function LineLeaf({ kind, rad, color }: { kind: keyof typeof LEAVES; rad: number; color: string }) {
    const scale = rad / 11;
    const { shape, veins } = LEAVES[kind];
    return (
        <g transform={`scale(${r(scale)})`}>
            <path d={shape} {...lineArt(color, r(lineWidth(rad) / scale))} />
            <Line d={veins} color={color} w={r((lineWidth(rad) - 0.4) / scale)} />
        </g>
    );
}

/** El libro abierto de los títulos, en grande, con una hoja seca de señalador. */
function OpenBook() {
    return (
        <>
            <path d="M0 -27 C-18 -41 -46 -45 -76 -38 V46 C-46 39 -18 42 0 55 C18 42 46 39 76 46 V-38 C46 -45 18 -41 0 -27 Z" fill="#b4531a" {...edged()} />
            <g transform="translate(27 -44) rotate(22) scale(2.9)">
                <Line d="M0 2 V15" color={DRY_EDGE} w={1} />
                <path d={PLANE_LEAF} fill="#f97316" {...edged(0.8, DRY_EDGE)} />
                <Line d="M0 -6 V8 M0 3 L4.6 -2 M0 3 L-4.6 -2" color={DRY_EDGE} w={0.8} />
            </g>
            <path d="M0 -22 C-17 -36 -42 -40 -69 -35 V37 C-42 32 -17 35 0 47 C17 35 42 32 69 37 V-35 C42 -40 17 -36 0 -22 Z" fill="#fffaf0" />
            <path d="M0 -22 C6 -27 13 -31 21 -33 V34 C13 37 6 41 0 47 Z" fill="#ead9bd" opacity={0.6} />
            <Line d="M0 -22 V46" color="#b98a5a" w={2} />
            <Line
                d="M-57 -21 C-42 -23 -28 -21 -15 -14 M-57 -7 C-42 -9 -28 -7 -15 0 M-57 7 C-42 5 -28 7 -15 14 M-57 21 C-46 19.5 -36 20 -27 23 M28 -19 C38 -22 47 -22.5 57 -21 M15 0 C28 -7 42 -9 57 -7 M15 14 C28 7 42 5 57 7 M15 28 C24 23 34 20.5 44 20"
                color="#9c7b58"
                w={2.4}
                opacity={0.5}
            />
        </>
    );
}

/** Otoño, en la tarjeta del saludo: un buen libro y hojas que caen, como dice la frase del alumno. */
export function AutumnArt({ width }: { width: number }) {
    return (
        <CardArt width={width}>
            <Around spot="topLeft" motion="leaf" tilt={-14}><LineLeaf kind="plane" rad={44} color="#fdba74" /></Around>
            <Around spot="topRight" motion="leaf" tilt={24} dx={10}><LineLeaf kind="oval" rad={34} color="#fcd34d" /></Around>
            <Around spot="right" motion="leaf" tilt={18}><LineLeaf kind="plane" rad={27} color="#f87171" /></Around>
            <Around spot="bottomLeft" motion="leaf" tilt={-30}><LineLeaf kind="oval" rad={25} color="#fb923c" /></Around>
            <Around spot="top" motion="leaf" tilt={10}><LineLeaf kind="plane" rad={19} color="#e9c46a" /></Around>
            <g transform="translate(172 176)"><OpenBook /></g>
        </CardArt>
    );
}
