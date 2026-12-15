import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { requireSuperadmin } from "@/lib/authz";
import prisma from "@/lib/prisma";
import { formatDate } from "@/lib/dates";
import { countNewIssues } from "@/lib/errors/panel";
import { SEASONS, suggestedLabel, type Season } from "@/lib/seasons";
import { AdminNavbar } from "../institutes/AdminNavbar";
import { ThemesTable, type ThemeInstitute } from "./ThemesTable";

/**
 * Pestaña «Temáticas» del super administrador: todos los institutos con la
 * temática que tiene cada uno, las llaves de a una y los botones para prender o
 * apagar en todos. El diseño está en el lienzo «Navidad en el campus», página
 * «Super administrador» (aprobado el 13/12/2026).
 */
export default async function AdminThemesPage() {
    if (!await requireSuperadmin()) redirect("/login");

    const [institutes, newErrors] = await Promise.all([
        prisma.institute.findMany({
            select: { id: true, name: true, subdomain: true, status: true, season: true, seasonSince: true },
            orderBy: { name: "asc" },
        }),
        countNewIssues(),
    ]);

    // Las fechas se arman acá, con el día del instituto, y no en el navegador.
    const suggested = Object.fromEntries(SEASONS.map((s) => [s, suggestedLabel(s)])) as Record<Season, string>;
    const rows: ThemeInstitute[] = institutes.map((i) => ({
        id: i.id,
        name: i.name,
        subdomain: i.subdomain,
        inactive: i.status !== "ACTIVE",
        season: i.season,
        sinceLabel: i.seasonSince ? formatDate(i.seasonSince, "moment", "numericDayMonthShort") : null,
    }));

    return (
        <div className="min-h-screen bg-background text-foreground">
            <AdminNavbar newErrors={newErrors} />

            <main className="container mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
                <header className="flex items-center gap-4">
                    <div className="h-12 w-12 shrink-0 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                        <Sparkles size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Temáticas</h1>
                        <p className="text-sm text-muted-foreground mt-0.5">
                            Una por instituto, prendida a mano. Las fechas son una sugerencia: nada se prende ni se apaga solo.
                        </p>
                    </div>
                </header>

                <ThemesTable institutes={rows} suggested={suggested} />
            </main>
        </div>
    );
}
