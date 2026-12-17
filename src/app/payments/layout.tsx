import type { ReactNode } from "react";
import { INSTITUTE_ADMINS, requireRole } from "@/lib/authz";
import { FinanceFrame } from "./components/FinanceFrame";

/**
 * El marco de Finanzas (FEAT-39): el menú, el título y la barra de secciones, que no se
 * vuelven a dibujar al pasar de una sección a otra.
 *
 * No es el control de acceso: cada página hace el suyo con `requireRole`, y acá el rol
 * sólo decide qué secciones se ofrecen. Sin permiso no se dibuja el marco y la página
 * redirige por su cuenta.
 */
export default async function PaymentsLayout({ children }: { children: ReactNode }) {
    const user = await requireRole(INSTITUTE_ADMINS);
    if (!user) return children;

    return <FinanceFrame activeRole={user.activeRole}>{children}</FinanceFrame>;
}
