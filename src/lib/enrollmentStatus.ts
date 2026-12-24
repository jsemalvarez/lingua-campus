/**
 * Los estados de una inscripción y lo que significan para las pantallas.
 *
 * `ACTIVE` — está cursando. `FINISHED` — terminó el curso: lo puso «Finalizar
 * curso», y es lo único que lo pone (FIN-37). `INCOMPLETE` — dejó el curso.
 * `DRAFT` — está en un curso que todavía es borrador: lo ven sólo Dirección y
 * secretaría, y pasa a `ACTIVE` cuando se publica (FEAT-40, `courseDraft.ts`).
 */

/**
 * Quiénes cursaron el curso: los que siguen y los que lo terminaron. Es lo que
 * miran los boletines, la práctica y lo académico de la familia, que no se
 * pierden cuando el curso se cierra (FIN-37). La asistencia y las notas de una
 * clase usan la misma regla. El que dejó el curso no está.
 */
export const COURSE_MEMBER_STATUSES = ["ACTIVE", "FINISHED"] as const;

/** La etiqueta de la inscripción, la misma en la ficha y en la lista del curso. */
export function enrollmentStatusLabel(status: string): string {
    switch (status) {
        case "ACTIVE": return "Activo";
        case "FINISHED": return "Finalizado";
        case "INCOMPLETE": return "Incompleto";
        case "DRAFT": return "Borrador";
        default: return status;
    }
}
