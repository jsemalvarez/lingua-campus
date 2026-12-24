import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import prisma from "@/lib/prisma";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { ArrowLeft, BookOpen, Clock, Wallet } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { formatDate, instituteToday } from "@/lib/dates";
import { StudentProfileView } from "./StudentProfileView";
import { ActivateStudentBanner } from "./components/ActivateStudentBanner";
import { StudentDangerZone } from "./StudentDangerZone";
import { ChangeCourseModal } from "./components/ChangeCourseModal";
import { ExamRegistrationToggle } from "./components/ExamRegistrationToggle";
import { AppliedCreditList } from "./components/AppliedCreditList";
import { ReceiptDownloadButton } from "@/components/financials/ReceiptDownloadButton";
import { CreditPaymentTag } from "@/components/financials/CreditPaymentTag";
import { CREDIT_METHOD } from "@/lib/paymentRows";
import { familyCourseName } from "@/lib/courseLabel";
import { getActiveRole } from "@/lib/roles";
import { muestraSeccionDeTutores } from "@/lib/tutores";
import { formatCurrency, formatFeeLabel } from "@/lib/utils";
import { enrollmentStatusLabel } from "@/lib/enrollmentStatus";
import { courseSchoolYear, DISCARDED, DRAFT } from "@/lib/courseDraft";
import { DraftChip } from "@/app/courses/components/DraftChip";
import { STUDENT_STATUS } from "@/lib/studentStatus";
import { STUDENT_PROFILE_FIELDS } from "@/lib/studentFields";

export const dynamic = "force-dynamic";

// ─── NAVEGACIÓN CONTEXTUAL (?from= pattern) ───────────────────────────────
// Helpers reutilizables para el patrón ?from=. Para adoptar este patrón en
// otra página destino:
//   1. Agregar `searchParams: Promise<{ from?: string }>` a los props del page.
//   2. Leer el param con `const { from } = await searchParams;`
//   3. Validar con isValidBackUrl() para evitar open-redirect.
//   4. Calcular href y label con resolveBack().
//   5. En la página origen, agregar `?from=<ruta>` al Link correspondiente.
//
// IMPORTANTE: `searchParams` debe declararse en la firma del page para que
// Next.js App Router lo exponga correctamente como prop asíncrono.
// ────────────────────────────────────────────────────────────────────────────

/** Acepta solo rutas relativas internas. Rechaza URLs absolutas y esquemas peligrosos. */
function isValidBackUrl(url: string): boolean {
    return (
        typeof url === "string" &&
        url.startsWith("/") &&
        !url.startsWith("//") &&       // Evita //evil.com
        !url.includes(":")             // Evita javascript:, data:, etc.
    );
}

/** Devuelve un label legible según la ruta de origen. Extender a medida que se sumen flujos. */
function resolveBackLabel(url: string): string {
    if (url.startsWith("/courses/")) return "Volver al Curso";
    if (url.startsWith("/students")) return "Volver a Estudiantes";
    return "Volver";
}

export default async function StudentDetailPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ from?: string }>;
}) {
    const { id } = await params;
    const { from } = await searchParams;

    // URL y label del botón "Volver" — dinámico si viene ?from=, fallback hardcodeado.
    const backUrl   = from && isValidBackUrl(from) ? from : "/students";
    const backLabel = resolveBackLabel(backUrl);
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.email) redirect("/login");

    const user = await prisma.user.findUnique({
        where: { email: session.user.email },
        select: { id: true, roles: true, instituteId: true }
    }) as any;

    if (!user || (user.roles && user.roles.includes("SUPERADMIN")) || !user.instituteId) {
        redirect("/dashboard");
    }

    const userRoles = user.roles ?? [];
    const activeRole = await getActiveRole(userRoles);

    const isAdmin = ["ADMIN", "SECRETARY"].includes(activeRole);
    const isGuardian = activeRole === "GUARDIAN";

    // Si NO es admin, verificar si el acceso está permitido por otro rol
    if (!isAdmin) {
        if (isGuardian) {
            // Tutor: solo puede ver el perfil del alumno al que está vinculado
            const link = await prisma.guardianStudentLink.findUnique({
                where: {
                    guardianId_studentId: {
                        guardianId: user.id,
                        studentId: id
                    }
                }
            });
            if (!link) redirect("/dashboard");
        } else if (activeRole === "TEACHER") {
            // Profesor: puede ver el perfil si el alumno está inscrito en alguno de sus cursos activos
            const enrollment = await prisma.enrollment.findFirst({
                where: {
                    studentId: id,
                    course: {
                        teacherId: user.id,
                        status: "ACTIVE"
                    }
                }
            });
            if (!enrollment) redirect("/students");
        } else {
            // Cualquier otro caso: verificar si tiene rol ADMIN/SECRETARY real
            const realIsAdmin = userRoles.some((r: any) => ["ADMIN", "SECRETARY"].includes(r));
            if (!realIsAdmin) {
                redirect("/dashboard");
            }
        }
    }

    const canManage = isAdmin; // Solo admins (en su rol activo) pueden editar o ver zona peligrosa

    const student = await prisma.student.findUnique({
        where: { id: id },
        select: {
            ...STUDENT_PROFILE_FIELDS,
            id: true,
            instituteId: true,
            status: true,
            joinDate: true,
            creditBalance: true,
            enrollments: {
                // El curso en borrador lo ven sólo Dirección y secretaría: ni la familia
                // ni el docente se enteran hasta que se publica (FEAT-40).
                where: { status: { notIn: isAdmin ? [DISCARDED] : [DISCARDED, DRAFT] } },
                include: { course: true },
                orderBy: { enrolledAt: 'desc' }
            },
            guardianLinks: {
                include: { guardian: { select: { id: true, name: true, email: true, phone: true } } }
            }
        }
    });

    // El eliminado no tiene ficha (ARQ-20): para el sistema no existe, aunque la
    // fila siga en la base y alguien tenga el enlace.
    if (!student || (user.instituteId && student.instituteId !== user.instituteId) || student.status === STUDENT_STATUS.DELETED) {
        notFound();
    }

    const canSeeFinancials = isAdmin || isGuardian;

    // Parallelize metadata fetching to reduce database connection hold time
    const [availableCourses, instituteLevels, recentPayments, appliedCredits] = await Promise.all([
        // Los que siguen dictándose, como en la lista del curso: pasar a alguien a
        // un curso cerrado lo dejaría inscripto donde ya no hay clases (FIN-37).
        prisma.course.findMany({
            where: { instituteId: student.instituteId, status: "ACTIVE" },
            select: { id: true, name: true, level: true },
            orderBy: { name: 'asc' }
        }),
        prisma.level.findMany({
            where: { instituteId: student.instituteId },
            orderBy: { name: 'asc' }
        }),
        // Los últimos cinco pagos, también los parciales (FIN-39). Antes salían de las
        // últimas cinco cuotas emitidas: el examen pagado de a partes desaparecía al
        // emitirse cuotas más nuevas, y su fecha era la de emisión.
        canSeeFinancials
            ? prisma.payment.findMany({
                where: { status: "VALID", fee: { studentId: id, instituteId: student.instituteId } },
                orderBy: { date: 'desc' },
                take: 5,
                select: {
                    id: true,
                    amount: true,
                    method: true,
                    date: true,
                    // El curso va en la etiqueta: la matrícula es por curso (FIN-19). La
                    // cuota de una salida se nombra con la salida (FEAT-36).
                    fee: { select: { type: true, month: true, year: true, enrollment: { select: { course: { select: { name: true, level: true } } } }, outing: { select: { name: true } } } }
                }
            })
            : Promise.resolve([]),
        // Los pagos hechos con saldo a favor. Consulta aparte y no la de arriba, que
        // trae los últimos cinco: el que hay que anular puede no estar. Es el
        // único acceso a esos pagos — su asiento es de $0 y el libro mayor los
        // filtra (FIN-11). Sólo para quien puede anular: el tutor ve la ficha.
        isAdmin
            ? prisma.payment.findMany({
                where: {
                    method: CREDIT_METHOD,
                    status: "VALID",
                    fee: { studentId: id, instituteId: student.instituteId }
                },
                select: {
                    id: true,
                    amount: true,
                    date: true,
                    fee: { select: { type: true, month: true, year: true, enrollment: { select: { course: { select: { name: true } } } }, outing: { select: { name: true } } } }
                },
                orderBy: { date: 'desc' }
            })
            : Promise.resolve([])
    ]);

    // Resolve registeredLevel display name
    if (student.registeredLevel) {
        const levelData = instituteLevels.find(l => l.id === student.registeredLevel);
        (student as any).registeredLevelName = levelData ? levelData.name : student.registeredLevel;
    } else {
        (student as any).registeredLevelName = "-";
    }

    // El tutor conoce el curso por su nivel; el personal, por su nombre (FEAT-37).
    const courseName = (course: { name: string; level: string | null }) =>
        isGuardian ? familyCourseName(course) : course.name;

    // El alumno grande sin tutor cargado no lleva sección de tutores (FEAT-28).
    // Se resuelve acá y no en el componente: la cadena termina en `crypto`.
    const mostrarTutores = muestraSeccionDeTutores(
        { ...student, cuentasVinculadas: student.guardianLinks.length },
        new Date()
    );

    return (
        <div className="min-h-screen bg-background pb-20">
            <Navbar currentActiveRole={activeRole} />

            <main className="container mx-auto px-4 sm:px-6 py-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <header className="mb-8">
                    {!isGuardian && (
                        <Link
                            href={backUrl}
                            className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors mb-4"
                        >
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            {backLabel}
                        </Link>
                    )}
                    <h1 className="text-3xl font-bold tracking-tight">Ficha del Estudiante</h1>
                </header>

                {student.status === "PRE_INSCRIBED" && isAdmin && (
                    <ActivateStudentBanner studentId={student.id} studentName={student.name} />
                )}

                <div className="grid gap-8 lg:grid-cols-4 items-start">
                    <div className="lg:col-span-3">
                        <StudentProfileView
                            student={student}
                            userRoles={[activeRole]}
                            instituteLevels={instituteLevels}
                            mostrarTutores={mostrarTutores}
                        />

                        <div className="mt-8 max-w-5xl mx-auto space-y-4">
                            <h3 className="text-xl font-bold flex items-center gap-2 mb-4">
                                <BookOpen className="text-primary" size={24} /> Desempeño y Cursos
                            </h3>

                            {student.enrollments.length === 0 ? (
                                <Card className="p-8 text-center border-dashed border-border/50 bg-muted/10">
                                    <div className="h-12 w-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto text-primary mb-3">
                                        <BookOpen size={24} />
                                    </div>
                                    <h4 className="font-semibold text-lg">No inscripto</h4>
                                    <p className="text-sm text-muted-foreground max-w-sm mx-auto mt-1 mb-4">
                                        Este estudiante no está asignado a ningún curso todavía.
                                    </p>
                                    {isAdmin && (
                                        <Link href={`/enrollments/new?student=${student.id}`} className="text-primary hover:underline text-sm font-semibold">
                                            Inscribir en un Curso &rarr;
                                        </Link>
                                    )}
                                </Card>
                            ) : (
                                <div className="grid sm:grid-cols-2 gap-4">
                                    {student.enrollments.map(e => {
                                        const { startDate, endDate } = e.course;
                                        const isDraft = e.status === DRAFT;
                                        const startsLater = e.status === "ACTIVE" && startDate !== null && startDate > instituteToday();
                                        const dates = startDate && endDate ? `Del ${formatDate(startDate, "day", "numericFull")} al ${formatDate(endDate, "day", "numericFull")}`
                                            : startDate ? `Desde el ${formatDate(startDate, "day", "numericFull")}`
                                            : isDraft ? "Fechas a definir"
                                            : null;
                                        return (
                                        <Card key={e.id} className="p-5 border-border/40 hover:border-primary/50 transition-colors group relative overflow-hidden bg-card/50" style={{ borderLeft: `4px solid ${e.course.color || "#3b82f6"}` }}>
                                            <div className="flex items-start justify-between">
                                                <Link href={isAdmin ? `/courses/${e.course.id}` : "#"} className={isAdmin ? "" : "pointer-events-none"}>
                                                    <div>
                                                        {/* Con el curso que sigue al lado del que terminó, el año
                                                            es lo primero que los distingue. */}
                                                        <span className="block text-xs font-bold tracking-wider text-muted-foreground">{courseSchoolYear(e.course)}</span>
                                                        <h4 className="font-bold text-lg group-hover:text-primary transition-colors">
                                                            {courseName(e.course)}
                                                        </h4>
                                                        {!isGuardian && <p className="text-sm text-muted-foreground mt-0.5">Nivel: {e.course.level}</p>}
                                                    </div>
                                                </Link>
                                                <div className="flex flex-col items-end gap-1.5">
                                                    {isDraft ? <DraftChip /> : (
                                                        <span className={`px-2 py-1 text-xs font-bold rounded-lg ${e.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-orange-500/10 text-orange-600'}`}>
                                                            {startsLater ? `Empieza el ${formatDate(startDate, "day", "numericDayMonth")}` : enrollmentStatusLabel(e.status)}
                                                        </span>
                                                    )}
                                                    {(e as any).billingMode === "FULL_COURSE" && (
                                                        <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 shadow-xs">
                                                            💎 Pago Único 100%
                                                        </span>
                                                    )}
                                                    {/* Sólo sobre la inscripción que se está cursando: sobre una
                                                        finalizada mudaría la historia del año al curso nuevo, con
                                                        sus cuotas (FIN-37). Volver a cursar es inscribirse. */}
                                                    {isAdmin && e.status === "ACTIVE" && (
                                                        <ChangeCourseModal
                                                            enrollmentId={e.id}
                                                            currentCourseId={e.course.id}
                                                            currentCourseName={e.course.name}
                                                            availableCourses={availableCourses}
                                                        />
                                                    )}
                                                </div>
                                            </div>
                                            <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground font-medium border-t border-border/20 pt-3">
                                                <Clock size={14} className="shrink-0" />
                                                <span>
                                                    {dates && <span className="block">{dates}</span>}
                                                    {!isDraft && <span className="block">Fecha de alta: {formatDate(e.enrolledAt, "moment", "numericFull")}</span>}
                                                </span>
                                            </div>
                                            {!isDraft && (isAdmin || e.takesExam) && (
                                                <ExamRegistrationToggle
                                                    enrollmentId={e.id}
                                                    takesExam={e.takesExam}
                                                    isAdmin={isAdmin}
                                                />
                                            )}
                                        </Card>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {canSeeFinancials && student.status !== "PRE_INSCRIBED" && (
                        <div className="lg:col-span-1 space-y-6">
                            {student.creditBalance > 0 && (
                                <Card className="p-5 border-emerald-500/30 bg-emerald-500/5 border-l-4 border-l-emerald-500">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-emerald-500 text-white rounded-xl shadow-sm">
                                            <Wallet size={20} />
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600/70 leading-none mb-1">Saldo a Favor</p>
                                            <h3 className="text-xl font-bold text-emerald-600 leading-tight">
                                                ${formatCurrency(student.creditBalance)}
                                            </h3>
                                        </div>
                                    </div>
                                    <p className="text-[10px] text-emerald-600/60 mt-3 font-medium italic">
                                        * Este monto puede ser utilizado para pagar futuras cuotas o conceptos.
                                    </p>
                                </Card>
                            )}

                            <Card className="p-5 border-border/40 bg-card/60">
                                <h3 className="font-bold flex items-center gap-2 mb-4 text-sm uppercase tracking-wider text-muted-foreground">
                                    Últimos Pagos Registrados
                                </h3>

                                {recentPayments.length === 0 ? (
                                    <p className="text-sm italic text-muted-foreground border-l-2 pl-3 border-border">Sin movimiento financiero.</p>
                                ) : (
                                    <div className="space-y-4">
                                        {recentPayments.map(p => (
                                            <div key={p.id} className="flex flex-col gap-1.5 text-sm border-b border-border/30 pb-3 pt-2 first:pt-0 last:border-0 last:pb-0">
                                                <div className="flex justify-between items-start">
                                                    <span className="font-medium text-foreground/90 leading-tight">
                                                        {formatFeeLabel(p.fee.type, p.fee.month, p.fee.year, p.fee.outing?.name ?? (p.fee.enrollment ? courseName(p.fee.enrollment.course) : null))}
                                                    </span>
                                                    <span className="text-xs text-muted-foreground shrink-0">{formatDate(p.date, "moment", "numericDayMonth")}</span>
                                                </div>
                                                <div className="flex justify-between items-center mt-0.5">
                                                    <span className="font-bold text-emerald-600">${formatCurrency(p.amount)}</span>
                                                    {p.method === CREDIT_METHOD
                                                        ? <CreditPaymentTag />
                                                        : <ReceiptDownloadButton paymentId={p.id} variant="icon" />}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {isAdmin && (
                                    <Link href="/payments" className="block w-full mt-4 text-center rounded-lg bg-primary/10 text-primary py-2 text-sm font-bold hover:bg-primary/20 transition-colors">
                                        Ir a Cobranzas
                                    </Link>
                                )}

                            </Card>

                            {/* Sin aplicaciones de saldo no se dibuja: es el acceso a una
                                corrección, no información permanente de la ficha. */}
                            {appliedCredits.length > 0 && (
                                <AppliedCreditList
                                    payments={appliedCredits.map(p => ({
                                        id: p.id,
                                        label: formatFeeLabel(p.fee.type, p.fee.month, p.fee.year, p.fee.outing?.name ?? p.fee.enrollment?.course.name),
                                        amount: p.amount,
                                        date: p.date
                                    }))}
                                />
                            )}
                        </div>
                    )}
                </div>

                {canManage && (
                    <div className="lg:col-span-4 mt-8">
                        <StudentDangerZone studentId={student.id} studentName={student.name} studentStatus={student.status} />
                    </div>
                )}
            </main>
        </div>
    );
}
