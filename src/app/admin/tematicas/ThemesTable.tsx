"use client";

import { useState, useTransition, type CSSProperties } from "react";
import { AlertCircle, CheckCircle2, Crown, Egg, Flower, Ghost, Info, Leaf, Lock, Snowflake, Sun, Wine, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { turnSeasonOffAction, turnSeasonOffForAllAction, turnSeasonOnAction, turnSeasonOnForAllAction } from "../actions";
import { DESIGNED_SEASONS, SEASONS, SEASON_INFO, seasonTint as tint, type Season } from "@/lib/seasons";

const ICONS: Record<Season, LucideIcon> = {
    CHRISTMAS: Wine,
    EPIPHANY: Crown,
    SUMMER: Sun,
    EASTER: Egg,
    AUTUMN: Leaf,
    WINTER: Snowflake,
    SPRING: Flower,
    HALLOWEEN: Ghost,
};

export interface ThemeInstitute {
    id: string;
    name: string;
    subdomain: string;
    inactive: boolean;
    season: Season | null;
    /** «8/12»: el día en que se prendió, ya armado en el servidor. */
    sinceLabel: string | null;
}

type Notice = { tone: "ok" | "warn" | "error"; title: string; body?: string };

/** «A», «A y B», «A, B y C». */
function joinNames(names: string[]): string {
    if (names.length <= 1) return names.join("");
    return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

const plural = (n: number) => (n === 1 ? "instituto" : "institutos");

/**
 * El color de la temática para escribir: el oscuro en modo claro (`--ink`) y el
 * propio en el oscuro (`--hue`), salvo que tenga uno para la noche. `--color` es
 * el propio, para el ícono en modo claro.
 */
const inkVars = (s: Season) => {
    const { ink, color, night } = SEASON_INFO[s];
    return { "--ink": ink, "--hue": night ?? color, "--color": color } as CSSProperties;
};

/**
 * La tabla de la pestaña «Temáticas»: una columna por temática (cuántos la tienen,
 * «Prender en todos» y «Apagar en todos») y una fila por instituto con sus llaves.
 * La regla es la misma que en el servidor: una por instituto, y mientras una está
 * prendida las demás quedan con candado.
 */
export function ThemesTable({ institutes, suggested }: { institutes: ThemeInstitute[]; suggested: Record<Season, string> }) {
    const [isPending, startTransition] = useTransition();
    const [working, setWorking] = useState<string | null>(null);
    const [notice, setNotice] = useState<Notice | null>(null);
    // Los que quedaron afuera del último «Prender en todos», para marcar su celda.
    const [leftOut, setLeftOut] = useState<{ season: Season; ids: string[] } | null>(null);

    const total = institutes.length;
    const countOf = (s: Season) => institutes.filter((i) => i.season === s).length;

    const run = (key: string, task: () => Promise<void>) => {
        setNotice(null);
        setWorking(key);
        startTransition(async () => {
            await task();
            setWorking(null);
        });
    };

    const toggle = (inst: ThemeInstitute, s: Season) =>
        run(`${inst.id}:${s}`, async () => {
            const result = inst.season === s ? await turnSeasonOffAction(inst.id, s) : await turnSeasonOnAction(inst.id, s);
            if (!result.success) setNotice({ tone: "error", title: result.error ?? "No se pudo cambiar la temática." });
        });

    const onForAll = (s: Season) =>
        run(`on:${s}`, async () => {
            const result = await turnSeasonOnForAllAction(s);
            if (!result.success) {
                setNotice({ tone: "error", title: result.error });
                return;
            }
            const name = SEASON_INFO[s].name;
            const title = `Prendiste ${name} en ${result.withIt} de ${result.total} ${plural(result.total)}.`;
            const skipped = result.skipped;
            if (skipped.length === 0) {
                setLeftOut(null);
                setNotice({ tone: "ok", title });
                return;
            }
            setLeftOut({ season: s, ids: skipped.map((k) => k.id) });
            if (skipped.length === 1) {
                const other = SEASON_INFO[skipped[0].season].name;
                setNotice({
                    tone: "warn",
                    title,
                    body: `Quedó afuera ${skipped[0].name}, que tiene ${other}. Para sumarlo, apagá ${other} en su fila y prendé ${name}.`,
                });
            } else {
                const list = joinNames(skipped.map((k) => `${k.name} (${SEASON_INFO[k.season].name})`));
                setNotice({
                    tone: "warn",
                    title,
                    body: `Quedaron afuera ${list}, que tienen otra prendida. Para sumarlos, apagá la que tienen en su fila y prendé ${name}.`,
                });
            }
        });

    const offForAll = (s: Season) =>
        run(`off:${s}`, async () => {
            const result = await turnSeasonOffForAllAction(s);
            if (!result.success) {
                setNotice({ tone: "error", title: result.error });
                return;
            }
            const name = SEASON_INFO[s].name;
            if (leftOut?.season === s) setLeftOut(null);
            setNotice({
                tone: "ok",
                title: result.turnedOff === 0
                    ? `${name} no estaba prendida en ningún instituto.`
                    : `Apagaste ${name} en ${result.turnedOff} ${plural(result.turnedOff)}.`,
            });
        });

    if (total === 0) {
        return (
            <div className="py-16 text-center border-2 border-dashed border-border/50 rounded-2xl text-sm text-muted-foreground italic">
                Todavía no hay institutos.
            </div>
        );
    }

    // Fondo opaco para el encabezado: la primera columna queda fija al correr la tabla de costado.
    const headBg = "bg-[color-mix(in_srgb,var(--c-muted)_35%,var(--c-card))]";

    return (
        <div className="space-y-4">
            {notice && (
                <div
                    role={notice.tone === "error" ? "alert" : "status"}
                    className={cn(
                        "flex items-start gap-3 p-4 rounded-xl border",
                        notice.tone === "warn" && "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200",
                        notice.tone === "ok" && "border-primary/30 bg-primary/10 text-[#1f7a64] dark:text-primary",
                        notice.tone === "error" && "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400"
                    )}
                >
                    {notice.tone === "warn" ? (
                        <Info size={20} className="shrink-0 mt-px" />
                    ) : notice.tone === "ok" ? (
                        <CheckCircle2 size={20} className="shrink-0 mt-px" />
                    ) : (
                        <AlertCircle size={20} className="shrink-0 mt-px" />
                    )}
                    <div className="flex-1 min-w-0 space-y-1 text-sm leading-5">
                        <p className="font-bold">{notice.title}</p>
                        {notice.body && <p>{notice.body}</p>}
                    </div>
                    <button
                        type="button"
                        aria-label="Cerrar el aviso"
                        onClick={() => setNotice(null)}
                        className="size-8 shrink-0 -my-1 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            <div className="rounded-xl border border-border/60 bg-card shadow-md overflow-x-auto">
                <table className="w-full min-w-[1200px] border-separate border-spacing-0 text-sm">
                    <thead>
                        <tr>
                            <th scope="col" className={cn("sticky left-0 z-10 w-[16%] p-4 text-left align-bottom border-b border-border/60", headBg)}>
                                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Instituto</span>
                            </th>
                            {SEASONS.map((s) => {
                                const { name, color } = SEASON_INFO[s];
                                const Icon = ICONS[s];
                                const designed = DESIGNED_SEASONS.includes(s);
                                const count = countOf(s);
                                return (
                                    <th key={s} scope="col" className={cn("w-[10.5%] px-2 py-4 align-top text-center font-normal border-b border-l border-border/60", headBg)}>
                                        <div className="flex flex-col items-center gap-2" style={inkVars(s)}>
                                            <span
                                                className={cn(
                                                    "size-[34px] rounded-[10px] flex items-center justify-center",
                                                    designed && "text-[var(--color)] dark:text-[var(--hue)]",
                                                )}
                                                style={{ backgroundColor: tint(color, designed ? 0.12 : 0.05), color: designed ? undefined : tint(color, 0.4) }}
                                            >
                                                <Icon size={18} />
                                            </span>
                                            <span className={cn("min-h-[34px] flex items-center text-[13px] leading-[17px] font-bold", !designed && "text-muted-foreground/50")}>
                                                {name}
                                            </span>
                                            <span className={cn("min-h-7 text-[11px] leading-[14px] font-medium", designed ? "text-muted-foreground" : "text-muted-foreground/50")}>
                                                Sugerida:<br />{suggested[s]}
                                            </span>
                                            {designed ? (
                                                <>
                                                    <span
                                                        className="inline-flex items-center h-[22px] px-2.5 rounded-full text-[11px] font-bold text-[var(--ink)] dark:text-[var(--hue)]"
                                                        style={{ backgroundColor: tint(color, 0.12) }}
                                                    >
                                                        En {count} de {total}
                                                    </span>
                                                    <div className="flex flex-col gap-1.5 w-full">
                                                        <button
                                                            type="button"
                                                            onClick={() => onForAll(s)}
                                                            disabled={isPending || count === total}
                                                            className={cn(
                                                                "h-8 w-full px-1 rounded-lg text-xs font-semibold whitespace-nowrap text-white bg-[var(--ink)] transition-opacity",
                                                                "disabled:opacity-40 enabled:hover:opacity-90 enabled:cursor-pointer",
                                                                working === `on:${s}` && "opacity-60"
                                                            )}
                                                        >
                                                            Prender en todos
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => offForAll(s)}
                                                            disabled={isPending || count === 0}
                                                            className={cn(
                                                                "h-8 w-full px-1 rounded-lg border border-border bg-background text-xs font-semibold whitespace-nowrap transition-colors",
                                                                "disabled:opacity-40 enabled:hover:bg-muted/60 enabled:cursor-pointer",
                                                                working === `off:${s}` && "opacity-60"
                                                            )}
                                                        >
                                                            Apagar en todos
                                                        </button>
                                                    </div>
                                                </>
                                            ) : (
                                                <span className="min-h-[92px] flex items-center text-[11px] leading-[15px] text-muted-foreground/60">
                                                    Sin diseño<br />todavía
                                                </span>
                                            )}
                                        </div>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {institutes.map((inst, row) => {
                            const last = row === institutes.length - 1;
                            return (
                                <tr key={inst.id}>
                                    <th scope="row" className={cn("sticky left-0 z-10 bg-card px-4 py-3.5 text-left align-middle font-normal border-border/60", !last && "border-b")}>
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-sm font-semibold">{inst.name}</span>
                                            <span className="text-xs text-muted-foreground">
                                                {inst.subdomain}
                                                {inst.inactive && <span className="ml-1.5 font-semibold text-red-600 dark:text-red-400">· Inactivo</span>}
                                            </span>
                                        </div>
                                    </th>
                                    {SEASONS.map((s) => {
                                        const { name, color } = SEASON_INFO[s];
                                        const on = inst.season === s;
                                        const designed = DESIGNED_SEASONS.includes(s);
                                        const locked = !on && (inst.season !== null || !designed);
                                        const wasLeftOut = !on && leftOut?.season === s && leftOut.ids.includes(inst.id);
                                        const busy = working === `${inst.id}:${s}`;
                                        return (
                                            <td
                                                key={s}
                                                className={cn(
                                                    "px-2 py-3.5 text-center align-middle border-l border-border/40",
                                                    !last && "border-b border-b-border/60",
                                                    wasLeftOut && "bg-amber-50 dark:bg-amber-950/30"
                                                )}
                                            >
                                                <div className="flex flex-col items-center gap-1.5" style={inkVars(s)}>
                                                    <button
                                                        type="button"
                                                        role="switch"
                                                        aria-checked={on}
                                                        aria-label={on ? `Apagar ${name} en ${inst.name}` : `Prender ${name} en ${inst.name}`}
                                                        disabled={locked || isPending}
                                                        onClick={() => toggle(inst, s)}
                                                        className={cn(
                                                            "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                                                            on ? "" : locked ? "bg-muted/50" : "bg-muted hover:bg-muted-foreground/25",
                                                            !locked && !isPending && "cursor-pointer",
                                                            busy && "opacity-60"
                                                        )}
                                                        style={on ? { backgroundColor: color } : undefined}
                                                    >
                                                        <span
                                                            className={cn(
                                                                "absolute top-0.5 size-5 rounded-full bg-white shadow flex items-center justify-center transition-[left] motion-reduce:transition-none",
                                                                on ? "left-[22px]" : "left-0.5"
                                                            )}
                                                        >
                                                            {locked && <Lock size={11} strokeWidth={2.4} className="text-muted-foreground/60" />}
                                                        </span>
                                                    </button>
                                                    {on ? (
                                                        <span className="text-[11px] leading-[14px] font-semibold text-[var(--ink)] dark:text-[var(--hue)]">
                                                            desde el {inst.sinceLabel}
                                                        </span>
                                                    ) : wasLeftOut ? (
                                                        <span className="text-[11px] leading-[14px] font-bold text-amber-800 dark:text-amber-300">Quedó afuera</span>
                                                    ) : (
                                                        <span aria-hidden="true" className="text-[11px] leading-[14px] invisible">·</span>
                                                    )}
                                                </div>
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
