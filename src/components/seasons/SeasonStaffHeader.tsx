"use client";

import Link from "next/link";
import { Activity } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { useSeason } from "./useSeason";
import { SEASON_HELLO, SeasonGreeting } from "./SeasonGreeting";
import { SeasonTitle } from "./SeasonSticker";
import { SeasonBannerArt, SeasonBelowArt, hasSeasonBannerArt } from "./SeasonStudentHero";

/** El acceso al panel de uso, que es sólo de Dirección (FEAT-11). */
function UsageLink({ dark }: { dark?: boolean }) {
    return (
        <Link href="/dashboard/usage">
            <Button
                variant="outline"
                className={cn(
                    "flex items-center gap-2",
                    dark
                        ? "border-[#5fd3b5]/40 text-[#5fd3b5] hover:bg-white/5 hover:text-[#5fd3b5]"
                        : "border-primary/30 text-primary hover:bg-primary/5"
                )}
            >
                <Activity size={16} />
                Uso del sistema
            </Button>
        </Link>
    );
}

/**
 * El encabezado del Resumen de Dirección, Secretaría y profes.
 *
 * Con una temática prendida es una tarjeta oscura, más baja que la del alumno y
 * sin la frase: arriba el nombre de la página, el saludo grande y el dibujo a la
 * derecha (en el celular, debajo del saludo). Los números siguen quedando a la
 * vista. El resto del año, el encabezado de siempre: el nombre del instituto, el
 * título y la bienvenida.
 */
export function SeasonStaffHeader({ instituteName, title, name, showUsage = false }: {
    instituteName: string;
    title: string;
    name: string;
    showUsage?: boolean;
}) {
    const season = useSeason();
    const hello = season ? SEASON_HELLO[season] : undefined;

    if (season && hello) {
        return (
            <div className="mt-4 relative overflow-hidden rounded-[2rem] bg-slate-900 px-6 py-6 md:px-10 md:py-7 shadow-xl">
                <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-primary/20 rounded-full blur-[80px]" />
                <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-48 h-48 bg-accent/20 rounded-full blur-[60px]" />

                <div className="relative z-10 flex items-center justify-between gap-8">
                    <div className="flex-1 min-w-0">
                        <span className="text-sm font-semibold text-[#5fd3b5] uppercase tracking-wider">{title}</span>
                        <h1 className="mt-1.5 text-[28px] md:text-4xl font-black text-white tracking-tight leading-[1.15]">
                            {hello},<br className="md:hidden" /> {name}!
                        </h1>
                        <p className="mt-1.5 text-slate-300">Las principales novedades, al día.</p>
                        {showUsage && (
                            <div className="mt-5">
                                <UsageLink dark />
                            </div>
                        )}
                        <SeasonBelowArt season={season} place="lowBelow" className="lg:hidden mt-3" />
                    </div>
                    {hasSeasonBannerArt(season) && (
                        <div className="hidden lg:block shrink-0 mr-2">
                            <SeasonBannerArt season={season} place="low" />
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
                <span className="text-sm font-semibold text-primary/80 uppercase tracking-wider">
                    {instituteName}
                </span>
                <h1 className="text-3xl font-bold tracking-tight mt-1"><SeasonTitle text={title} /></h1>
                <p className="text-muted-foreground mt-1">
                    <SeasonGreeting name={name} />
                </p>
            </div>

            {/* El panel de uso es secundario —seguimiento, no trabajo diario—
                así que entra por acá y no por el menú, con la misma forma que
                los accesos de Finanzas (FEAT-11). */}
            {showUsage && (
                <div className="flex flex-wrap items-center gap-3">
                    <UsageLink />
                </div>
            )}
        </div>
    );
}
