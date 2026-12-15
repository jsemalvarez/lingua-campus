"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { HelpCircle, LogOut, Menu, UserCircle } from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { cn } from "@/lib/utils";
import { useCloseOnOutside } from "@/components/layout/useCloseOnOutside";

/**
 * El menú de la cuenta, para la barra de arriba cuando no entran todos los íconos
 * (celular y tablet, debajo de `lg`): junta «Mi perfil», el centro de ayuda, el
 * tema y «Cerrar sesión» detrás de las tres rayas. En la compu la barra los
 * sigue mostrando sueltos.
 *
 * Existe porque con el selector de rol («Modo Secretaría») la barra no entraba en
 * 375 px: el perfil quedaba cortado y cerrar sesión, afuera de la pantalla.
 */
export function AccountMenu({ showHelp, className }: { showHelp: boolean; className?: string }) {
    // El menú recuerda en qué página se abrió: si la página cambia, queda cerrado solo.
    const pathname = usePathname();
    const [openOn, setOpenOn] = useState<string | null>(null);
    const isOpen = openOn === pathname;
    const setIsOpen = (open: boolean) => setOpenOn(open ? pathname : null);

    const rootRef = useRef<HTMLDivElement>(null);
    const close = useCallback(() => setOpenOn(null), []);
    useCloseOnOutside(rootRef, isOpen, close);

    const itemClass = "flex w-full items-center gap-3 px-4 py-2.5 text-sm font-medium text-foreground/90 hover:bg-muted/60 transition-colors";

    return (
        <div ref={rootRef} className={cn("relative", className)}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                aria-label="Más opciones"
                aria-expanded={isOpen}
                aria-haspopup="menu"
                className={cn(
                    "flex h-8 w-8 sm:h-9 sm:w-9 rounded-xl items-center justify-center transition-colors border",
                    isOpen
                        ? "text-primary bg-primary/10 border-primary/20"
                        : "text-muted-foreground border-transparent hover:text-primary hover:bg-primary/10 hover:border-primary/20"
                )}
            >
                <Menu size={20} />
            </button>

            {isOpen && (
                <>
                    <div
                        role="menu"
                        className="absolute right-0 top-full mt-2 w-64 bg-card border border-border/60 shadow-xl rounded-2xl z-50 py-2 animate-in fade-in zoom-in-95 duration-200"
                    >
                        <Link href="/profile" role="menuitem" className={itemClass} onClick={() => setIsOpen(false)}>
                            <UserCircle size={18} className="text-muted-foreground" />
                            Mi perfil
                        </Link>
                        {showHelp && (
                            <Link href="/dashboard/help" role="menuitem" className={itemClass} onClick={() => setIsOpen(false)}>
                                <HelpCircle size={18} className="text-muted-foreground" />
                                Centro de ayuda
                            </Link>
                        )}
                        <div className="flex items-center justify-between gap-3 px-4 py-2">
                            <span className="text-sm font-medium text-foreground/90">Tema</span>
                            <ThemeToggle variant="full" />
                        </div>
                        <div className="my-1 border-t border-border/40" />
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => signOut({ callbackUrl: "/login" })}
                            className={cn(itemClass, "text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30")}
                        >
                            <LogOut size={17} />
                            Cerrar sesión
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
