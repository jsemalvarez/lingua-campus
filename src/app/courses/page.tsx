import { redirect } from "next/navigation";
import { NOT_DELETED, STUDENT_STATUS } from "@/lib/studentStatus";
import prisma from "@/lib/prisma";
import { INSTITUTE_STAFF, requireRole } from "@/lib/authz";
import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { Plus, BookOpen, Layers, MapPin, Archive, CheckCircle2, FileSpreadsheet, Bus, Pencil } from "lucide-react";
import { CourseListClientRenderer } from "./components/CourseListClientRenderer";
import { DraftCourseCard } from "./components/DraftCourseCard";
import { DRAFT } from "@/lib/courseDraft";
import { notStartedText } from "@/lib/courseMoment";
import { SeasonTitle } from "@/components/seasons/SeasonSticker";

const DAYS_OF_WEEK = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

interface PageProps {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function CoursesPage(props: PageProps) {
    const searchParams = await props.searchParams;

    // Validar Rol (Solo Admin y Profesores pueden ver esto, NO usar en panel SuperAdmin)
    const auth = await requireRole(INSTITUTE_STAFF);
    if (!auth) redirect("/dashboard"); // Si sos superadmin andá a tu panel

    const activeRole = auth.activeRole;

    const user = await prisma.user.findUnique({
        where: { id: auth.userId },
        select: { id: true, instituteId: true, preferences: true }
    });

    if (!user?.instituteId) redirect("/dashboard");

    const tab = typeof searchParams.tab === 'string' ? searchParams.tab : 'active';
    const isActiveTab = tab === 'active';
    const isDraftsTab = tab === 'drafts';
    const status = isActiveTab ? "ACTIVE" : isDraftsTab ? DRAFT : "FINISHED";

    // El docente ve sólo sus cursos activos. Los borradores no existen para él, ni
    // siquiera el que ya lo tiene asignado: lo ve cuando se publica (FEAT-40).
    const isTeacher = activeRole === "TEACHER";

    if (isTeacher && !isActiveTab) {
        redirect("/courses?tab=active");
    }

    const whereClause: any = { instituteId: user.instituteId, status };
    if (isTeacher) {
        whereClause.teacherId = user.id;
    }

    // Cuántos hay sin publicar, para el número de la solapa.
    const draftCount = isTeacher ? 0 : await prisma.course.count({ where: { instituteId: user.instituteId, status: DRAFT } });

    // Listar cursos del instituto según el estado seleccionado
    const courses = await prisma.course.findMany({
        where: whereClause,
        include: {
            teacher: { select: { name: true } },
            classroom: { select: { name: true } },
            schedules: { orderBy: { dayOfWeek: 'asc' } },
            // Los que cursan o terminaron, como el parte, las notas y el listado del
            // curso: con sólo `ACTIVE` un curso terminado decía cero alumnos, y la
            // tarjeta y la pantalla del curso contaban distinto. Ver FEAT-18.
            enrollments: {
                // Del borrador, los mismos que muestra su pantalla: el que se archivó mientras
                // se armaba no entra al publicar.
                where: isDraftsTab
                    ? { status: DRAFT, student: { status: STUDENT_STATUS.ACTIVE } }
                    : { status: { in: ["ACTIVE", "FINISHED"] }, student: NOT_DELETED },
                select: { id: true, student: { select: { id: true, name: true } } },
                orderBy: { student: { name: 'asc' } }
            },
            _count: {
                select: { enrollments: { where: { status: { in: ["ACTIVE", "FINISHED"] }, student: NOT_DELETED } } }
            }
        },
        orderBy: isActiveTab ? { createdAt: "desc" } : { updatedAt: "desc" }
    });

    // Aplicar orden persistente del usuario si existe (Solo para Activos)
    const preferences = user.preferences as any;
    const courseOrder = preferences?.courseOrder as string[] | undefined;

    let sortedCourses = courses;
    if (isActiveTab && courseOrder && Array.isArray(courseOrder)) {
        // Ordenar basándonos en el array de IDs guardado
        sortedCourses = [...courses].sort((a, b) => {
            const indexA = courseOrder.indexOf(a.id);
            const indexB = courseOrder.indexOf(b.id);
            if (indexA !== -1 && indexB !== -1) return indexA - indexB;
            if (indexA !== -1) return -1;
            if (indexB !== -1) return 1;
            return 0;
        });
    }

    return (
        <div className="min-h-screen bg-background">
            <Navbar currentActiveRole={activeRole} />

            <main className="container mx-auto px-4 sm:px-6 py-8 space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">

                {/* ── Encabezado Principal ── */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2">
                            <BookOpen className="text-primary hidden sm:block" size={28} />
                            {/* En un span: el h1 es flex por el ícono, y el dibujito va con el texto. */}
                            <span><SeasonTitle text="Gestión de Cursos" /></span>
                        </h1>
                        <p className="text-muted-foreground mt-1 text-sm sm:text-base">
                            Administra las clases, niveles, y profesores de tu instituto.
                        </p>
                    </div>

                    {(activeRole === "ADMIN" || activeRole === "SECRETARY" || activeRole === "TEACHER") && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Link href="/courses/spreadsheet">
                                <Button variant="outline" className="flex items-center gap-2 h-11 px-4 border-border/60 group hover:border-emerald-500/50 transition-colors">
                                    <FileSpreadsheet size={18} className="text-emerald-500 group-hover:scale-110 transition-transform" />
                                    <span className="hidden xs:inline">Vista Planilla</span>
                                    <span className="xs:hidden">Planilla</span>
                                </Button>
                            </Link>
                            {/* Las salidas mezclan cursos y son plata: Dirección y secretaría (FEAT-36). */}
                            {(activeRole === "ADMIN" || activeRole === "SECRETARY") && (
                                <Link href="/courses/outings">
                                    <Button variant="outline" className="flex items-center gap-2 h-11 px-4 border-border/60">
                                        <Bus size={18} className="text-primary" />
                                        Salidas
                                    </Button>
                                </Link>
                            )}
                            {(activeRole === "ADMIN" || activeRole === "SECRETARY") && (
                                <Link href="/courses/new">
                                    <Button className="h-11 px-6 shadow-lg shadow-primary/20 premium-gradient border-none hover:opacity-90 font-bold transition-all hover:scale-[1.02]">
                                        <Plus className="mr-2 h-5 w-5" />Curso
                                    </Button>
                                </Link>
                            )}
                            {/* Niveles y aulas son del instituto entero, como los cursos: Dirección y secretaría (BUG-43). */}
                            {(activeRole === "ADMIN" || activeRole === "SECRETARY") && (
                                <>
                                    <Link href="/courses/levels">
                                        <Button variant="outline" className="flex items-center gap-2 h-11 px-4 border-border/60">
                                            <Layers size={18} className="text-primary" />
                                            <span className="hidden xs:inline">Niveles</span>
                                            <span className="xs:hidden">Niv.</span>
                                        </Button>
                                    </Link>
                                    <Link href="/courses/classrooms">
                                        <Button variant="outline" className="flex items-center gap-2 h-11 px-4 border-border/60">
                                            <MapPin size={18} className="text-primary" />
                                            <span className="hidden xs:inline">Aulas</span>
                                            <span className="xs:hidden">Aul.</span>
                                        </Button>
                                    </Link>
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* Tabs de Estado */}
                {!isTeacher && (
                    <div className="flex flex-wrap items-center gap-1 bg-muted/30 p-1 rounded-xl w-fit border border-border/40">
                        <Link href="/courses?tab=active">
                            <Button
                                variant="ghost"
                                size="sm"
                                className={`px-4 sm:px-6 py-2 rounded-lg transition-all ${isActiveTab ? "bg-background shadow-sm border border-border/60 text-foreground font-bold" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                <CheckCircle2 size={16} className="mr-2 text-emerald-500" /> Activos
                            </Button>
                        </Link>
                        <Link href="/courses?tab=drafts">
                            <Button
                                variant="ghost"
                                size="sm"
                                className={`px-4 sm:px-6 py-2 rounded-lg transition-all ${isDraftsTab ? "bg-background shadow-sm border border-border/60 text-foreground font-bold" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                <Pencil size={15} className="mr-2" /> Borradores
                                {draftCount > 0 && (
                                    <span className="ml-2 min-w-5 px-1.5 py-0.5 rounded-full bg-muted-foreground/20 text-foreground text-xs font-bold text-center leading-none">{draftCount}</span>
                                )}
                            </Button>
                        </Link>
                        <Link href="/courses?tab=finished">
                            <Button
                                variant="ghost"
                                size="sm"
                                className={`px-4 sm:px-6 py-2 rounded-lg transition-all ${!isActiveTab && !isDraftsTab ? "bg-background shadow-sm border border-border/60 text-foreground font-bold" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                <Archive size={16} className="mr-2 text-amber-500" /> Historial
                            </Button>
                        </Link>
                    </div>
                )}

                {/* ── Listado de Cursos ── */}
                {courses.length === 0 ? (
                    <div className="text-center py-20 bg-muted/20 rounded-3xl border border-dashed border-border/60">
                        <div className="h-16 w-16 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto mb-4">
                            {isDraftsTab ? <Pencil size={30} /> : <Archive size={32} />}
                        </div>
                        <h2 className="text-xl font-bold">{isActiveTab ? "No hay cursos activos" : isDraftsTab ? "No hay cursos en borrador" : "El historial está vacío"}</h2>
                        <p className="text-muted-foreground mt-2 max-w-xs mx-auto text-sm">
                            {isActiveTab 
                                ? "Comienza creando tu primer curso para empezar a gestionar los niveles y alumnos."
                                : isDraftsTab ? "Acá quedan los cursos que estás armando, hasta que los publiques."
                                : "Aquí aparecerán los cursos que hayas finalizado para su consulta histórica."}
                        </p>
                    </div>
                ) : isDraftsTab ? (
                    <div className="space-y-5">
                        {courses.map((course) => <DraftCourseCard key={course.id} course={course} />)}
                    </div>
                ) : (
                    <CourseListClientRenderer
                        initialCourses={sortedCourses.map((course) => ({ ...course, startsText: notStartedText(course) }))}
                        userRole={activeRole}
                        DAYS_OF_WEEK={DAYS_OF_WEEK}
                        isDraggable={isActiveTab}
                    />
                )}
            </main>
        </div>
    );
}
