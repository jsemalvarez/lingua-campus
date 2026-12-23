"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { INSTITUTE_ADMINS, requireRole } from "@/lib/authz";
import {
    DISCARDED,
    DRAFT,
    levelToRemember,
    missingInWords,
    missingToPublish,
    upcomingSchoolYear,
} from "@/lib/courseDraft";
import { dayFromKey, dayKey, formatDate, instituteMonth, instituteToday } from "@/lib/dates";
import { chargeOnEnroll, planEnrollmentFees, usualEnrollmentPrice } from "@/lib/enrollmentFees";
import { userMessageFor } from "@/lib/errors/report";
import { UserError } from "@/lib/errors/userError";
import { courseRunsInMonth } from "@/lib/monthlyFees";
import { STUDENT_STATUS } from "@/lib/studentStatus";
import { getMonthName } from "@/lib/utils";

/**
 * El curso en borrador (FEAT-40): crearlo, completarlo de a partes, publicarlo o
 * descartarlo. Todo es de Dirección y secretaría: hasta que se publica, el curso no
 * existe para nadie más, tampoco para la docente. Las reglas están en
 * `src/lib/courseDraft.ts`.
 */

type Result<T = object> = ({ success: true } & T) | { success: false; error: string };

const NO_ACCESS = "Esto es de Dirección y secretaría.";
const NOT_FOUND = "No encontramos ese borrador. Volvé a Cursos y probá de nuevo.";
const ALREADY_PUBLISHED = "Este curso ya no es un borrador. Actualizá la página para verlo.";

/** El borrador, si es del instituto y sigue siendo borrador. */
async function draftOf(courseId: string, instituteId: string) {
    const course = await prisma.course.findUnique({
        where: { id: courseId },
        select: { id: true, instituteId: true, status: true, previousCourseId: true, startDate: true, endDate: true },
    });
    if (!course || course.instituteId !== instituteId) throw new UserError(NOT_FOUND);
    if (course.status !== DRAFT) throw new UserError(ALREADY_PUBLISHED);
    return course;
}

function refresh(courseId: string) {
    revalidatePath(`/courses/${courseId}`);
    revalidatePath("/courses");
}

/** De una lista de ids, los que son alumnos activos del instituto. Si alguno no lo es, corta. */
async function activeStudentIds(db: Prisma.TransactionClient, instituteId: string, ids: string[]) {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const found = await db.student.findMany({
        where: { id: { in: unique }, instituteId, status: STUDENT_STATUS.ACTIVE },
        select: { id: true },
    });
    if (found.length !== unique.length) {
        throw new UserError("Alguno de los alumnos ya no está activo. Actualizá la página y volvé a elegir.");
    }
    return unique;
}

async function levelNamed(instituteId: string, name: string) {
    const levels = await prisma.level.findMany({
        where: { instituteId },
        select: { id: true, name: true, nextLevelId: true },
    });
    if (!levels.some((l) => l.name === name)) throw new UserError("Elegí el nivel de la lista.");
    return levels;
}

// ─── Crear ───────────────────────────────────────────────────────────────────

/**
 * Crea el borrador: el nivel, el nombre y, si viene de un curso terminado, quiénes
 * siguen. Lo demás se completa después en su pantalla.
 *
 * No copia los días, la docente ni las fechas del curso anterior: se ofrecen con un
 * botón. Copiados parecerían definidos, y justamente son lo que falta definir. La
 * matrícula sí viene cargada, porque la del año que viene ya se está cobrando.
 */
export async function createDraftCourseAction(input: {
    name: string;
    level: string;
    color?: string;
    previousCourseId?: string;
    studentIds?: string[];
}): Promise<Result<{ courseId: string }>> {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return { success: false, error: NO_ACCESS };

    try {
        const name = input.name?.trim();
        const level = input.level?.trim();
        if (!level) throw new UserError("Elegí el nivel del curso.");
        if (!name) throw new UserError("Ponele un nombre al curso.");
        const levels = await levelNamed(auth.instituteId, level);

        const previous = input.previousCourseId
            ? await prisma.course.findUnique({
                where: { id: input.previousCourseId },
                select: { id: true, instituteId: true, status: true, level: true, color: true },
            })
            : null;
        if (input.previousCourseId && (!previous || previous.instituteId !== auth.instituteId || previous.status !== "FINISHED")) {
            throw new UserError("El curso del que viene tiene que estar finalizado.");
        }

        const remember = previous ? levelToRemember(levels, previous.level, level) : null;
        const enrollmentPrice = await usualEnrollmentPrice(prisma, { instituteId: auth.instituteId, year: upcomingSchoolYear() });

        const course = await prisma.$transaction(async (tx) => {
            const studentIds = await activeStudentIds(tx, auth.instituteId, input.studentIds ?? []);
            if (remember) {
                await tx.level.update({ where: { id: remember.id }, data: { nextLevelId: remember.nextLevelId } });
            }
            return tx.course.create({
                data: {
                    name,
                    level,
                    color: input.color || previous?.color || "#3b82f6",
                    status: DRAFT,
                    instituteId: auth.instituteId,
                    previousCourseId: previous?.id ?? null,
                    enrollmentPrice: enrollmentPrice ?? 0,
                    enrollments: { create: studentIds.map((studentId) => ({ studentId, status: DRAFT })) },
                },
                select: { id: true },
            });
        });

        revalidatePath("/courses");
        if (previous) revalidatePath(`/courses/${previous.id}`);
        return { success: true, courseId: course.id };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo crear el borrador. Probá de nuevo en un momento.", { action: "cursos.crear" }) };
    }
}

/**
 * Suma alumnos a un curso que ya existe.
 *
 * A un borrador entran sin efectos: nadie se entera y no se toca ninguna cuota. A un
 * curso publicado entran de verdad, con la misma regla que el alta de una
 * inscripción: lo ven en el momento y su matrícula queda atada o se emite.
 */
export async function addStudentsToCourseAction(courseId: string, ids: string[]): Promise<Result<{ added: number }>> {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return { success: false, error: NO_ACCESS };

    try {
        const added = await prisma.$transaction(async (tx) => {
            const course = await tx.course.findUnique({
                where: { id: courseId },
                select: { id: true, instituteId: true, status: true, startDate: true, enrollmentPrice: true },
            });
            if (!course || course.instituteId !== auth.instituteId) throw new UserError("No encontramos ese curso.");
            if (course.status !== DRAFT && course.status !== "ACTIVE") throw new UserError("Ese curso ya está finalizado.");

            const studentIds = await activeStudentIds(tx, auth.instituteId, ids);
            if (studentIds.length === 0) throw new UserError("Elegí al menos un alumno.");

            const existing = await tx.enrollment.findMany({
                where: { courseId, studentId: { in: studentIds } },
                select: { id: true, studentId: true, status: true },
            });
            const known = new Set(existing.map((e) => e.studentId));
            // El que ya está no se toca. El que dejó el curso vuelve a la misma
            // inscripción, con sus cuotas, como en el alta (FIN-23).
            const returning = existing.filter((e) => e.status !== course.status).map((e) => e.id);
            const entering = studentIds.filter((id) => !known.has(id));

            if (returning.length > 0) {
                await tx.enrollment.updateMany({ where: { id: { in: returning } }, data: { status: course.status } });
            }
            if (entering.length > 0) {
                await tx.enrollment.createMany({
                    data: entering.map((studentId) => ({ studentId, courseId, status: course.status })),
                });
            }

            if (course.status === "ACTIVE") {
                const enrollments = await tx.enrollment.findMany({
                    where: { OR: [{ id: { in: returning } }, { courseId, studentId: { in: entering } }] },
                    select: { id: true, studentId: true, customEnrollmentPrice: true },
                });
                await chargeOnEnroll(tx, course, enrollments);
            }
            return returning.length + entering.length;
        }, { timeout: 20_000 });

        refresh(courseId);
        revalidatePath("/students");
        revalidatePath("/payments");
        return { success: true, added };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudieron sumar los alumnos. Probá de nuevo en un momento.", { action: "cursos.sumar-alumnos", context: { courseId } }) };
    }
}

// ─── Completar ───────────────────────────────────────────────────────────────

export interface DraftPatch {
    name?: string;
    level?: string;
    color?: string;
    teacherId?: string | null;
    classroomId?: string | null;
    /** `YYYY-MM-DD`, o `null` para borrarla. */
    startDate?: string | null;
    endDate?: string | null;
    monthlyPrice?: number;
    enrollmentPrice?: number;
}

/** Un `YYYY-MM-DD` que existe. El 31 de febrero no da error: corre a marzo, y por eso la ida y vuelta. */
function parseDay(value: string | null, what: string): Date | null {
    if (!value) return null;
    const day = /^\d{4}-\d{2}-\d{2}$/.test(value) ? dayFromKey(value) : null;
    if (!day || isNaN(day.getTime()) || dayKey(day) !== value) throw new UserError(`Revisá la fecha: ${what} no es un día válido.`);
    return day;
}

function parsePrice(value: number): number {
    if (!Number.isFinite(value) || value < 0) throw new UserError("Revisá el monto: tiene que ser un número.");
    return value;
}

/** Guarda lo que cambió. La pantalla lo llama con cada dato: el borrador no tiene botón de guardar. */
export async function updateDraftAction(courseId: string, patch: DraftPatch): Promise<Result> {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return { success: false, error: NO_ACCESS };

    try {
        const course = await draftOf(courseId, auth.instituteId);
        const data: Prisma.CourseUncheckedUpdateManyInput = {};

        if (patch.name !== undefined) {
            if (!patch.name.trim()) throw new UserError("Ponele un nombre al curso.");
            data.name = patch.name.trim();
        }
        if (patch.level !== undefined) {
            await levelNamed(auth.instituteId, patch.level);
            data.level = patch.level;
        }
        if (patch.color !== undefined) {
            if (!/^#[0-9a-f]{6}$/i.test(patch.color)) throw new UserError("Elegí un color de la lista.");
            data.color = patch.color;
        }
        if (patch.teacherId !== undefined) {
            if (patch.teacherId) {
                const teacher = await prisma.user.findFirst({
                    where: { id: patch.teacherId, instituteId: auth.instituteId, status: "ACTIVE", roles: { has: "TEACHER" } },
                    select: { id: true },
                });
                if (!teacher) throw new UserError("Elegí el docente de la lista.");
            }
            data.teacherId = patch.teacherId || null;
        }
        if (patch.classroomId !== undefined) {
            if (patch.classroomId) {
                const classroom = await prisma.classroom.findFirst({
                    where: { id: patch.classroomId, instituteId: auth.instituteId },
                    select: { id: true },
                });
                if (!classroom) throw new UserError("Elegí el aula de la lista.");
            }
            data.classroomId = patch.classroomId || null;
        }
        if (patch.startDate !== undefined) data.startDate = parseDay(patch.startDate, "la de inicio");
        if (patch.endDate !== undefined) data.endDate = parseDay(patch.endDate, "la de fin");
        const start = patch.startDate !== undefined ? (data.startDate as Date | null) : course.startDate;
        const end = patch.endDate !== undefined ? (data.endDate as Date | null) : course.endDate;
        if (start && end && end < start) throw new UserError("El curso termina antes de empezar. Revisá las fechas.");
        if (patch.monthlyPrice !== undefined) data.monthlyPrice = parsePrice(patch.monthlyPrice);
        if (patch.enrollmentPrice !== undefined) data.enrollmentPrice = parsePrice(patch.enrollmentPrice);

        // Con el estado en el `where`: si otra persona lo publicó en el medio, esto
        // ya no lo edita por la puerta de atrás.
        const { count } = await prisma.course.updateMany({ where: { id: courseId, status: DRAFT }, data });
        if (count === 0) throw new UserError(ALREADY_PUBLISHED);

        refresh(courseId);
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo guardar. Probá de nuevo en un momento.", { action: "cursos.guardar-borrador", context: { courseId } }) };
    }
}

export async function addDraftScheduleAction(
    courseId: string,
    slot: { dayOfWeek: number; startTime: string; endTime: string }
): Promise<Result> {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return { success: false, error: NO_ACCESS };

    try {
        await draftOf(courseId, auth.instituteId);
        const time = /^([01]\d|2[0-3]):[0-5]\d$/;
        if (!Number.isInteger(slot.dayOfWeek) || slot.dayOfWeek < 0 || slot.dayOfWeek > 6) throw new UserError("Elegí el día.");
        if (!time.test(slot.startTime) || !time.test(slot.endTime)) throw new UserError("Poné a qué hora empieza y a qué hora termina.");
        if (slot.endTime <= slot.startTime) throw new UserError("La clase termina antes de empezar. Revisá los horarios.");

        const repeated = await prisma.schedule.findFirst({ where: { courseId, ...slot }, select: { id: true } });
        if (repeated) throw new UserError("Ese día y horario ya está cargado.");

        await prisma.schedule.create({ data: { courseId, ...slot } });
        refresh(courseId);
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo agregar el día. Probá de nuevo en un momento.", { action: "cursos.crear-horario", context: { courseId } }) };
    }
}

export async function removeDraftScheduleAction(courseId: string, scheduleId: string): Promise<Result> {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return { success: false, error: NO_ACCESS };

    try {
        await draftOf(courseId, auth.instituteId);
        await prisma.schedule.deleteMany({ where: { id: scheduleId, courseId } });
        refresh(courseId);
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo sacar el día. Probá de nuevo en un momento.", { action: "cursos.sacar-horario", context: { courseId } }) };
    }
}

/** «Usar los de 2026»: los días y horarios del curso del que viene. Sólo si no hay ninguno cargado. */
export async function copyPreviousSchedulesAction(courseId: string): Promise<Result> {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return { success: false, error: NO_ACCESS };

    try {
        const course = await draftOf(courseId, auth.instituteId);
        const [own, previous] = await Promise.all([
            prisma.schedule.count({ where: { courseId } }),
            course.previousCourseId
                ? prisma.schedule.findMany({
                    where: { courseId: course.previousCourseId },
                    select: { dayOfWeek: true, startTime: true, endTime: true },
                })
                : [],
        ]);
        if (own === 0 && previous.length > 0) {
            await prisma.schedule.createMany({ data: previous.map((s) => ({ ...s, courseId })) });
        }
        refresh(courseId);
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudieron copiar los días. Probá de nuevo en un momento.", { action: "cursos.copiar-horarios", context: { courseId } }) };
    }
}

export async function removeStudentFromDraftAction(courseId: string, enrollmentId: string): Promise<Result> {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return { success: false, error: NO_ACCESS };

    try {
        await draftOf(courseId, auth.instituteId);
        // Con el estado en el `where`: sólo borra la que nunca llegó a ser una
        // inscripción. No tiene cuotas ni clases, y se vuelve a sumar con un clic.
        await prisma.enrollment.deleteMany({ where: { id: enrollmentId, courseId, status: DRAFT } });
        refresh(courseId);
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo sacar al alumno. Probá de nuevo en un momento.", { action: "cursos.sacar-alumno", context: { courseId } }) };
    }
}

// ─── Publicar ────────────────────────────────────────────────────────────────

export interface PublishPreview {
    students: number;
    /** Si alguno tiene familia cargada en el campus. En un curso de adultos no hay. */
    hasFamilies: boolean;
    year: number;
    linked: number;
    issued: number;
    enrollmentPrice: number;
    /** Los que se quedan sin matrícula porque el curso no la cobra. */
    withoutFee: number;
    /** Si el curso ya empezó: la matrícula es deuda desde hoy, no un próximo pago. */
    started: boolean;
    /** El mes que se emite al publicar, si el curso ya se está dictando. */
    monthIssued: string | null;
    startLabel: string;
}

const PUBLISH_SELECT = {
    id: true,
    instituteId: true,
    level: true,
    teacherId: true,
    startDate: true,
    endDate: true,
    monthlyPrice: true,
    enrollmentPrice: true,
    _count: { select: { schedules: true } },
} satisfies Prisma.CourseSelect;

function requireComplete(course: Prisma.CourseGetPayload<{ select: typeof PUBLISH_SELECT }>) {
    const missing = missingToPublish({ ...course, scheduleCount: course._count.schedules });
    if (missing.length > 0) throw new UserError(`Para publicarlo falta: ${missingInWords(missing)}.`);
}

/** Lo que va a pasar, contado con la misma función que después lo hace. */
export async function previewPublishAction(courseId: string): Promise<Result<{ preview: PublishPreview }>> {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return { success: false, error: NO_ACCESS };

    try {
        await draftOf(courseId, auth.instituteId);
        const [course, enrollments] = await Promise.all([
            prisma.course.findUniqueOrThrow({ where: { id: courseId }, select: PUBLISH_SELECT }),
            prisma.enrollment.findMany({
                where: { courseId, status: DRAFT, student: { status: STUDENT_STATUS.ACTIVE } },
                select: {
                    id: true,
                    studentId: true,
                    customEnrollmentPrice: true,
                    student: { select: { _count: { select: { guardianLinks: true } } } },
                },
            }),
        ]);
        requireComplete(course);

        const plan = await planEnrollmentFees(prisma, course, enrollments);
        const period = instituteMonth();
        const startDate = course.startDate as Date;
        return {
            success: true,
            preview: {
                students: enrollments.length,
                hasFamilies: enrollments.some((e) => e.student._count.guardianLinks > 0),
                year: plan.year,
                linked: plan.link.length,
                issued: plan.issue.length,
                enrollmentPrice: course.enrollmentPrice,
                withoutFee: enrollments.length - plan.link.length - plan.issue.length,
                started: startDate <= instituteToday(),
                monthIssued: enrollments.length > 0 && courseRunsInMonth(course, period) ? getMonthName(period.month).toLowerCase() : null,
                startLabel: formatDate(startDate, "day", "numericFull"),
            },
        };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo preparar la publicación. Probá de nuevo en un momento.", { action: "cursos.preparar-publicacion", context: { courseId } }) };
    }
}

/**
 * Publica el borrador: el curso y sus alumnos pasan a activos, y recién ahí lo ven
 * la docente, los alumnos y las familias. No tiene vuelta atrás.
 *
 * Todo o nada, en una sola transacción. Lo primero es reclamar el curso con el
 * estado en el `where`: si dos personas aprietan a la vez, o es un doble clic, la
 * segunda encuentra que ya no es borrador y no emite nada.
 */
export async function publishCourseAction(courseId: string): Promise<Result> {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return { success: false, error: NO_ACCESS };

    try {
        await prisma.$transaction(async (tx) => {
            const claimed = await tx.course.updateMany({
                where: { id: courseId, instituteId: auth.instituteId, status: DRAFT },
                data: { status: "ACTIVE" },
            });
            if (claimed.count === 0) throw new UserError(ALREADY_PUBLISHED);

            const course = await tx.course.findUniqueOrThrow({ where: { id: courseId }, select: PUBLISH_SELECT });
            requireComplete(course);

            // El que se archivó mientras el curso era borrador no entra.
            await tx.enrollment.deleteMany({
                where: { courseId, status: DRAFT, student: { status: { not: STUDENT_STATUS.ACTIVE } } },
            });
            // La inscripción empieza hoy, no cuando se armó el borrador.
            await tx.enrollment.updateMany({
                where: { courseId, status: DRAFT },
                data: { status: "ACTIVE", enrolledAt: new Date() },
            });

            const enrollments = await tx.enrollment.findMany({
                where: { courseId, status: "ACTIVE" },
                select: { id: true, studentId: true, customEnrollmentPrice: true },
            });
            await chargeOnEnroll(tx, course, enrollments);
        }, { timeout: 20_000 });
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo publicar el curso. No se cambió nada: probá de nuevo en un momento.", { action: "cursos.publicar", context: { courseId } }) };
    }

    refresh(courseId);
    revalidatePath("/students");
    revalidatePath("/payments");
    revalidatePath("/guardian/payments");
    // Fuera del `try`: `redirect` avisa con una excepción propia, y no es una falla.
    redirect(`/courses/${courseId}?publicado=1`);
}

/** Descarta el borrador. No se borra (ARQ-05): sale de todas las pantallas. */
export async function discardDraftAction(courseId: string): Promise<Result> {
    const auth = await requireRole(INSTITUTE_ADMINS);
    if (!auth) return { success: false, error: NO_ACCESS };

    try {
        const course = await draftOf(courseId, auth.instituteId);
        await prisma.$transaction(async (tx) => {
            const { count } = await tx.course.updateMany({ where: { id: courseId, status: DRAFT }, data: { status: DISCARDED } });
            if (count === 0) throw new UserError(ALREADY_PUBLISHED);
            await tx.enrollment.updateMany({ where: { courseId, status: DRAFT }, data: { status: DISCARDED } });
        });
        if (course.previousCourseId) revalidatePath(`/courses/${course.previousCourseId}`);
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo descartar el borrador. Probá de nuevo en un momento.", { action: "cursos.descartar-borrador", context: { courseId } }) };
    }

    refresh(courseId);
    redirect("/courses?tab=drafts");
}
