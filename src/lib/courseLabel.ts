/**
 * Cómo se nombra un curso para los alumnos y los tutores.
 *
 * El nombre del curso es interno: «Children 3 L-M TT» le dice al instituto que
 * ese Children 3 se da los lunes y miércoles a la tarde. A la familia le importa
 * el nivel, «Children 3», y es lo que ve en todas sus pantallas, en el recibo y
 * en los avisos (decidido por el dueño el 2026-11-30). Dirección, secretaría y
 * docentes siguen viendo el nombre. Si el curso no tiene nivel, va el nombre.
 */
export function familyCourseName(course: { name: string; level?: string | null }): string {
    return course.level?.trim() || course.name;
}
