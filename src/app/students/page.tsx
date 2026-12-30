import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { INSTITUTE_STAFF, requireRole } from "@/lib/authz";
import { Navbar } from "@/components/layout/Navbar";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { Search, UserPlus, Mail, Phone, Calendar as CalendarIcon, ChevronLeft, ChevronRight, UserMinus, Users, AlertTriangle } from "lucide-react";
import { ageOn, formatDate } from "@/lib/dates";
import { StudentListActions } from "./components/StudentListActions";
import { StudentSearchBar } from "./components/StudentSearchBar";
import { SeasonTitle } from "@/components/seasons/SeasonSticker";

interface PageProps {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function StudentsPage(props: PageProps) {
    const searchParams = await props.searchParams;

    // INSTITUTE_STAFF ya deja afuera al modo Tutor.
    const user = await requireRole(INSTITUTE_STAFF);
    if (!user) redirect("/dashboard");

    const activeRole = user.activeRole;

    // Pagination setup
    const PAGE_SIZE = 50;
    const pageParam = typeof searchParams.page === 'string' ? searchParams.page : '1';
    const currentPage = Math.max(1, parseInt(pageParam, 10) || 1);
    const skip = (currentPage - 1) * PAGE_SIZE;

    const isTeacher = activeRole === "TEACHER";

    const tabParam = typeof searchParams.tab === 'string' ? searchParams.tab : 'active';
    const isActiveTab = tabParam === 'active';
    const isInactiveTab = tabParam === 'inactive';
    const isPreEnrolledTab = tabParam === 'pre-enrolled';

    // Force active tab for teachers (they shouldn't see pre-enrolled or deleted students)
    if (isTeacher && (isInactiveTab || isPreEnrolledTab)) {
        redirect("/students?tab=active");
    }

    // Build the query where clause
    const whereClause: import("@prisma/client").Prisma.StudentWhereInput = { 
        instituteId: user.instituteId, 
        // El eliminado no aparece en ninguna pestaña (ARQ-20).
        status: isPreEnrolledTab ? "PRE_INSCRIBED" : (isInactiveTab ? "ARCHIVED" : "ACTIVE")
    };

    // If teacher, restrict to students enrolled in their active courses
    if (isTeacher) {
        whereClause.status = "ACTIVE";
        whereClause.enrollments = {
            some: {
                course: {
                    teacherId: user.userId,
                    status: "ACTIVE"
                }
            }
        };
    }

    // Add simple text search if query is present
    const query = typeof searchParams.q === 'string' ? searchParams.q : undefined;
    if (query) {
        whereClause.OR = [
            { name: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
            { phone: { contains: query, mode: "insensitive" } }
        ];
    }

    // Buscamos a los estudiantes y el total para la paginación
    const [students, totalStudents] = await Promise.all([
        prisma.student.findMany({
            where: whereClause,
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                dni: true,
                birthDate: true,
                joinDate: true,
                status: true,
                statusBeforeArchive: true,
                guardian1Name: true,
                guardian1Relation: true,
                guardian1Phone: true,
                enrollments: {
                    where: { 
                        status: "ACTIVE",
                        ...(isTeacher ? { course: { teacherId: user.userId } } : {})
                    },
                    select: {
                        course: {
                            select: { id: true, name: true, color: true }
                        }
                    }
                },
                _count: {
                    select: { guardianLinks: true }
                }
            },
            orderBy: { name: "asc" },
            skip,
            take: PAGE_SIZE,
        }),
        prisma.student.count({
            where: whereClause
        })
    ]);

    const totalPages = Math.ceil(totalStudents / PAGE_SIZE) || 1;

    // -------------------------------------------------------------------------
    // Helper: detecta qué datos obligatorios faltan en el perfil del estudiante
    // -------------------------------------------------------------------------
    type MissingDataFlag = 'sin_tutor' | 'sin_fecha' | 'sin_contacto' | 'sin_dni' | 'sin_acceso';

    function getMissingDataFlags(student: {
        birthDate: Date | null;
        dni: string | null;
        phone: string | null;
        email: string | null;
        guardian1Name: string | null;
        _count: { guardianLinks: number };
    }): MissingDataFlag[] {
        const flags: MissingDataFlag[] = [];

        // Se entra al sistema con email o con DNI. Sin ninguno de los dos, el
        // alumno no puede iniciar sesión y el login sólo le dice "credenciales
        // inválidas": no hay forma de que él ni el administrador se enteren de
        // qué falta. Es el único dato incompleto que no se anuncia solo cuando
        // el alumno intenta usar la plataforma, así que se avisa acá.
        if (!student.email && !student.dni) {
            flags.push('sin_acceso');
        } else if (!student.dni) {
            // El que entra por email también debería tener DNI, pero es un
            // pendiente administrativo, no algo que lo deje afuera.
            flags.push('sin_dni');
        }

        // Sin ninguna vía de contacto directo
        if (!student.phone && !student.email) flags.push('sin_contacto');

        // Sin fecha de nacimiento → no podemos determinar si es menor
        if (!student.birthDate) {
            flags.push('sin_fecha');
            return flags;
        }

        const age = ageOn(student.birthDate);

        // Menor de 18 sin tutor registrado
        if (age < 18) {
            const hasTutor = !!(student.guardian1Name || student._count.guardianLinks > 0);
            if (!hasTutor) flags.push('sin_tutor');
        }

        return flags;
    }

    return (
        <div className="min-h-screen bg-background pb-20">
            <Navbar currentActiveRole={activeRole} />

            <main className="container mx-auto px-2 sm:px-6 py-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight"><SeasonTitle text="Estudiantes" /></h1>
                        <p className="text-muted-foreground mt-1">
                            {isTeacher 
                                ? `Gestioná tus alumnos. Tenés ${totalStudents} alumnos asignados.`
                                : `Administra la base de datos de tus alumnos. Hay ${totalStudents} registrados en total.`
                            }
                        </p>
                    </div>
                    {!isTeacher && (
                        <Link href="/students/new">
                            <Button className="premium-gradient shadow-md shadow-primary/20">
                                <UserPlus className="mr-2 h-4 w-4" /> Nuevo Estudiante
                            </Button>
                        </Link>
                    )}
                </header>

                {/* Tabs */}
                <div className="flex flex-wrap items-center gap-1 bg-muted/30 p-1 rounded-lg w-fit mb-6 border border-border/40">
                    {!isTeacher ? (
                        <>
                            <Link href="/students?tab=pre-enrolled">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className={`px-4 sm:px-6 py-2 rounded-md transition-all ${isPreEnrolledTab ? "bg-background shadow-sm border border-border/60 text-primary font-bold" : "text-muted-foreground hover:bg-primary/10 hover:text-primary"}`}
                                >
                                    <UserPlus size={16} className="mr-2" /> Pre-inscriptos
                                </Button>
                            </Link>
                            <Link href="/students?tab=active">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className={`px-4 sm:px-6 py-2 rounded-md transition-all ${isActiveTab ? "bg-background shadow-sm border border-border/60 text-foreground font-semibold hover:text-primary" : "text-muted-foreground hover:bg-primary/10 hover:text-primary"}`}
                                >
                                    <Users size={16} className="mr-2" /> Activos
                                </Button>
                            </Link>
                            <Link href="/students?tab=inactive">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className={`px-4 sm:px-6 py-2 rounded-md transition-all ${isInactiveTab ? "bg-background shadow-sm border border-border/60 text-foreground font-semibold hover:text-primary" : "text-muted-foreground hover:bg-primary/10 hover:text-primary"}`}
                                >
                                    <UserMinus size={16} className="mr-2" /> Archivados
                                </Button>
                            </Link>
                        </>
                    ) : (
                        <Link href="/students?tab=active">
                            <Button
                                variant="ghost"
                                size="sm"
                                className={`px-4 sm:px-6 py-2 rounded-md transition-all ${isActiveTab ? "bg-background shadow-sm border border-border/60 text-foreground font-semibold hover:text-primary" : "text-muted-foreground hover:bg-primary/10 hover:text-primary"}`}
                            >
                                <Users size={16} className="mr-2" /> Activos
                            </Button>
                        </Link>
                    )}
                </div>

                {/* Filters & Search */}
                <Card className="p-4 mb-6 shadow-sm border-border/40">
                    <div className="flex flex-col md:flex-row gap-4">
                        <StudentSearchBar initialQuery={query || ""} tabParam={tabParam} />
                    </div>
                </Card>

                {/* Students Table/List */}
                {students.length === 0 ? (
                    <div className="text-center p-12 border border-dashed rounded-xl border-border/50 bg-muted/20">
                        <div className="h-16 w-16 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto mb-4">
                            <UserPlus size={32} />
                        </div>
                        <h3 className="text-xl font-bold mb-2">
                            {query ? "Sin resultados" : isInactiveTab ? "Sin archivados" : "Sin estudiantes"}
                        </h3>
                        <p className="text-muted-foreground text-sm max-w-sm mx-auto mb-6">
                            {query
                                ? "No se encontraron estudiantes que coincidan con la búsqueda."
                                : isInactiveTab
                                    ? "Cuando archives a un alumno desde su ficha, aparece acá."
                                    : "Aún no has registrado ningún estudiante en tu instituto."}
                        </p>
                        {!query && !isInactiveTab && (
                            <Link href="/students/new">
                                <Button className="premium-gradient">Registrar el primero</Button>
                            </Link>
                        )}
                    </div>
                ) : (
                    <>
                        <Card className="overflow-hidden border-border/40 shadow-sm mb-6">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse whitespace-nowrap">
                                    <thead>
                                        <tr className="bg-muted/30 border-b border-border/50">
                                            <th className="px-3 sm:px-6 py-4 text-xs font-bold text-muted-foreground uppercase tracking-wider">Nombre del Alumno</th>
                                            <th className="px-3 sm:px-6 py-4 text-xs font-bold text-muted-foreground uppercase tracking-wider">Contacto</th>
                                            <th className="hidden lg:table-cell px-3 sm:px-6 py-4 text-xs font-bold text-muted-foreground uppercase tracking-wider">Ingreso</th>
                                            <th className="hidden lg:table-cell px-3 sm:px-6 py-4 text-xs font-bold text-muted-foreground uppercase tracking-wider text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border/50">
                                        {students.map((student) => (
                                            <tr key={student.id} className="hover:bg-muted/40 transition-colors group relative border-b border-border/40">
                                                    <td className="px-3 sm:px-6 py-4 sm:py-3">
                                                    <div className="flex items-center gap-3">
                                                        <div className="hidden md:flex h-9 w-9 flex-shrink-0 rounded-full bg-primary/10 items-center justify-center text-primary text-xs font-black shadow-sm shadow-primary/5">
                                                            {student.name.charAt(0).toUpperCase()}
                                                        </div>
                                                        <div className="flex flex-col gap-0.5">
                                                            <Link href={`/students/${student.id}`} className="font-bold text-sm hover:text-primary transition-colors text-foreground">
                                                                {student.name}
                                                            </Link>
                                                            
                                                            {/* Course Badges */}
                                                            {student.enrollments && student.enrollments.length > 0 ? (
                                                                <div className="flex flex-wrap gap-1 mt-0.5">
                                                                    {student.enrollments.map((e: any) => (
                                                                        <span 
                                                                            key={e.course.id}
                                                                            className="inline-flex items-center px-2 py-0.5 rounded-md text-[9px] font-bold tracking-wider border transition-all shadow-sm"
                                                                            style={{ 
                                                                                backgroundColor: `${e.course.color}08`, 
                                                                                color: e.course.color, 
                                                                                borderColor: `${e.course.color}30` 
                                                                            }}
                                                                        >
                                                                            <span 
                                                                                className="w-1 h-1 rounded-full mr-1.5 animate-pulse" 
                                                                                style={{ backgroundColor: e.course.color }}
                                                                            />
                                                                            {e.course.name.toUpperCase()}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            ) : (
                                                                <div className="mt-0.5">
                                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[9px] font-bold tracking-wider border border-border/40 bg-muted/30 text-muted-foreground/60 shadow-sm uppercase">
                                                                        Sin curso
                                                                    </span>
                                                                </div>
                                                            )}

                                                            {/* Missing Data Badges */}
                                                            {(() => {
                                                                const flags = getMissingDataFlags(student);
                                                                if (flags.length === 0) return null;
                                                                return (
                                                                    <div className="flex flex-wrap gap-1 mt-1">
                                                                        {flags.includes('sin_acceso') && (
                                                                            <span title="No puede iniciar sesión: no tiene email ni DNI, que son las dos formas de entrar" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-bold border bg-red-500/10 text-red-500 border-red-500/30 cursor-default">
                                                                                <AlertTriangle size={8} /> No puede entrar
                                                                            </span>
                                                                        )}
                                                                        {flags.includes('sin_tutor') && (
                                                                            <span title="Menor de 18 años sin tutor registrado" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-bold border bg-red-500/10 text-red-500 border-red-500/30 cursor-default">
                                                                                <AlertTriangle size={8} /> Sin tutor
                                                                            </span>
                                                                        )}
                                                                        {flags.includes('sin_fecha') && (
                                                                            <span title="Falta la fecha de nacimiento" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-bold border bg-amber-500/10 text-amber-500 border-amber-500/30 cursor-default">
                                                                                <AlertTriangle size={8} /> Sin fecha nac.
                                                                            </span>
                                                                        )}
                                                                        {flags.includes('sin_contacto') && (
                                                                            <span title="No tiene email ni teléfono de contacto" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-bold border bg-orange-500/10 text-orange-500 border-orange-500/30 cursor-default">
                                                                                <AlertTriangle size={8} /> Sin contacto
                                                                            </span>
                                                                        )}
                                                                        {flags.includes('sin_dni') && (
                                                                            <span title="No tiene DNI registrado" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-bold border bg-blue-500/10 text-blue-500 border-blue-500/30 cursor-default">
                                                                                <AlertTriangle size={8} /> Sin DNI
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })()}

                                                            {/* Debajo de 1024 px la columna de acciones no se ve, y en
                                                                Archivados es el único lugar para restaurar y eliminar:
                                                                en pantallas angostas van acá, siempre a la vista. */}
                                                            {!isActiveTab && (
                                                                <div className="lg:hidden mt-2">
                                                                    <StudentListActions
                                                                        studentId={student.id}
                                                                        studentName={student.name}
                                                                        isActive={false}
                                                                        status={student.status}
                                                                        statusBeforeArchive={student.statusBeforeArchive}
                                                                        layout="inline"
                                                                    />
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 sm:px-2 py-4 sm:py-2">
                                                    <div className="flex flex-col gap-1.5">
                                                        {student.email && (
                                                            <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                                                                <Mail size={13} className="text-blue-500/80" /> {student.email}
                                                            </div>
                                                        )}
                                                        {student.phone && (
                                                            <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                                                                <Phone size={13} className="text-emerald-500/80" />
                                                                <a href={`https://wa.me/${student.phone.replace(/[^0-9]/g, '')}`} target="_blank" rel="noopener noreferrer" className="hover:underline text-emerald-600 dark:text-emerald-400">
                                                                    {student.phone}
                                                                </a>
                                                            </div>
                                                        )}
                                                        {!student.email && !student.phone && student.guardian1Name && (
                                                            <>
                                                                <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                                                                    <UserPlus size={13} className="text-purple-500/80" /> {student.guardian1Name} {student.guardian1Relation ? `(${student.guardian1Relation})` : ""}
                                                                </div>
                                                                {student.guardian1Phone && (
                                                                    <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                                                                        <Phone size={13} className="text-emerald-500/80" />
                                                                        <a href={`https://wa.me/${student.guardian1Phone.replace(/[^0-9]/g, '')}`} target="_blank" rel="noopener noreferrer" className="hover:underline text-emerald-600 dark:text-emerald-400">
                                                                            {student.guardian1Phone}
                                                                        </a>
                                                                    </div>
                                                                )}
                                                            </>
                                                        )}
                                                        {!student.email && !student.phone && !student.guardian1Name && (
                                                            <span className="text-xs text-muted-foreground italic">Sin vías de contacto personal</span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="hidden lg:table-cell px-3 sm:px-6 py-4 text-xs font-medium text-muted-foreground">
                                                    <div className="flex items-center gap-2">
                                                        <CalendarIcon size={14} />
                                                        {formatDate(student.joinDate, "moment", "numericFull")}
                                                    </div>
                                                </td>
                                                <td className="hidden lg:table-cell px-3 sm:px-6 py-4 text-right">
                                                    <StudentListActions 
                                                        studentId={student.id} 
                                                        studentName={student.name} 
                                                        isActive={isActiveTab} 
                                                        status={student.status}
                                                        statusBeforeArchive={student.statusBeforeArchive}
                                                    />
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </Card>

                        {/* Pagination Controls */}
                        {totalPages > 1 && (
                            <div className="flex items-center justify-between gap-4 mt-6">
                                <span className="text-sm text-muted-foreground hidden sm:block">
                                    Mostrando {(currentPage - 1) * PAGE_SIZE + 1} a {Math.min(currentPage * PAGE_SIZE, totalStudents)} de {totalStudents}
                                </span>

                                <div className="flex items-center gap-2 ml-auto sm:ml-0">
                                    <Link
                                        href={`/students?page=${currentPage - 1}${query ? `&q=${encodeURIComponent(query)}` : ''}${tabParam !== 'active' ? `&tab=${tabParam}` : ''}`}
                                        className={currentPage <= 1 ? "pointer-events-none opacity-50" : ""}
                                    >
                                        <Button variant="outline" size="sm" disabled={currentPage <= 1} className="border-border/60">
                                            <ChevronLeft className="h-4 w-4 mr-1" /> Anterior
                                        </Button>
                                    </Link>

                                    <div className="mx-2 text-sm font-medium">
                                        Página {currentPage} / {totalPages}
                                    </div>

                                    <Link
                                        href={`/students?page=${currentPage + 1}${query ? `&q=${encodeURIComponent(query)}` : ''}${tabParam !== 'active' ? `&tab=${tabParam}` : ''}`}
                                        className={currentPage >= totalPages ? "pointer-events-none opacity-50" : ""}
                                    >
                                        <Button variant="outline" size="sm" disabled={currentPage >= totalPages} className="border-border/60">
                                            Siguiente <ChevronRight className="h-4 w-4 ml-1" />
                                        </Button>
                                    </Link>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </main>
        </div>
    );
}
