/**
 * Los estados del alumno (ARQ-20).
 *
 * - **Preinscripto** (`PRE_INSCRIBED`): llenó el formulario y el instituto lo
 *   tiene que aceptar.
 * - **Activo** (`ACTIVE`): el instituto lo aceptó. Es el único que entra al campus.
 * - **Archivado** (`ARCHIVED`): el instituto no sabe si va a volver. Se archiva
 *   desde la ficha y se restaura al estado que tenía (`statusBeforeArchive`).
 *
 * **Eliminar no es un cuarto estado a la vista**: es sacarlo del sistema. Sólo se
 * elimina a un archivado, desde la lista de Archivados. La fila queda en la base
 * en `DELETED` (ARQ-05), pero no aparece en ninguna lista, métrica ni en
 * Deudores, y su DNI y su correo quedan libres para una inscripción nueva. Sus
 * cobros siguen en la caja.
 */
export const STUDENT_STATUS = {
    PRE_INSCRIBED: "PRE_INSCRIBED",
    ACTIVE: "ACTIVE",
    ARCHIVED: "ARCHIVED",
    DELETED: "DELETED",
} as const;

/**
 * Filtro de Prisma para «el alumno no fue eliminado». Va donde una lista llega al
 * alumno por otro lado —sus cursos, sus tutores, sus cuotas— y no filtra ya por
 * activo: un archivado sigue a la vista ahí, un eliminado no.
 */
export const NOT_DELETED = { status: { not: STUDENT_STATUS.DELETED } };

/** A qué estado vuelve un archivado al restaurarlo. */
export function statusAfterRestore(statusBeforeArchive: string | null): string {
    return statusBeforeArchive === STUDENT_STATUS.PRE_INSCRIBED
        ? STUDENT_STATUS.PRE_INSCRIBED
        : STUDENT_STATUS.ACTIVE;
}
