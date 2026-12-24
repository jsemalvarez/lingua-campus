import Link from "next/link";
import { CheckCircle2, Clock, GraduationCap, MapPin, Users } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { missingInWords, missingToPublish, sortSchedules } from "@/lib/courseDraft";

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

interface DraftCourseCardProps {
    course: {
        id: string;
        name: string;
        level: string | null;
        color: string;
        teacherId: string | null;
        startDate: Date | null;
        monthlyPrice: number;
        teacher: { name: string } | null;
        classroom: { name: string } | null;
        schedules: { id: string; dayOfWeek: number; startTime: string; endTime: string }[];
        enrollments: { id: string; student: { id: string; name: string } }[];
    };
}

/** Un curso en borrador en la solapa «Borradores»: como la tarjeta de los activos, más lo que le falta (FEAT-40). */
export function DraftCourseCard({ course }: DraftCourseCardProps) {
    const missing = missingToPublish({ ...course, scheduleCount: course.schedules.length });
    const undefinedYet = <span className="italic text-muted-foreground pl-6">A definir</span>;

    return (
        <Card className="overflow-hidden relative p-0 sm:p-0 shadow-sm bg-card/60 border-border hover:border-primary/40 transition-colors">
            <span className="absolute left-0 top-0 bottom-0 w-1.5 opacity-80" style={{ backgroundColor: course.color }} aria-hidden="true" />
            <div className="flex flex-col md:flex-row">
                <div className="flex-1 min-w-0 p-5 sm:p-6 md:border-r border-border/40 flex flex-col justify-between gap-4">
                    <div>
                        <h2 className="font-bold text-xl leading-tight">{course.name}</h2>
                        <span className="inline-block mt-2 px-2 py-1 rounded-md text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
                            Nivel: {course.level || "A definir"}
                        </span>
                    </div>
                    <div className="text-sm flex flex-col gap-1">
                        <Label icon={<Clock size={16} className="text-emerald-500/80" />}>Días y Horarios:</Label>
                        {course.schedules.length === 0 ? undefinedYet : sortSchedules(course.schedules).map((s) => (
                            <span key={s.id} className="pl-6"><span className="font-medium">{DAYS[s.dayOfWeek]}</span>, {s.startTime} a {s.endTime}</span>
                        ))}
                    </div>
                </div>

                <div className="flex-1 min-w-0 p-5 sm:p-6 md:border-r border-border/40 bg-muted/10 text-sm">
                    <Label icon={<Users size={16} className="text-blue-500/80" />}>Alumnos ({course.enrollments.length})</Label>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                        {course.enrollments.length === 0 && <span className="italic text-muted-foreground">Sin alumnos cargados.</span>}
                        {course.enrollments.map((e) => (
                            <Link
                                key={e.id}
                                href={`/students/${e.student.id}?from=/courses?tab=drafts`}
                                className="inline-block px-2.5 py-1 text-xs bg-background border border-border/50 rounded-full shadow-sm hover:border-primary/50 hover:text-primary transition-colors"
                            >
                                {e.student.name}
                            </Link>
                        ))}
                    </div>
                </div>

                <div className="flex-1 min-w-0 p-5 sm:p-6 flex flex-col gap-4 text-sm">
                    <div className="flex flex-col gap-1">
                        <Label icon={<GraduationCap size={16} className="text-amber-500/80" />}>Profesor a Cargo:</Label>
                        {course.teacher ? <span className="font-medium pl-6">{course.teacher.name}</span> : undefinedYet}
                    </div>
                    <div className="flex flex-col gap-1">
                        <Label icon={<MapPin size={16} className="text-red-500/80" />}>Aula Asignada:</Label>
                        {course.classroom ? <span className="font-medium pl-6">{course.classroom.name}</span> : undefinedYet}
                    </div>
                    <div className="mt-auto pt-4 border-t border-border/40 flex flex-col gap-3">
                        {missing.length > 0 ? (
                            <p className="font-semibold leading-snug text-amber-600 dark:text-amber-400">Falta: {missingInWords(missing)}.</p>
                        ) : (
                            <p className="font-bold flex items-center gap-1.5 text-primary"><CheckCircle2 size={16} aria-hidden="true" />Listo para publicar</p>
                        )}
                        <Link
                            href={`/courses/${course.id}`}
                            className="flex items-center justify-center min-h-11 px-4 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-semibold transition-colors"
                        >
                            {missing.length > 0 ? "Seguir armando" : "Revisar y publicar"}
                        </Link>
                    </div>
                </div>
            </div>
        </Card>
    );
}

function Label({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
    return <span className="flex items-center gap-2 font-semibold text-muted-foreground"><span className="shrink-0" aria-hidden="true">{icon}</span>{children}</span>;
}
