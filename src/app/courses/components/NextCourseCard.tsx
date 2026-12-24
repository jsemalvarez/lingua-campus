import Link from "next/link";
import { ArrowRight, BadgeCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import type { NextCourse } from "@/lib/courseContinuation";
import { DRAFT } from "@/lib/courseDraft";
import { startNextSentence } from "@/lib/courseDraftTexts";
import { formatDate, instituteToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { DraftChip } from "./DraftChip";

const primary = "inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-md premium-gradient text-white text-sm font-bold shadow-lg shadow-primary/20 hover:opacity-90 transition-opacity";
const outline = "inline-flex items-center justify-center min-h-11 px-5 rounded-md border border-input text-sm font-bold hover:bg-muted/50 transition-colors";

/**
 * En un curso terminado, qué pasa el año que viene (FEAT-40): crear el que sigue o,
 * si ya está, cuántos siguen y dónde. Sólo la ven Dirección y secretaría: nombra
 * borradores.
 */
export function NextCourseCard({ courseId, courseYear, year, total, next, courses, countByCourse }: {
    courseId: string;
    /** El año del curso que terminó, y el del que se arma hoy. */
    courseYear: number;
    year: number;
    /** Los que terminaron y siguen activos en el instituto. */
    total: number;
    /** Los que ya están en un curso que sigue. */
    next: number;
    courses: NextCourse[];
    countByCourse: Map<string, number>;
}) {
    if (courses.length === 0) {
        return (
            <Frame>
                <div className="space-y-1.5">
                    <h2 className="text-xl font-extrabold tracking-tight">El curso que sigue</h2>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                        {startNextSentence({ courseYear, year, total })}
                    </p>
                </div>
                <Link href={`/courses/${courseId}/next`} className={cn(primary, "shrink-0")}>Crear el curso que sigue <ArrowRight size={17} aria-hidden="true" /></Link>
            </Frame>
        );
    }

    const years = [...new Set(courses.map((c) => c.year))];
    const when = years.length === 1 && years[0] !== courseYear ? ` en ${years[0]}` : "";
    const title = total === 0 ? "El curso que sigue" : total === next && total > 1 ? `Los ${total} siguen${when}` : `${next} de ${total} ${next === 1 ? "sigue" : "siguen"}${when}`;
    const missing = total - next;
    const draft = courses.find((c) => c.status === DRAFT);
    const target = draft ?? courses[0];
    const today = instituteToday();

    return (
        <Frame>
            <div className="space-y-2.5 flex-1 min-w-0">
                <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
                {total > 0 && (
                    <div role="img" aria-label={`${next} de ${total} alumnos ya están en un curso${when}`} className="flex gap-1 max-w-md">
                        {Array.from({ length: total }, (_, i) => (
                            <span key={i} className={cn("flex-1 h-2 rounded", i < next ? "bg-primary" : "bg-muted-foreground/25")} />
                        ))}
                    </div>
                )}
                <ul className="space-y-1.5 text-sm">
                    {courses.map((c) => (
                        <li key={c.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <span>
                                {courses.length > 1 ? `${countByCourse.get(c.id) ?? 0} en ` : "En "}
                                <Link href={`/courses/${c.id}`} className="font-bold text-primary hover:underline">{c.name}</Link>
                                {c.status !== DRAFT && c.startDate && `, que ${c.startDate > today ? "empieza" : "empezó"} el ${formatDate(c.startDate, "day", "dayMonthLong")}.`}
                            </span>
                            {c.status === DRAFT && <DraftChip />}
                        </li>
                    ))}
                </ul>
            </div>
            {(missing > 0 || draft) && (
                <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
                    {missing > 0 && (
                        <Link href={`/courses/${courseId}/next?a=${target.id}`} className={outline}>{missing === 1 ? "Sumar al que falta" : "Sumar a los que faltan"}</Link>
                    )}
                    {draft && (
                        <Link href={`/courses/${draft.id}`} className={primary}>Seguir armando <ArrowRight size={17} aria-hidden="true" /></Link>
                    )}
                </div>
            )}
        </Frame>
    );
}

/**
 * Lo que queda en el lugar de «Finalizar Curso» apenas se finaliza: qué pasó y el
 * paso que sigue, sin tener que subir a buscarlo.
 */
export function CourseFinishedCard({ courseId, courseYear, year, finished, total, courses, offersNext }: {
    courseId: string;
    courseYear: number;
    year: number;
    /** Los que pasaron a «Finalizado». */
    finished: number;
    /** Los que terminaron y siguen activos en el instituto. */
    total: number;
    courses: NextCourse[];
    offersNext: boolean;
}) {
    const creates = offersNext && courses.length === 0;
    const draft = courses.find((c) => c.status === DRAFT);

    return (
        <Frame>
            <div role="status" className="flex items-center gap-4">
                <span className="h-11 w-11 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center" aria-hidden="true"><BadgeCheck size={24} /></span>
                <div className="space-y-1">
                    <h2 className="text-xl font-extrabold tracking-tight">Curso finalizado</h2>
                    {finished > 0 && (
                        <p className="text-sm leading-relaxed text-foreground/80">{finished === 1 ? "Su alumno pasó" : `Sus ${finished} alumnos pasaron`} a «Finalizado».</p>
                    )}
                    {creates && <p className="text-sm leading-relaxed text-muted-foreground">{startNextSentence({ courseYear, year, total })}</p>}
                </div>
            </div>
            {creates && (
                <Link href={`/courses/${courseId}/next`} className={cn(primary, "shrink-0")}>Crear el curso que sigue <ArrowRight size={17} aria-hidden="true" /></Link>
            )}
            {offersNext && draft && (
                <Link href={`/courses/${draft.id}`} className={cn(primary, "shrink-0")}>Seguir armando <ArrowRight size={17} aria-hidden="true" /></Link>
            )}
        </Frame>
    );
}

function Frame({ children }: { children: React.ReactNode }) {
    return (
        <Card className="p-5 sm:p-6 rounded-2xl border-primary/45 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-5">
            {children}
        </Card>
    );
}

/** Al lado de cada alumno del curso terminado: a dónde sigue. */
export function NextCourseChip({ next, year }: { next: NextCourse | undefined; year: number | null }) {
    if (!next) return <span className="text-xs font-semibold text-muted-foreground">{year ? `Sin curso en ${year}` : "Sin curso siguiente"}</span>;
    const isDraft = next.status === DRAFT;
    return (
        <Link
            href={`/courses/${next.id}`}
            title={next.name}
            className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold",
                isDraft ? "border border-dashed border-muted-foreground/70 text-foreground/80" : "bg-primary/10 text-primary"
            )}
        >
            <ArrowRight size={13} strokeWidth={2.4} aria-hidden="true" />
            {next.level?.trim() || next.name} · {isDraft ? "borrador" : next.year}
        </Link>
    );
}
