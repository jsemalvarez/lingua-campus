"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { SeasonTitle } from "@/components/seasons/SeasonSticker";
import { FinanceSections, currentSection } from "./FinanceSections";
import { GenerateFeesButton } from "./GenerateFeesButton";

/** Lo que comparten todas las pantallas de Finanzas: menú, título, barra y «Generar cuotas». */
export function FinanceFrame({ activeRole, children }: { activeRole: string; children: ReactNode }) {
    const section = currentSection(usePathname());
    // La presentación del módulo (`/payments/tour`) no es una sección: se dibuja entera sola.
    if (!section) return children;

    const isSecretary = activeRole === "SECRETARY";

    return (
        <div className="min-h-screen bg-background pb-20">
            <Navbar currentActiveRole={activeRole} />

            <main className="container mx-auto px-4 sm:px-6 py-6 sm:py-8">
                {/* Por encima del contenido, para que el panel de «Generar cuotas» lo tape. */}
                <header className="relative z-30 mb-6">
                    <div className="relative flex min-h-11 items-center justify-between gap-3">
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                            <SeasonTitle text="Finanzas" />
                        </h1>
                        {section.id === "summary" && !isSecretary && <GenerateFeesButton />}
                    </div>
                    <FinanceSections current={section.id} isSecretary={isSecretary} />
                </header>

                {children}
            </main>
        </div>
    );
}
