"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useResourcesIsNew } from "@/lib/resourcesSeen";
import { Button } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { LayoutDashboard, Users, GraduationCap, DollarSign, Clock, BookOpen, LogOut, LogIn, UserCircle, Settings, HelpCircle, Brain, Mail, ClipboardList, Shapes } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import { useTenant } from "@/components/providers/TenantProvider";
import Image from "next/image";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { MessagesBell } from "@/components/layout/MessagesBell";
import { RoleSwitcher } from "@/components/layout/RoleSwitcher";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { StudyBackground } from "@/components/layout/StudyBackground";
import { StudentQRModal } from "@/components/layout/StudentQRModal";
import { isMinorStudent } from "@/lib/dates";
import { SeasonGarland } from "@/components/seasons/SeasonGarland";
import { SeasonLogoDeco, SeasonNameDeco } from "@/components/seasons/SeasonNameDeco";
import { useSeason } from "@/components/seasons/useSeason";

/**
 * Premium dashboard navigation bar.
 * Desktop: top sticky bar with logo + links + actions.
 * Mobile and tablet (below `lg`): top bar with logo, role switcher, messages,
 * notifications and the account menu (profile, help, theme, sign out) + fixed
 * bottom tab bar with icons.
 */
export function Navbar({
    className,
    currentActiveRole
}: {
    className?: string;
    /**
     * Rol activo, resuelto en el servidor con `getActiveRole`: mira la cookie
     * `lingua_current_role` y, si no sirve, aplica la prioridad de `roles.ts`.
     *
     * **Es obligatorio a propósito.** Antes era opcional y 11 pantallas se
     * olvidaban de pasarlo; el menú caía a `userRoles[0]` —el primer elemento
     * del array, sin prioridad— y a una secretaria con
     * `roles: ['TEACHER', 'SECRETARY']` le mostraba el menú de profesora. Con la
     * prop obligatoria, la próxima pantalla que se olvide no compila. Ver BUG-04.
     */
    currentActiveRole: string;
}) {
    const pathname = usePathname();
    const { data: session, status } = useSession();
    const tenant = useTenant();
    const season = useSeason();

    const brandName = tenant ? tenant.name : "Lingua Campus";
    const primaryColor = "#4F46E5";

    const sessionUser = session?.user;
    const userRoles: string[] = sessionUser?.roles ?? [];
    
    // El servidor ya resolvió el rol activo. Acá no se adivina ni se guarda en
    // estado: `switchRoleAction` escribe la cookie y redirige, así que el cambio
    // de rol vuelve por una renderización nueva con la prop ya actualizada.
    //
    // Lo que había antes era un `useEffect` que leía `lingua_current_role` desde
    // `document.cookie`. Esa cookie se escribe con `httpOnly: true`, que es
    // precisamente lo que impide que el navegador la exponga a JavaScript: el
    // `find` devolvía `undefined` siempre, en todos los navegadores, desde el
    // primer día.
    const activeRole = currentActiveRole;
    const showHelp = activeRole === "ADMIN" || activeRole === "SECRETARY" || activeRole === "SUPERADMIN";

    // /messages is shown as an icon in the right-side actions area (desktop) and in the bottom tab (mobile).
    // It is intentionally excluded from allNavLinks to avoid appearing in the left desktop nav.
    const allNavLinks = [
        { href: "/dashboard", label: "Resumen", icon: LayoutDashboard, roles: ["ADMIN", "TEACHER", "STUDENT", "GUARDIAN", "SECRETARY", "SUPERADMIN"] },
        { href: "/academics", label: "Progreso", icon: GraduationCap, roles: ["STUDENT"] },
        { href: "/practice", label: "Práctica", icon: Brain, roles: ["STUDENT"] },
        { href: "__qr__", label: "Mi QR", icon: Brain, roles: ["STUDENT"] }, // icon overridden in render
        { href: "/administration", label: "Administración", icon: DollarSign, roles: ["STUDENT"] },
        { href: "/teachers", label: "Personal", icon: GraduationCap, roles: ["ADMIN", "SUPERADMIN"] },
        { href: "/students", label: "Estudiantes", icon: Users, roles: ["ADMIN", "SECRETARY", "TEACHER", "SUPERADMIN"] },
        { href: "/courses", label: "Cursos", icon: BookOpen, roles: ["ADMIN", "TEACHER", "SECRETARY", "SUPERADMIN"] },
        { href: "/schedule", label: "Calendario", icon: Clock, roles: ["ADMIN", "TEACHER", "SECRETARY", "SUPERADMIN"] },
        { href: "/resources", label: "Recursos", icon: Shapes, roles: ["TEACHER"] },
        { href: "/guardian/academics", label: "Progreso", icon: GraduationCap, roles: ["GUARDIAN"] },
        { href: "/guardian/payments", label: "Administración", icon: DollarSign, roles: ["GUARDIAN"] },
        { href: "/payments", label: "Finanzas", icon: DollarSign, roles: ["ADMIN", "SECRETARY", "SUPERADMIN"] },
        { href: "/dashboard/settings/institute", label: "Configurar", icon: Settings, roles: ["ADMIN", "SUPERADMIN"] },
        { href: "/dashboard/settings/reports", label: "Informes", icon: ClipboardList, roles: ["ADMIN", "SUPERADMIN", "SECRETARY"] },
    ];

    // Mobile bottom tab uses the same links as desktop (no /messages — it's in the top bar)
    const allNavLinksMobile = [...allNavLinks];

    // Punto de «nuevo» sobre Recursos hasta que el docente abre la página en este dispositivo.
    const resourcesIsNew = useResourcesIsNew();

    // Sin fecha de nacimiento, el alumno es menor: la misma regla que la página
    // de Administración (`isMinorStudent`). La fecha la relee la sesión cada
    // pocos minutos, así que cargarla después alcanza sin volver a entrar.
    const isMinor = activeRole === "STUDENT" && isMinorStudent(sessionUser?.birthDate);

    const navLinks = allNavLinks.filter(link => {
        if ((link.href === "/payments" || link.href === "/administration") && activeRole === "STUDENT" && isMinor) return false;
        return link.roles.includes(activeRole);
    });

    const mobileNavLinks = allNavLinksMobile.filter(link => {
        if ((link.href === "/payments" || link.href === "/administration") && activeRole === "STUDENT" && isMinor) return false;
        return link.roles.includes(activeRole);
    });

    return (
        <>
            <StudyBackground />
            {/* TOP NAVBAR */}
            <nav className={cn("sticky top-0 z-50 w-full glass border-b border-border/50", className)}>
                <div className="container mx-auto flex h-14 sm:h-16 items-center justify-between px-4 sm:px-6">

                    {/* Logo */}
                    <Link href="/dashboard" className="flex items-center gap-2 group shrink-0">
                        <div className="relative h-7 w-7 sm:h-8 sm:w-8 premium-gradient rounded-lg flex items-center justify-center text-white font-bold text-sm group-hover:scale-105 transition-transform shadow-sm">
                            {brandName.charAt(0).toUpperCase()}
                            {/* En el celular, lo de la temporada cuelga sobre la esquina de la letra (espacio «Junto al nombre»). */}
                            <SeasonLogoDeco className="md:hidden" />
                        </div>
                        <span className="text-lg sm:text-xl font-bold tracking-tight text-foreground/90 group-hover:text-primary transition-colors">
                            {brandName.split(' ')[0]} <span className="text-primary hidden sm:inline">{brandName.split(' ').slice(1).join(' ')}</span>
                        </span>
                        {/* Desde la tablet, al lado del nombre. */}
                        <SeasonNameDeco className="hidden md:block" />
                    </Link>

                    {/* Right side actions */}
                    <div className="flex items-center gap-2 sm:gap-3 ml-auto">
                        {/* Con sesión, debajo de `lg` el tema va adentro del menú de la cuenta; mientras
                            la sesión carga tampoco se muestra, para que no aparezca y se vaya. */}
                        <ThemeToggle variant="icon" className={status === "unauthenticated" ? undefined : "hidden lg:flex"} />

                        {status === "authenticated" ? (
                            <>
                                {/* Selector de Roles - Nuevo */}
                                <RoleSwitcher 
                                    currentRole={activeRole} 
                                    availableRoles={userRoles} 
                                />

                                {sessionUser?.id && (
                                    <>
                                        <MessagesBell
                                            userId={sessionUser.id}
                                            variant="icon"
                                            isActive={pathname.startsWith("/messages")}
                                        />
                                        <NotificationBell userId={sessionUser.id} />
                                    </>
                                )}

                                {/* En la compu, ayuda, perfil y salir van sueltos; debajo de `lg` no
                                    entran con el selector de rol y van juntos en el menú de la cuenta. */}
                                {showHelp && (
                                    <Link href="/dashboard/help"
                                        className="hidden lg:flex h-8 w-8 sm:h-9 sm:w-9 rounded-xl items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors border border-transparent hover:border-primary/20"
                                        title="Centro de Ayuda"
                                    >
                                        <HelpCircle size={20} />
                                    </Link>
                                )}

                                <Link href="/profile"
                                    className="hidden lg:flex h-8 w-8 sm:h-9 sm:w-9 rounded-xl items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors border border-transparent hover:border-primary/20"
                                    title="Mi Perfil"
                                >
                                    <UserCircle size={20} />
                                </Link>

                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => signOut({ callbackUrl: '/login' })}
                                    className="hidden lg:inline-flex text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/40 h-8 w-8 sm:h-9 sm:w-9 rounded-xl transition-colors"
                                    title="Cerrar sesión"
                                >
                                    <LogOut size={17} />
                                </Button>

                                <AccountMenu showHelp={showHelp} className="lg:hidden" />
                            </>
                        ) : status === "unauthenticated" ? (
                            <Link href="/login" className="hidden sm:block">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-9 px-4 font-semibold text-sm border-primary/30 text-primary hover:bg-primary/10 rounded-xl"
                                >
                                    <LogIn size={16} className="mr-2" />
                                    Ingresar
                                </Button>
                            </Link>
                        ) : null}
                    </div>
                </div>

                {/* La guirnalda de la temporada cuelga del borde de abajo de la barra,
                    desde el menú de la izquierda hasta la otra punta (espacio «Franja»). */}
                {season && (
                    <SeasonGarland className={cn("absolute top-full right-0 left-0", status === "authenticated" && "md:left-20")} />
                )}
            </nav>

            {/* RESPONSIVE BOTTOM / LEFT SIDEBAR */}
            {status === "authenticated" && (
                <>
                    <style>{`
                        @media (min-width: 768px) {
                            main {
                                padding-left: 5rem;
                                transition: padding-left 0.2s ease-in-out;
                            }
                        }
                    `}</style>
                    <div className="fixed bottom-0 left-0 right-0 z-40 md:top-16 md:bottom-0 md:right-auto md:w-20 md:border-t-0 md:border-r glass border-t border-border/50 safe-area-bottom">
                        <div className="flex items-center justify-around h-14 px-2 md:flex-col md:justify-start md:h-full md:w-full md:py-4 md:gap-2 overflow-y-auto custom-scrollbar">
                            {mobileNavLinks.map(({ href, label, icon: Icon }) => {
                                const isActive = pathname === href || (pathname.startsWith(href) && href !== "/dashboard");
                                if (href === "__qr__" && sessionUser?.id) {
                                    return (
                                        <StudentQRModal
                                            key="__qr__"
                                            studentId={sessionUser.id}
                                            studentName={sessionUser.name ?? ""}
                                            variant="nav"
                                            isActive={false}
                                        />
                                    );
                                }
                                if (href === "/messages" && sessionUser?.id) {
                                    return (
                                        <MessagesBell
                                            key={href}
                                            userId={sessionUser.id}
                                            variant="mobile"
                                            isActive={isActive}
                                            label={label}
                                        />
                                    );
                                }
                                const showNewDot = href === "/resources" && resourcesIsNew && !isActive;
                                return (
                                    <Link
                                        key={href}
                                        href={href}
                                        title={label}
                                        className={cn(
                                            "flex flex-col items-center justify-center flex-1 py-1 rounded-xl transition-all md:flex-none md:w-full",
                                            isActive ? "text-primary" : "text-foreground/40 hover:text-foreground/60"
                                        )}
                                    >
                                        <div className={cn(
                                            "relative flex flex-col items-center justify-center w-12 h-10 rounded-xl transition-all",
                                            isActive && "bg-primary/5"
                                        )}>
                                            <Icon size={20} />
                                            {showNewDot && (
                                                <span className="absolute top-1.5 right-2.5 size-2 rounded-full bg-orange-500 ring-2 ring-background" />
                                            )}
                                        </div>
                                        <span className="text-[10px] hidden md:block mt-1 font-medium px-1 text-center leading-tight">{label}</span>
                                        {showNewDot && <span className="sr-only">Nuevo</span>}
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                </>
            )}
        </>
    );
}
