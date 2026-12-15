"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { INSTITUTE_ADMINS, requireRole } from "@/lib/authz";

/**
 * Crear, editar y borrar niveles: sólo Dirección y Secretaría, como los cursos.
 * Son del instituto entero: renombrar uno cambia el nivel de todos sus cursos,
 * que es lo que ven alumnos y tutores (BUG-43).
 */
async function getAuthAndInstitute() {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return null;
    return { id: auth.userId, instituteId: auth.instituteId };
}

export async function createLevelAction(data: { name: string }) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    if (!data.name.trim()) {
        return { success: false, error: "El nombre del nivel es obligatorio" };
    }

    try {
        await prisma.level.create({
            data: {
                name: data.name.trim(),
                instituteId: user.instituteId as string
            }
        });

        revalidatePath("/courses/levels");
        return { success: true };
    } catch (e: any) {
        if (e.code === 'P2002') {
            return { success: false, error: "Ya existe un nivel con ese nombre" };
        }
        return { success: false, error: "Error al crear el nivel" };
    }
}

export async function updateLevelAction(id: string, data: { name: string }) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    if (!data.name.trim()) {
        return { success: false, error: "El nombre del nivel es obligatorio" };
    }

    try {
        const level = await prisma.level.findUnique({ where: { id } });
        if (!level || level.instituteId !== user.instituteId) {
            return { success: false, error: "Nivel no encontrado" };
        }

        // El curso no apunta al nivel: guarda una copia de su nombre (`Course.level`
        // es texto). Sin esto, corregir un nivel —«Adolesnts 1» por «Adolescents 1»—
        // cambiaba sólo esta lista: el curso seguía diciendo lo viejo, y eso es lo
        // que ven alumnos y tutores (`familyCourseName`). Los dos en la misma
        // transacción, para que no quede uno renombrado y el otro no.
        const newName = data.name.trim();
        await prisma.$transaction([
            prisma.level.update({ where: { id }, data: { name: newName } }),
            prisma.course.updateMany({
                where: { instituteId: level.instituteId, level: level.name },
                data: { level: newName }
            })
        ]);

        revalidatePath("/courses/levels");
        revalidatePath("/courses");
        return { success: true };
    } catch (e: any) {
        if (e.code === 'P2002') {
            return { success: false, error: "Ya existe un nivel con ese nombre" };
        }
        return { success: false, error: "Error al actualizar el nivel" };
    }
}

export async function deleteLevelAction(id: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    try {
        const level = await prisma.level.findUnique({ where: { id } });
        if (!level || level.instituteId !== user.instituteId) {
            return { success: false, error: "Nivel no encontrado" };
        }

        await prisma.level.delete({ where: { id } });

        revalidatePath("/courses/levels");
        return { success: true };
    } catch (e: any) {
        return { success: false, error: "Error al eliminar el nivel" };
    }
}
