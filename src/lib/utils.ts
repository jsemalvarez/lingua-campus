import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merges class names and handles tailwind conflicts correctly.
 * Use this in every component to combine dynamic and static classes.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Mes con el que se guardan las matrículas. No es un vencimiento: la matrícula
 * es anual y por curso, así que el mes no significa nada más que "ninguno".
 *
 * Está fijo a propósito. La restricción única de `Fee`
 * —`[enrollmentId, type, year, month]`— sólo dice "una matrícula por inscripción
 * y año" si todas las matrículas comparten el mes; con el mes de creación, dos
 * generaciones en meses distintos pasaban de largo. Ver FIN-12.
 *
 * Ninguna pantalla lo muestra: `formatFeeLabel` ignora el mes de las matrículas.
 */
export const ENROLLMENT_FEE_MONTH = 0;

/**
 * Mes con el que se guardan las cuotas de examen. Mismo caso que la matrícula:
 * el derecho de examen es anual y por inscripción, y el mes que llevaba era el
 * día en que alguien tocó el interruptor.
 *
 * Con el mes de creación, la restricción única —`[enrollmentId, type, year, month]`—
 * **no las alcanzaba**: dos cuotas de examen de la misma inscripción y año en
 * meses distintos no chocan. Lo único que las cuidaba era el "consultar y después
 * crear" de `toggleExamRegistrationAction`, que es el patrón de FIN-06 sin red
 * debajo. Con el mes fijo, la regla la hace cumplir la base. Ver FIN-17.
 *
 * Comparte el valor con `ENROLLMENT_FEE_MONTH` y no hay ambigüedad: `type` está
 * dentro de la restricción, así que la matrícula y el examen de la misma
 * inscripción y año siguen siendo dos filas distintas.
 */
export const EXAM_FEE_MONTH = 0;

/**
 * Importes en pesos, con el locale del negocio y no el del proceso.
 *
 * `toLocaleString()` pelado usa el locale de donde corre: en Vercel es `en-US`,
 * así que 15000 sale `15,000` en vez de `15.000`. Pasa en pantalla, en la nota
 * del recibo y en los mensajes de error, que es texto que lee el operador.
 * Ver FIN-10.
 *
 * Devuelve el número sin el signo `$` a propósito: así reemplaza a
 * `toLocaleString()` en el lugar donde ya estaba, sin tocar el resto del string.
 */
export const formatCurrency = (amount: number): string => amount.toLocaleString("es-AR");

export const getMonthName = (month: number): string => {
  const months = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];
  return months[month - 1] || `Mes ${month}`;
};

/**
 * Cómo se nombra una cuota. Con el curso, cuando lo hay, separado con un guion
 * como en el recibo y en el cobro (FIN-19): la matrícula es por curso, y en
 * diciembre conviven la de 2026 y la de 2027; un alumno con dos cursos tiene dos
 * cuotas del mismo mes. La cuota suelta no tiene curso y se nombra sin él.
 *
 * La cuota de una salida (FEAT-36) se nombra con la salida: «Salida al Faro». En
 * ese caso el cuarto dato es el nombre de la salida, no el de un curso
 * (`fee.outing?.name`): la salida no tiene curso.
 */
export const formatFeeLabel = (type: string, month: number, year: number, courseName?: string | null) => {
  if (type === "OUTING") return courseName || `Salida ${year}`;
  const base =
    type === "ENROLLMENT" ? `Matrícula ${year}`
    : type === "EXAM" ? `Derecho de Examen ${year}`
    : type === "FULL_COURSE" ? `Pago Único (Curso Completo) ${year}`
    : `Cuota ${getMonthName(month)} ${year}`;
  return courseName ? `${base} - ${courseName}` : base;
};
