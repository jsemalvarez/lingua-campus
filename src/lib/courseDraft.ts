import { addDaysToKey, dayKey, instituteMonth } from "@/lib/dates";

/**
 * El curso en borrador (FEAT-40): el que Dirección está armando y todavía no
 * existe para nadie más.
 *
 * En diciembre se sabe quiénes siguen y a qué nivel pasan, pero no los días, ni
 * el aula, ni la docente. Así que el curso nace en `DRAFT`, se completa de a
 * partes y se publica cuando está listo. Mientras tanto lo ven sólo Dirección y
 * secretaría, y no toca ninguna cuota.
 *
 * Es un valor más de `Course.status`, y sus inscripciones llevan el mismo en
 * `Enrollment.status`: todo lo que pregunta por `ACTIVE` —la agenda, las cuotas,
 * los avisos, el campus de las familias— ya lo deja afuera sin saber que existe.
 *
 * `DISCARDED` es el borrador que se descartó. No se borra la fila (la regla del
 * sistema es el borrado lógico, ARQ-05): deja de verse en todos lados.
 */
export const DRAFT = "DRAFT";
export const DISCARDED = "DISCARDED";

/** Los cursos que existen para todo el instituto: ni borradores ni descartados. */
export const PUBLISHED_COURSE_STATUSES = ["ACTIVE", "FINISHED"] as const;

export function isPublishedCourse(status: string): boolean {
    return (PUBLISHED_COURSE_STATUSES as readonly string[]).includes(status);
}

/** Lo que dice la pantalla cuando alguien intenta algo que un borrador no admite. */
export const DRAFT_NOT_ALLOWED = "Ese curso todavía está en borrador. Publicalo desde Cursos para usarlo.";

// ─── Qué le falta ────────────────────────────────────────────────────────────

export type DraftRequirement = "level" | "schedule" | "teacher" | "startDate" | "monthlyPrice";

/** Los cinco datos que hacen falta para publicar, en el orden en que se muestran. */
export const DRAFT_REQUIREMENTS: { key: DraftRequirement; label: string; short: string }[] = [
    { key: "level", label: "Nivel", short: "nivel" },
    { key: "schedule", label: "Días y horarios", short: "días y horarios" },
    { key: "teacher", label: "Docente", short: "docente" },
    { key: "startDate", label: "Cuándo empieza", short: "cuándo empieza" },
    { key: "monthlyPrice", label: "Cuota mensual", short: "cuota" },
];

interface DraftData {
    level: string | null;
    scheduleCount: number;
    teacherId: string | null;
    startDate: Date | string | null;
    monthlyPrice: number;
}

/**
 * Lo que falta para publicar. El aula, la fecha de fin y la matrícula no frenan:
 * se pueden cargar después, y hay cursos que no cobran matrícula.
 */
export function missingToPublish(course: DraftData): DraftRequirement[] {
    const done: Record<DraftRequirement, boolean> = {
        level: !!course.level?.trim(),
        schedule: course.scheduleCount > 0,
        teacher: !!course.teacherId,
        startDate: !!course.startDate,
        monthlyPrice: course.monthlyPrice > 0,
    };
    return DRAFT_REQUIREMENTS.filter((r) => !done[r.key]).map((r) => r.key);
}

/** «días y horarios, docente y cuota». */
export function listInWords(items: string[]): string {
    if (items.length <= 1) return items.join("");
    const last = items[items.length - 1];
    return `${items.slice(0, -1).join(", ")} ${/^h?i(?!e)/i.test(last) ? "e" : "y"} ${last}`;
}

export function missingInWords(missing: DraftRequirement[]): string {
    return listInWords(DRAFT_REQUIREMENTS.filter((r) => missing.includes(r.key)).map((r) => r.short));
}

// ─── De qué año es ───────────────────────────────────────────────────────────

/**
 * El año del curso que se arma hoy. De noviembre en adelante es el que viene: es
 * cuando se cobra la matrícula del año siguiente, con el mismo corte que usa la
 * matrícula anticipada en Finanzas.
 */
export function upcomingSchoolYear(now: Date = new Date()): number {
    const { year, month } = instituteMonth(now);
    return month >= 11 ? year + 1 : year;
}

/** El año lectivo de un curso: el de su fecha de inicio o, sin fecha, el de cuando se armó. */
export function courseSchoolYear(course: { startDate: Date | null; createdAt: Date }): number {
    return course.startDate ? Number(dayKey(course.startDate).slice(0, 4)) : upcomingSchoolYear(course.createdAt);
}

/**
 * El mismo día de la semana, un año después: a un curso que empezó el lunes 9 de
 * marzo de 2026 se le ofrece el lunes 8 de marzo de 2027. Son 52 semanas justas
 * por año.
 */
export function sameWeekdayInYear(day: Date, year: number): string {
    const key = dayKey(day);
    return addDaysToKey(key, (year - Number(key.slice(0, 4))) * 364);
}

// ─── El nivel que sigue ──────────────────────────────────────────────────────

interface LevelRow {
    id: string;
    name: string;
    nextLevelId: string | null;
}

const normalized = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/** El nivel siguiente por el nombre: si termina en número y el que sigue existe, es ése. */
function followingByName(levels: LevelRow[], currentName: string): LevelRow | null {
    const parts = currentName.trim().match(/^(.*?)(\d+)$/);
    if (!parts) return null;
    const following = normalized(`${parts[1]}${Number(parts[2]) + 1}`);
    return levels.find((l) => normalized(l.name) === following) ?? null;
}

/**
 * Qué nivel le sigue a otro.
 *
 * Si se deduce del nombre, ése: Children 2 → Children 3. Si no, el que Dirección
 * eligió la última vez: que a Children 4 le sigue Pre-adolescents 1 no se deduce
 * de ningún lado.
 */
export function nextLevel(
    levels: LevelRow[],
    currentName: string | null
): { level: LevelRow; source: "name" | "chosen" } | null {
    if (!currentName) return null;
    const byName = followingByName(levels, currentName);
    if (byName) return { level: byName, source: "name" };

    const current = levels.find((l) => normalized(l.name) === normalized(currentName));
    const chosen = current?.nextLevelId ? levels.find((l) => l.id === current.nextLevelId) : null;
    return chosen ? { level: chosen, source: "chosen" } : null;
}

/**
 * El nivel cuya continuación hay que recordar, o `null` si no hay nada que
 * recordar: el nombre ya lo decía, o el grupo repite el mismo nivel, que es de
 * ese grupo y no de todos.
 */
export function levelToRemember(levels: LevelRow[], currentName: string | null, chosenName: string): { id: string; nextLevelId: string } | null {
    if (!currentName || followingByName(levels, currentName)) return null;
    const current = levels.find((l) => normalized(l.name) === normalized(currentName));
    const chosen = levels.find((l) => normalized(l.name) === normalized(chosenName));
    if (!current || !chosen || current.id === chosen.id || current.nextLevelId === chosen.id) return null;
    return { id: current.id, nextLevelId: chosen.id };
}

/**
 * El nombre que se ofrece para el curso nuevo. El instituto nombra cada curso con
 * el nivel y los días («Children 2 Lu-Mie»), así que cambia el nivel y conserva
 * el resto. Si el nombre no empieza con el nivel, va el nivel solo.
 */
export function suggestedCourseName(previousName: string, previousLevel: string | null, newLevel: string): string {
    const level = previousLevel?.trim();
    if (!level || !previousName.trim().toLowerCase().startsWith(level.toLowerCase())) return newLevel;
    return `${newLevel}${previousName.trim().slice(level.length)}`.trim();
}

// ─── Textos ──────────────────────────────────────────────────────────────────

const WEEKDAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

interface ScheduleRow {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
}

/** Lunes primero, domingo al final. */
export function sortSchedules<T extends ScheduleRow>(schedules: T[]): T[] {
    const order = (d: number) => (d + 6) % 7;
    return [...schedules].sort((a, b) => order(a.dayOfWeek) - order(b.dayOfWeek) || a.startTime.localeCompare(b.startTime));
}

/**
 * «lunes y miércoles, 17:30 a 18:30». Si los horarios no coinciden, cada día con
 * el suyo: «lunes, 17:30 a 18:30 y miércoles, 18:00 a 19:00».
 */
export function schedulesInWords(schedules: ScheduleRow[]): string {
    const sorted = sortSchedules(schedules);
    if (sorted.length === 0) return "";
    const hours = (s: ScheduleRow) => `${s.startTime} a ${s.endTime}`;
    if (sorted.every((s) => hours(s) === hours(sorted[0]))) {
        return `${listInWords(sorted.map((s) => WEEKDAY_NAMES[s.dayOfWeek]))}, ${hours(sorted[0])}`;
    }
    return listInWords(sorted.map((s) => `${WEEKDAY_NAMES[s.dayOfWeek]}, ${hours(s)}`));
}

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

