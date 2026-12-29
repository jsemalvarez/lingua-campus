"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ArrowDownLeft, ArrowUpRight, DollarSign, FileCheck, LayoutGrid, PencilLine, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type SectionId = "summary" | "debtors" | "exam" | "collections" | "expenses" | "payroll" | "corrections";

interface Section {
    id: SectionId;
    href: string;
    label: string;
    icon: LucideIcon;
    /** Sólo de la Dirección: la secretaría no ve los totales de la caja, los egresos ni las correcciones. */
    directorOnly?: boolean;
}

/**
 * Las secciones de Finanzas, en el orden de la barra. Los permisos no se deciden acá:
 * cada página los verifica con `requireRole`, y esto es qué se le ofrece a cada rol.
 */
const SECTIONS: Section[] = [
    { id: "summary", href: "/payments", label: "Resumen", icon: LayoutGrid },
    { id: "debtors", href: "/payments/debtors", label: "Deudores", icon: AlertCircle },
    { id: "exam", href: "/payments/exam", label: "Examen", icon: FileCheck },
    { id: "collections", href: "/payments/collections", label: "Cobros", icon: ArrowUpRight, directorOnly: true },
    { id: "expenses", href: "/payments/expenses", label: "Gastos", icon: ArrowDownLeft, directorOnly: true },
    { id: "payroll", href: "/payments/payroll", label: "Sueldos", icon: DollarSign, directorOnly: true },
    { id: "corrections", href: "/payments/corrections", label: "Correcciones", icon: PencilLine, directorOnly: true },
];

/** La sección de una dirección, o `undefined` si no es una de las de la barra. */
export function currentSection(pathname: string): Section | undefined {
    return SECTIONS.find((s) => s.href === pathname);
}

/**
 * La barra de secciones. Donde no entra entera se desliza, y un difuminado a la derecha
 * avisa que sigue.
 */
export function FinanceSections({ current, isSecretary }: { current: SectionId; isSecretary: boolean }) {
    const navRef = useRef<HTMLElement>(null);
    const [hasMore, setHasMore] = useState(false);

    const measure = () => {
        const nav = navRef.current;
        if (nav) setHasMore(nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4);
    };

    useEffect(() => {
        const nav = navRef.current;
        if (!nav) return;
        const observer = new ResizeObserver(measure);
        observer.observe(nav);
        return () => observer.disconnect();
    }, []);

    // La sección abierta queda a la vista. Se mueve sólo la barra, no la página.
    useEffect(() => {
        const nav = navRef.current;
        const tab = nav?.querySelector<HTMLElement>("[aria-current=page]");
        if (!nav || !tab) return;
        nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
    }, [current]);

    // Los cobros se abren en el mes que se está mirando en el Resumen.
    const params = useSearchParams();
    const month = params.get("month");
    const year = params.get("year");
    const hrefFor = (s: Section) =>
        s.id === "collections" && current === "summary" && month && year
            ? `${s.href}?${new URLSearchParams({ year, month })}`
            : s.href;

    return (
        <div className="relative -mx-4 mt-2 sm:mx-0">
            <nav
                ref={navRef}
                onScroll={measure}
                aria-label="Secciones de Finanzas"
                className="relative flex overflow-x-auto overflow-y-hidden border-b border-border px-1 sm:px-0 lg:gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
                {SECTIONS.filter((s) => !isSecretary || !s.directorOnly).map((s) => {
                    const isCurrent = s.id === current;
                    return (
                        <Link
                            key={s.id}
                            href={hrefFor(s)}
                            aria-current={isCurrent ? "page" : undefined}
                            className={cn(
                                "flex h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors lg:px-3.5",
                                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                                isCurrent
                                    ? "border-primary text-foreground"
                                    : "border-transparent text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <s.icon size={16} aria-hidden className={cn("hidden lg:block", isCurrent && "text-primary")} />
                            {s.label}
                        </Link>
                    );
                })}
            </nav>
            {hasMore && (
                <span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 right-0 mb-px w-10 bg-gradient-to-l from-background to-transparent"
                />
            )}
        </div>
    );
}
