"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { INSTITUTE_ADMINS, requireRole } from "@/lib/authz";
import { STUDENT_STATUS } from "@/lib/studentStatus";

/**
 * Aceptar la preinscripción. Sólo pasa a activo un preinscripto, y lo dice el
 * `where`: sin eso, el mismo pedido devolvía a activo a un archivado o a un
 * eliminado (ARQ-20), y el eliminado puede compartir el DNI con otro alumno.
 */
export async function activateStudentAction(studentId: string) {
    const user = await requireRole(INSTITUTE_ADMINS);
    if (!user) {
        return { success: false, error: "No tienes permisos para activar alumnos" };
    }

    try {
        const { count } = await prisma.student.updateMany({
            where: {
                id: studentId,
                instituteId: user.instituteId, // Aislamiento multi-tenancy
                status: STUDENT_STATUS.PRE_INSCRIBED,
            },
            data: { status: STUDENT_STATUS.ACTIVE }
        });

        if (count === 0) {
            return { success: false, error: "Sólo se activa a un alumno preinscripto. Recargá la página: puede que ya lo hayan activado." };
        }

        revalidatePath("/students");
        revalidatePath(`/students/${studentId}`);
        return { success: true };
    } catch {
        return { success: false, error: "Error al activar estudiante o permisos insuficientes" };
    }
}
