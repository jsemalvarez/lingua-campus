import { redirect } from "next/navigation";
import Link from "next/link";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/Button";
import { Bus, CalendarDays, ChevronLeft, Users, History } from "lucide-react";
import { formatDate, instituteToday } from "@/lib/dates";
import { formatCurrency } from "@/lib/utils";
import { outingInclude, summarize } from "./data";
import { NewOutingButton } from "./components/OutingFormDialog";

interface PageProps {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

/**
 * Las salidas (FEAT-36). Se entra desde Cursos. Una salida está en «Próximas»
 * hasta su día, incluido, y al día siguiente pasa sola a «Pasadas»: no hay botón
 * para cerrarla (decidido el 01/12).
 */
export default async function OutingsPage(props: PageProps) {
    const searchParams = await props.searchParams;
    const auth = await requireRole(["ADMIN", "SECRETARY"]);
    if (!auth) redirect("/courses");

    const tab = searchParams.tab === "pasadas" ? "pasadas" : "proximas";
    const today = instituteToday();

    const outings = await prisma.outing.findMany({
        where: {
            instituteId: auth.instituteId,
            date: tab === "proximas" ? { gte: today } : { lt: today }
        },
        include: outingInclude,
        orderBy: { date: tab === "proximas" ? "asc" : "desc" }
    });

    const cards = outings.map((o) => ({ outing: o, s: summarize(o) }));

    return (
        <div className="min-h-screen bg-background pb-20">
            <Navbar currentActiveRole={auth.activeRole} />

            <main className="container mx-auto px-4 sm:px-6 py-8 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-6xl">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                        <Link href="/courses" className="text-sm text-primary hover:underline flex items-center gap-1 mb-2">
                            <ChevronLeft size={14} /> Volver a Cursos
                        </Link>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2">
                            <Bus className="text-primary" size={28} />
                            Salidas
                        </h1>
                        <p className="text-muted-foreground mt-1 text-sm sm:text-base">
                            Quiénes van, de cualquier curso, y quién pagó.
                        </p>
                    </div>
                    <NewOutingButton />
                </div>

                <div className="flex items-center gap-1 bg-muted/30 p-1 rounded-xl w-fit border border-border/40">
                    <Link href="/courses/outings">
                        <Button variant="ghost" size="sm" className={`px-4 sm:px-6 py-2 rounded-lg transition-all ${tab === "proximas" ? "bg-background shadow-sm border border-border/60 text-foreground font-bold" : "text-muted-foreground hover:text-foreground"}`}>
                            <CalendarDays size={16} className="mr-2 text-emerald-500" /> Próximas
                        </Button>
                    </Link>
                    <Link href="/courses/outings?tab=pasadas">
                        <Button variant="ghost" size="sm" className={`px-4 sm:px-6 py-2 rounded-lg transition-all ${tab === "pasadas" ? "bg-background shadow-sm border border-border/60 text-foreground font-bold" : "text-muted-foreground hover:text-foreground"}`}>
                            <History size={16} className="mr-2 text-amber-500" /> Pasadas
                        </Button>
                    </Link>
                </div>

                {cards.length === 0 ? (
                    <div className="text-center py-20 bg-muted/20 rounded-3xl border border-dashed border-border/60">
                        <div className="h-16 w-16 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto mb-4">
                            <Bus size={32} />
                        </div>
                        <h2 className="text-xl font-bold">{tab === "proximas" ? "No hay salidas próximas" : "Todavía no hay salidas pasadas"}</h2>
                        <p className="text-muted-foreground mt-2 max-w-xs mx-auto text-sm">
                            {tab === "proximas"
                                ? "Creá una salida y después sumá a los que van, de cualquier curso."
                                : "Al día siguiente de cada salida, la vas a encontrar acá."}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {cards.map(({ outing, s }) => {
                            const goingCount = s.going.length;
                            const pct = (n: number) => (goingCount === 0 ? 0 : (n / goingCount) * 100);
                            const past = tab === "pasadas";
                            return (
                                <article key={outing.id} className="bg-card border border-border rounded-2xl overflow-hidden flex flex-col md:flex-row border-l-4 border-l-primary">
                                    <div className="flex-[1_1_300px] p-6 flex flex-col gap-2">
                                        <h2 className="text-lg font-extrabold tracking-tight">{outing.name}</h2>
                                        <p className="text-sm text-muted-foreground flex items-center gap-2">
                                            <CalendarDays size={15} className="text-primary" />
                                            <span className="text-foreground font-semibold first-letter:uppercase">{formatDate(outing.date, "day", "weekdayDayMonth")}</span>
                                        </p>
                                        <p className="text-sm text-muted-foreground"><span className="text-foreground font-bold">${formatCurrency(outing.price)}</span> por alumno</p>
                                    </div>

                                    <div className="flex-[1_1_300px] p-6 md:border-l border-t md:border-t-0 border-border flex flex-col gap-3">
                                        <p className="text-sm font-bold flex items-center gap-2">
                                            <Users size={15} className="text-blue-400" />
                                            {past ? "Fueron" : "Van"} {goingCount} {goingCount === 1 ? "alumno" : "alumnos"}
                                            {s.courseCount > 0 && <span className="text-muted-foreground font-medium">de {s.courseCount} {s.courseCount === 1 ? "curso" : "cursos"}</span>}
                                        </p>
                                        <div role="img" aria-label={`${s.goingPaidCount} de ${goingCount} ya pagaron`} className="h-2 rounded-full bg-muted overflow-hidden flex">
                                            <div className="bg-primary" style={{ width: `${pct(s.goingPaidCount)}%` }} />
                                            <div className="bg-amber-500" style={{ width: `${pct(s.goingPartialCount)}%` }} />
                                        </div>
                                        <p className="text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
                                            <span><span className="text-primary font-bold">{s.goingPaidCount}</span> pagaron</span>
                                            <span><span className="text-amber-500 font-bold">{s.goingPartialCount}</span> pagaron una parte</span>
                                            <span><span className="text-foreground font-bold">{s.goingUnpaidCount}</span> sin pagar</span>
                                        </p>
                                    </div>

                                    <div className="flex-[1_1_240px] p-6 md:border-l border-t md:border-t-0 border-border flex flex-col justify-between gap-4">
                                        <div className="flex flex-col gap-1">
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Falta cobrar</span>
                                            <span className={`text-2xl font-extrabold ${s.owedTotal > 0 ? "text-amber-500" : "text-primary"}`}>${formatCurrency(s.owedTotal)}</span>
                                        </div>
                                        <Link href={`/courses/outings/${outing.id}`}>
                                            <Button className="w-full font-bold">Administrar salida</Button>
                                        </Link>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </main>
        </div>
    );
}
