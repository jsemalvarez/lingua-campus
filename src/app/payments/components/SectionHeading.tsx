import type { ReactNode } from "react";

/** El título de una sección de Finanzas, debajo de la barra. El de la página es «Finanzas». */
export function SectionHeading({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{title}</h2>
            {children && <div className="mt-1 text-sm text-muted-foreground">{children}</div>}
        </div>
    );
}
