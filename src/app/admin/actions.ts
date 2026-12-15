"use server";

import { requireSuperadmin } from "@/lib/authz";
import { CreateInstituteWithAdmin } from "@/features/superadmin/application/use-cases/CreateInstituteWithAdmin";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { DEFAULT_PASSWORDS } from "@/lib/defaultPasswords";
import { uniqueViolationFields, userMessageFor } from "@/lib/errors/report";
import { DESIGNED_SEASONS, SEASONS, SEASON_INFO, isSeason } from "@/lib/seasons";

export async function createInstituteAction(formData: FormData) {
    // Protección: solo SUPERADMIN puede ejecutar esta acción
    if (!await requireSuperadmin()) {
        return { success: false, error: "No autorizado" };
    }

    const instituteName = formData.get("instituteName") as string;
    const subdomain = formData.get("subdomain") as string;
    const adminName = formData.get("adminName") as string;
    const adminEmail = formData.get("adminEmail") as string;
    const plan = formData.get("plan") as string;
    const customDomain = formData.get("customDomain") as string;
    const pwaIcon192 = formData.get("pwaIcon192") as string;
    const pwaIcon512 = formData.get("pwaIcon512") as string;

    if (!instituteName || !subdomain || !adminName || !adminEmail) {
        return { success: false, error: "Todos los campos son requeridos" };
    }

    const useCase = new CreateInstituteWithAdmin();

    try {
        const result = await useCase.execute({
            instituteName,
            subdomain,
            adminName,
            adminEmail,
            plan,
            customDomain,
            pwaIcon192,
            pwaIcon512,
        });

        revalidatePath("/admin/institutes");
        return { success: true, data: result };
    } catch (error) {
        if (uniqueViolationFields(error)) return { success: false, error: "Ese subdominio, dominio o correo ya lo usa otro instituto o usuario." };
        return { success: false, error: await userMessageFor(error, "No se pudo crear el instituto.", { action: "plataforma.crear-instituto" }) };
    }
}

export async function editInstituteAction(formData: FormData) {
    if (!await requireSuperadmin()) {
        return { success: false, error: "No autorizado" };
    }

    const id = formData.get("id") as string;
    const name = formData.get("name") as string;
    const phone = formData.get("phone") as string;
    const address = formData.get("address") as string;
    const status = formData.get("status") as string;
    const subdomain = formData.get("subdomain") as string;
    const plan = formData.get("plan") as string;
    const customDomain = formData.get("customDomain") as string;
    const pwaIcon192 = formData.get("pwaIcon192") as string;
    const pwaIcon512 = formData.get("pwaIcon512") as string;

    if (!id || !name || !subdomain) {
        return { success: false, error: "El ID, nombre y subdominio son obligatorios" };
    }

    try {
        // Chequear unicidad del subdominio si lo cambió
        const existing = await prisma.institute.findUnique({ where: { subdomain: subdomain.trim().toLowerCase() } });
        if (existing && existing.id !== id) {
            return { success: false, error: "Ese subdominio ya está en uso por otro instituto." };
        }
        await prisma.institute.update({
            where: { id },
            data: {
                name: name.trim(),
                subdomain: subdomain.trim().toLowerCase(),
                phone: phone ? phone.trim() : null,
                address: address ? address.trim() : null,
                status: status === "ACTIVE" || status === "INACTIVE" ? status : "ACTIVE",
                plan: (plan as any) || "BASIC",
                customDomain: customDomain ? customDomain.trim() : null,
                pwaIcon192: pwaIcon192 ? pwaIcon192.trim() : null,
                pwaIcon512: pwaIcon512 ? pwaIcon512.trim() : null,
            }
        });

        revalidatePath("/admin/institutes");
        revalidatePath(`/admin/institutes/${id}`);
        return { success: true };
    } catch (error) {
        if (uniqueViolationFields(error)) return { success: false, error: "Ese dominio ya lo usa otro instituto." };
        return { success: false, error: await userMessageFor(error, "No se pudo actualizar el instituto.", { action: "plataforma.editar-instituto" }) };
    }
}

export async function addInstituteAdminAction(formData: FormData) {
    if (!await requireSuperadmin()) return { success: false, error: "No autorizado" };

    const instituteId = formData.get("instituteId") as string;
    const name = formData.get("name") as string;
    const email = formData.get("email") as string;

    if (!instituteId || !name || !email) return { success: false, error: "Faltan campos" };

    try {
        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) return { success: false, error: "El email ya está registrado" };

        const hashedPassword = await bcrypt.hash(DEFAULT_PASSWORDS.ADMIN_NEW, 10);
        await prisma.user.create({
            data: {
                name: name.trim(),
                email: email.trim().toLowerCase(),
                password: hashedPassword,
                hasDefaultPassword: true,
                roles: ["ADMIN"],
                instituteId: instituteId
            }
        });

        revalidatePath(`/admin/institutes/${instituteId}`);
        return { success: true };
    } catch (e) {
        if (uniqueViolationFields(e)) return { success: false, error: "El email ya está registrado" };
        return { success: false, error: await userMessageFor(e, "No se pudo agregar el administrador.", { action: "plataforma.agregar-admin" }) };
    }
}

export async function removeInstituteAdminAction(adminId: string, instituteId: string) {
    if (!await requireSuperadmin()) return { success: false, error: "No autorizado" };

    try {
        await prisma.user.delete({
            where: { id: adminId }
        });

        revalidatePath(`/admin/institutes/${instituteId}`);
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo eliminar el administrador.", { action: "plataforma.eliminar-admin" }) };
    }
}

/**
 * Prende una temática en el campus de un instituto. Una sola a la vez: si ya
 * hay otra prendida, no se toca y se avisa cuál apagar primero. La condición va
 * en el mismo `UPDATE`, así dos clics cruzados no dejan dos prendidas.
 */
export async function turnSeasonOnAction(instituteId: string, season: string) {
    if (!await requireSuperadmin()) return { success: false, error: "No autorizado" };
    if (!isSeason(season) || !DESIGNED_SEASONS.includes(season)) {
        return { success: false, error: "Esa temática todavía no tiene su diseño en el campus." };
    }

    try {
        const { count } = await prisma.institute.updateMany({
            where: { id: instituteId, season: null },
            data: { season, seasonSince: new Date() },
        });
        revalidatePath("/admin/tematicas");
        if (count === 0) {
            const current = await prisma.institute.findUnique({ where: { id: instituteId }, select: { season: true } });
            if (!current) return { success: false, error: "No se encontró el instituto." };
            if (current.season === season) return { success: true };
            return { success: false, error: `Para prender otra, primero apagá ${SEASON_INFO[current.season!].name}.` };
        }
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo prender la temática.", { action: "plataforma.prender-temporada" }) };
    }
}

/** Apaga la temática que está prendida; el campus vuelve a ser el de siempre. */
export async function turnSeasonOffAction(instituteId: string, season: string) {
    if (!await requireSuperadmin()) return { success: false, error: "No autorizado" };
    if (!isSeason(season)) return { success: false, error: "Esa temática no existe." };

    try {
        await prisma.institute.updateMany({
            where: { id: instituteId, season },
            data: { season: null, seasonSince: null },
        });

        revalidatePath("/admin/tematicas");
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo apagar la temática.", { action: "plataforma.apagar-temporada" }) };
    }
}

/**
 * «Prender en todos»: la prende en cada instituto que no tiene ninguna. El que
 * ya tiene otra **se saltea** y se devuelve en `skipped`, para avisar cuál quedó
 * afuera (lo decidió él el 13/12/2026: no se le cambia la que tiene). El que ya
 * la tenía la conserva, con su fecha de siempre.
 */
export async function turnSeasonOnForAllAction(season: string) {
    if (!await requireSuperadmin()) return { success: false as const, error: "No autorizado" };
    if (!isSeason(season) || !DESIGNED_SEASONS.includes(season)) {
        return { success: false as const, error: "Esa temática todavía no tiene su diseño en el campus." };
    }

    try {
        await prisma.institute.updateMany({
            where: { season: null },
            data: { season, seasonSince: new Date() },
        });
        const others = SEASONS.filter((s) => s !== season);
        const [total, withIt, skipped] = await Promise.all([
            prisma.institute.count(),
            prisma.institute.count({ where: { season } }),
            prisma.institute.findMany({
                where: { season: { in: others } },
                select: { id: true, name: true, season: true },
                orderBy: { name: "asc" },
            }),
        ]);

        revalidatePath("/admin/tematicas");
        return {
            success: true as const,
            total,
            withIt,
            skipped: skipped.map((i) => ({ id: i.id, name: i.name, season: i.season! })),
        };
    } catch (e) {
        return { success: false as const, error: await userMessageFor(e, "No se pudo prender la temática en todos.", { action: "plataforma.prender-temporada-todos" }) };
    }
}

/** «Apagar en todos»: la apaga donde esté prendida. Las otras temáticas no se tocan. */
export async function turnSeasonOffForAllAction(season: string) {
    if (!await requireSuperadmin()) return { success: false as const, error: "No autorizado" };
    if (!isSeason(season)) return { success: false as const, error: "Esa temática no existe." };

    try {
        const { count } = await prisma.institute.updateMany({
            where: { season },
            data: { season: null, seasonSince: null },
        });

        revalidatePath("/admin/tematicas");
        return { success: true as const, turnedOff: count };
    } catch (e) {
        return { success: false as const, error: await userMessageFor(e, "No se pudo apagar la temática en todos.", { action: "plataforma.apagar-temporada-todos" }) };
    }
}
