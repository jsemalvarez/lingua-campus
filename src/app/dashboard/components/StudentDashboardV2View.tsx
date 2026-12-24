"use client";

import React from "react";
import { familyCourseName } from "@/lib/courseLabel";
import { Card } from "@/components/ui/Card";
import {
   Calendar,
   Check,
   Video,
   ArrowRight,
   Clock,
   MapPin,
   GraduationCap,
   Sparkles,
   Star,
   Quote
} from "lucide-react";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import "dayjs/locale/es";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dates";
import { useSeason } from "@/components/seasons/useSeason";
import { SEASON_HELLO } from "@/components/seasons/SeasonGreeting";
import { SEASON_PHRASE, SeasonBannerArt, SeasonBelowArt, SeasonPhrase, hasSeasonBannerArt } from "@/components/seasons/SeasonStudentHero";

dayjs.extend(relativeTime);

interface StudentDashboardV2ViewProps {
   student: any;
   /** El curso que se muestra: el que hace, el que va a empezar o el que terminó, en ese orden. */
   mainCourse: { name: string; level: string | null; teacher: { name: string; avatarUrl: string | null } | null } | null;
   /** «Tu Curso Actual», «Tu próximo curso» o «Curso terminado». */
   courseLabel: string;
   /** «Empieza el 8 de marzo» o «Terminó el 18 de diciembre». */
   courseNote: string | null;
   /** «Terminaste Children 2», junto al que va a empezar. */
   finishedNote: string | null;
   /** Las marcas del alumno. Sin ninguna (`total` 0) no hay porcentaje: no es 0%. */
   attendance: { present: number; total: number };
   practiceHours: string;
   upcomingLessons: any[];
   pendingTasks: any[];
   isMinor: boolean;
   /** Cuánto del curso ya pasó; `null` si el curso no tiene las dos fechas. */
   courseTimeline: { percent: number; text: string } | null;
   averageGrade: string | null;
}

export function StudentDashboardV2View({
   student,
   mainCourse,
   courseLabel,
   courseNote,
   finishedNote,
   attendance,
   practiceHours,
   upcomingLessons,
   pendingTasks,
   isMinor,
   courseTimeline,
   averageGrade,
}: StudentDashboardV2ViewProps) {
   const firstName = student.name.split(" ")[0];
   const nextSession = upcomingLessons[0];
   const attendanceRate = attendance.total > 0 ? Math.round((attendance.present / attendance.total) * 100) : null;

   // En temporada cambian el saludo, la frase y el dibujo del banner; lo demás queda igual.
   const season = useSeason();
   const hello = season ? SEASON_HELLO[season] : undefined;

   const [motivationQuote, setMotivationQuote] = React.useState("");

   React.useEffect(() => {
      const quotes = [
         "Un pequeño esfuerzo todos los días se traduce en resultados extraordinarios mañana.",
         "La constancia es el puente entre tus metas y tus logros.",
         "Cada palabra nueva es una puerta que se abre al mundo.",
         "Tu futuro se construye con lo que haces hoy, no mañana.",
         "Aprender un idioma no es solo saber palabras, es entender almas."
      ];
      setMotivationQuote(quotes[Math.floor(Math.random() * quotes.length)]);
   }, []);

   return (
      <main className="container mx-auto px-4 sm:px-6 py-8 space-y-12 animate-in mt-12 mb-24">

         {/* 1. HERO BANNER */}
         <div className="relative overflow-hidden rounded-[2.5rem] bg-slate-900 p-8 md:p-12 shadow-2xl min-h-[300px] flex flex-col justify-center">
            <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-primary/20 rounded-full blur-[80px]" />
            <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-48 h-48 bg-accent/20 rounded-full blur-[60px]" />

            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-8">
               <div className="max-w-xl">
                  <span className="inline-block px-4 py-1.5 rounded-full bg-white/10 text-white/70 text-[10px] font-black uppercase tracking-[0.2em] mb-6 backdrop-blur-sm border border-white/5">
                     Mi Espacio de Aprendizaje • {formatDate(new Date(), "moment", "monthYear")}
                  </span>
                  <h1 className="text-4xl md:text-6xl font-black text-white tracking-tighter mb-6 leading-[1.1]">
                     {hello ? <>{hello},<br /> {firstName}!</> : <>¿Qué tal tu día,<br /> {firstName}?</>}
                  </h1>
                  {season && SEASON_PHRASE[season] ? <SeasonPhrase season={season} /> : (
                  <div className="mt-6 p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm max-w-md flex gap-3 items-start group hover:bg-white/10 transition-all duration-300">
                     <Quote className="text-primary h-5 w-5 shrink-0 mt-0.5 opacity-80 group-hover:scale-110 transition-transform" />
                     <div className="space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-[0.15em] text-primary/80">Inspiración de hoy</span>
                        <p className="text-slate-200 text-sm md:text-base font-semibold leading-relaxed italic">
                           "{motivationQuote || "Preparando tu dosis de inspiración..."}"
                        </p>
                     </div>
                  </div>
                  )}
                  {/* En el celular el dibujo no entra a la derecha: va debajo de la frase. */}
                  <SeasonBelowArt season={season} />
               </div>

               {/* Illustration Card */}
               {hasSeasonBannerArt(season) ? (
                  <div className="hidden lg:block shrink-0">
                     <SeasonBannerArt season={season} />
                  </div>
               ) : (
               <div className="hidden lg:block opacity-40 hover:opacity-100 transition-opacity duration-700">
                  <div className="w-40 h-64 bg-gradient-to-br from-primary to-accent rounded-3xl rotate-12 shadow-2xl relative overflow-hidden flex items-center justify-center border border-white/10">
                     <div className="p-6 text-white text-center">
                        <div className="text-[10px] font-black tracking-widest uppercase mb-4 opacity-50 text-white/70">Safe Work</div>
                        <div className="text-3xl font-black italic">LEARNING</div>
                        <div className="mt-8 text-5xl">✨</div>
                     </div>
                  </div>
               </div>
               )}
            </div>
         </div>



         {/* 2. ASYMMETRIC HIGHLIGHT ROW (Course 2/3 vs Next Session 1/3) */}
         <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">

            {/* Tu Curso Actual (2/3) - Estética Llamativa */}
            <Card className="lg:col-span-2 p-8 rounded-[3rem] border-none shadow-2xl bg-slate-900 text-white relative overflow-hidden group min-h-[250px] flex flex-col justify-between">
               {/* Background Decoration */}
               <div className="absolute top-0 right-0 p-8 text-primary/10 group-hover:scale-110 transition-transform duration-1000">
                  <GraduationCap size={200} />
               </div>

               <div className="relative z-10">
                  <div className="flex items-center gap-3 mb-6">
                     <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-lg shadow-primary/30">
                        <Sparkles size={16} className="text-slate-900" />
                     </div>
                     <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">{courseLabel}</span>
                  </div>

                  {mainCourse ? (
                     <div className="space-y-6">
                        <h2 className="text-4xl md:text-5xl font-black tracking-tighter italic uppercase leading-none max-w-xl">
                           {familyCourseName(mainCourse)}
                        </h2>

                        {(courseNote || finishedNote) && (
                           <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                              {courseNote && <p className="text-sm font-semibold text-white/70">{courseNote}</p>}
                              {finishedNote && (
                                 <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-primary">
                                    <Check size={14} strokeWidth={2.6} aria-hidden="true" /> {finishedNote}
                                 </span>
                              )}
                           </div>
                        )}

                        {/* Avance del curso: tiempo entre su inicio y su fin */}
                        {courseTimeline && (
                           <div className="max-w-md space-y-3 pt-2">
                              <div className="flex justify-between items-end">
                                 <span className="text-[10px] font-black uppercase tracking-widest text-white/60">Avance del curso</span>
                                 <span className="text-xs font-black italic text-primary">{courseTimeline.percent}%</span>
                              </div>
                              <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden border border-white/5">
                                 <div
                                    className="h-full bg-gradient-to-r from-primary to-accent rounded-full transition-all duration-1000"
                                    style={{ width: `${courseTimeline.percent}%` }}
                                 />
                              </div>
                              <p className="text-xs font-semibold text-white/60">
                                 {courseTimeline.text}
                              </p>
                           </div>
                        )}
                     </div>
                  ) : (
                     // «Matrícula» acá es el cobro de inscripción: no sirve para decir que
                     // no hay curso. Al que terminó le queda el que terminó (FEAT-40).
                     <p className="text-white/40 italic">En este momento no estás cursando.</p>
                  )}
               </div>

               <div className="relative z-10 flex flex-row items-end justify-between gap-6 mt-8">
                  {mainCourse?.teacher && (
                     <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl overflow-hidden border border-white/10">
                           {mainCourse.teacher.avatarUrl ? (
                              <img src={mainCourse.teacher.avatarUrl} alt="" className="w-full h-full object-cover" />
                           ) : (
                              <div className="w-full h-full bg-white/10 flex items-center justify-center text-xl font-black italic">
                                 {mainCourse.teacher.name.charAt(0)}
                              </div>
                           )}
                        </div>
                        <div className="hidden sm:block">
                           <span className="text-[8px] font-black uppercase tracking-widest text-white/40">Instructor</span>
                           <p className="text-sm font-bold">{mainCourse.teacher.name.split(" ")[0]}</p>
                        </div>
                     </div>
                  )}
                  <div className="flex-1 flex justify-end">
                     <button className="flex items-center gap-2 px-6 py-3 bg-white text-slate-900 rounded-[1.5rem] font-black text-[12px] hover:scale-105 active:scale-95 transition-all shadow-xl">
                        Estudiar <ArrowRight size={16} />
                     </button>
                  </div>
               </div>
            </Card>

            {/* Próxima Sesión (1/3) - Compacta */}
            <Card className="p-8 rounded-[3rem] border-none shadow-xl bg-card flex flex-col justify-between min-h-[250px]">
               <div>
                  <h3 className="text-lg font-black tracking-tight mb-4">Próxima Sesión</h3>

                  {nextSession ? (
                     <div className="space-y-4">
                        <div className="flex items-center gap-3 p-3 rounded-2xl bg-primary/10 border border-primary/20 text-primary">
                           <Calendar size={14} />
                           <span className="text-[10px] font-black uppercase tracking-widest">
                              {formatDate(nextSession.date, "day", "weekdayDay")} • {nextSession.schedule?.startTime}
                           </span>
                        </div>
                        <p className="text-sm font-black leading-tight line-clamp-2">
                           {nextSession.topic || "Clase regular de reforzamiento."}
                        </p>
                     </div>
                  ) : (
                     <div className="text-center py-10 opacity-30 italic text-xs">Sin clases</div>
                  )}
               </div>

               <div className="flex justify-end pt-4">
                  <button className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-primary hover:gap-3 transition-all">
                     Unirse <ArrowRight size={14} />
                  </button>
               </div>
            </Card>

         </div>

      {/* 3. METRIC CARDS (At the bottom) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-12 pb-12">
        
        {/* Attendance Card */}
        <Card className="p-8 rounded-[2.5rem] border-y-0 border-r-0 border-l-4 border-l-indigo-500 shadow-xl bg-gradient-to-br from-indigo-500/10 to-transparent hover:translate-y-[-4px] transition-all duration-300 group">
          <div className="flex justify-between items-start mb-8">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition-transform">
              <Calendar size={24} />
            </div>
          </div>
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Tasa de Asistencia</p>
          {/* Los textos son los de la tarjeta del tutor (GuardianDashboardView) */}
          <div className="flex items-baseline gap-2 mb-6">
            {attendanceRate === null ? (
              <p className="text-sm font-semibold text-muted-foreground">Todavía sin asistencia tomada</p>
            ) : (
              <>
                <h2 className="text-3xl font-black tracking-tighter">{attendanceRate}%</h2>
                <span className="text-xs font-medium text-muted-foreground">
                  {attendance.present} de {attendance.total} {attendance.present === 1 ? "presente" : "presentes"}
                </span>
              </>
            )}
          </div>
          <div className="w-full h-1 bg-muted rounded-full overflow-hidden">
            <div 
              className="h-full bg-indigo-500 rounded-full transition-all duration-1000" 
              style={{ width: `${attendanceRate ?? 0}%` }} 
            />
          </div>
        </Card>

        {/* GPA / Average Card */}
        <Card className="p-8 rounded-[2.5rem] border-y-0 border-r-0 border-l-4 border-l-orange-500 shadow-xl bg-gradient-to-br from-orange-500/10 to-transparent hover:translate-y-[-4px] transition-all duration-300 group">
          <div className="flex justify-between items-start mb-8">
            <div className="w-12 h-12 rounded-2xl bg-orange-500/10 flex items-center justify-center text-orange-600 dark:text-orange-400 group-hover:scale-110 transition-transform">
              <Star size={24} />
            </div>
            {averageGrade && <span className="text-[10px] font-black text-orange-500 bg-orange-50 dark:bg-orange-500/10 px-3 py-1.5 rounded-full">Destacado</span>}
          </div>
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Promedio General</p>
          <div className="flex items-baseline gap-2 mb-6">
            <h2 className={cn("text-3xl font-black tracking-tighter", !averageGrade && "text-muted-foreground/30 italic text-2xl")}>
                {averageGrade || "Sin notas"}
            </h2>
          </div>
          <div className="w-full h-1 bg-muted rounded-full overflow-hidden">
            <div 
              className="h-full bg-orange-500 rounded-full transition-all duration-1000" 
              style={{ width: averageGrade ? `${parseFloat(averageGrade) * 10}%` : '0%' }} 
            />
          </div>
        </Card>

        {/* Working Hours Card */}
        <Card className="p-8 rounded-[2.5rem] border-y-0 border-r-0 border-l-4 border-l-sky-500 shadow-xl bg-gradient-to-br from-sky-500/10 to-transparent hover:translate-y-[-4px] transition-all duration-300 group">
          <div className="flex justify-between items-start mb-8">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/10 flex items-center justify-center text-sky-600 dark:text-sky-400 group-hover:scale-110 transition-transform">
              <Clock size={24} />
            </div>
            <span className="text-[10px] font-black text-blue-500 bg-blue-50 dark:bg-blue-500/10 px-3 py-1.5 rounded-full">Acumulado</span>
          </div>
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Horas de Clase</p>
          <div className="flex items-baseline gap-2 mb-6">
            <h2 className="text-3xl font-black tracking-tighter">{practiceHours}h</h2>
          </div>
          <div className="w-full h-1 bg-muted rounded-full overflow-hidden">
            <div 
              className="h-full bg-sky-600 rounded-full w-[65%]" 
            />
          </div>
        </Card>

      </div>

      </main>
   );
}
