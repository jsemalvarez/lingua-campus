/**
 * Temporadas del campus: la temática de fiestas o de estación que se ve en el
 * campus de un instituto.
 *
 * **Se prende y se apaga a mano, de a una.** Lo decidió él el 13/12/2026: las
 * llaves están en la pestaña «Temáticas» del panel de super administrador
 * (`/admin/tematicas`), el instituto no las ve, y mientras una temporada
 * está prendida las demás quedan bloqueadas. Ahí también están «Prender en
 * todos», que saltea al instituto que tiene otra y avisa, y «Apagar en todos».
 * Las fechas de acá son sólo **sugeridas**: el sistema no prende ni apaga nada solo.
 *
 * Lo que cambia en el campus son siempre los mismos lugares (la guirnalda de la
 * barra, el fondo, el saludo, el dibujito junto al título, el día marcado en el
 * calendario, lo que cuelga junto al nombre); tablas, formularios y números no
 * se tocan. El diseño está en el lienzo «Navidad en el campus».
 *
 * Reyes Magos va entre las fiestas y el verano: el 2 o el 3 de enero se apaga
 * Navidad y se prende Reyes, y pasado el 6, Verano (lo pidió él el 13/12/2026).
 */
import type { Season } from "@prisma/client";
import { addDaysToKey, dayFromKey, dayKey, formatDayRange, instituteTodayKey } from "@/lib/dates";

export type { Season };

/** En el orden en que vienen en el año, empezando por la que está ahora. */
export const SEASONS: Season[] = ["CHRISTMAS", "EPIPHANY", "SUMMER", "EASTER", "AUTUMN", "WINTER", "SPRING", "HALLOWEEN"];

/**
 * `color`, el de la temporada; `ink`, uno más oscuro para escribir sobre su tinte;
 * `night`, para escribir en modo oscuro cuando el color no se lee sobre el fondo
 * negro (el azul de Reyes, el marrón de Pascuas). Sin `night`, el modo oscuro usa los otros dos.
 */
export const SEASON_INFO: Record<Season, { name: string; color: string; ink: string; night?: string }> = {
    CHRISTMAS: { name: "Navidad y Año Nuevo", color: "#38b397", ink: "#1f7a64" },
    EPIPHANY: { name: "Reyes Magos", color: "#2e3192", ink: "#2e3192", night: "#a5b4fc" },
    SUMMER: { name: "Verano", color: "#f5b301", ink: "#a16207" },
    EASTER: { name: "Pascuas", color: "#92400e", ink: "#92400e", night: "#fdba74" },
    AUTUMN: { name: "Otoño", color: "#ea580c", ink: "#c2410c" },
    WINTER: { name: "Invierno", color: "#0ea5e9", ink: "#0369a1" },
    SPRING: { name: "Primavera", color: "#ec4899", ink: "#be185d", night: "#f9a8d4" },
    HALLOWEEN: { name: "Halloween", color: "#6d28d9", ink: "#6d28d9", night: "#c4b5fd" },
};

/** `#rrggbb` con transparencia, para los tintes de cada temporada. */
export function seasonTint(hex: string, alpha: number): string {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Las que ya tienen su diseño en el campus: desde el 15/12/2026, las ocho. Si se
 * suma otra a `SEASONS`, hasta que entre acá se ve en el panel, pero su llave no
 * se puede prender: prenderla no cambiaría nada a la vista.
 */
export const DESIGNED_SEASONS: Season[] = ["CHRISTMAS", "EPIPHANY", "SUMMER", "EASTER", "AUTUMN", "WINTER", "SPRING", "HALLOWEEN"];

export function isSeason(value: unknown): value is Season {
    return typeof value === "string" && (SEASONS as string[]).includes(value);
}

/** Los días con nombre propio que caen siempre en la misma fecha, por `MM-DD`. El de Pascuas se calcula. */
const FIXED_DAYS: Partial<Record<Season, Record<string, string>>> = {
    CHRISTMAS: { "12-25": "Navidad", "01-01": "Año Nuevo" },
    EPIPHANY: { "01-06": "Reyes" },
    SPRING: { "09-21": "Primavera" },
    HALLOWEEN: { "10-31": "Halloween" },
};

/**
 * El nombre del día `YYYY-MM-DD` dentro de una temporada, o `undefined` si es uno
 * cualquiera: los que tienen se marcan en el calendario.
 */
export function seasonDayName(season: Season, dateKey: string): string | undefined {
    if (season === "EASTER") {
        return dateKey === easterSundayKey(dayFromKey(dateKey).getUTCFullYear()) ? "Pascua" : undefined;
    }
    return FIXED_DAYS[season]?.[dateKey.slice(5)];
}

// ─── Fechas sugeridas ────────────────────────────────────────────────────────

const key = (year: number, month: number, day: number) => dayKey(new Date(Date.UTC(year, month - 1, day)));

/** Domingo de Pascua (cómputo gregoriano). Cae entre el 22/3 y el 25/4. */
export function easterSundayKey(year: number): string {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return key(year, month, day);
}

export interface SeasonWindow {
    /** `YYYY-MM-DD`, los dos incluidos. */
    start: string;
    end: string;
}

/**
 * Las fechas sugeridas del año: una semana por estación y por Halloween, la
 * Semana Santa para Pascuas, las fiestas del 8 de diciembre al 2 de enero y
 * Reyes del 3 al 6. Si
 * Pascuas le cae encima al otoño (en 2027 y en 2029), el otoño se sugiere la
 * semana siguiente.
 */
function windowsOf(year: number): Record<Season, SeasonWindow> {
    const easter = easterSundayKey(year);
    const holyWeek = { start: addDaysToKey(easter, -7), end: easter };
    let autumn = { start: key(year, 3, 21), end: key(year, 3, 27) };
    if (autumn.start <= holyWeek.end && holyWeek.start <= autumn.end) {
        autumn = { start: addDaysToKey(easter, 1), end: addDaysToKey(easter, 7) };
    }
    return {
        CHRISTMAS: { start: key(year, 12, 8), end: key(year + 1, 1, 2) },
        EPIPHANY: { start: key(year, 1, 3), end: key(year, 1, 6) },
        SUMMER: { start: key(year, 1, 7), end: key(year, 1, 13) },
        EASTER: holyWeek,
        AUTUMN: autumn,
        WINTER: { start: key(year, 6, 21), end: key(year, 6, 27) },
        SPRING: { start: key(year, 9, 21), end: key(year, 9, 27) },
        HALLOWEEN: { start: key(year, 10, 25), end: key(year, 10, 31) },
    };
}

/** Las fechas sugeridas de la temporada: las que están corriendo hoy o, si ya pasaron, las próximas. */
export function suggestedWindow(season: Season, todayKey: string = instituteTodayKey()): SeasonWindow {
    const year = dayFromKey(todayKey).getUTCFullYear();
    for (const y of [year - 1, year, year + 1]) {
        const w = windowsOf(y)[season];
        if (w.end >= todayKey) return w;
    }
    return windowsOf(year + 1)[season];
}

/** «21 al 28/3», para mostrar al lado de la llave. */
export function suggestedLabel(season: Season, todayKey?: string): string {
    const { start, end } = suggestedWindow(season, todayKey);
    return formatDayRange(start, end);
}
