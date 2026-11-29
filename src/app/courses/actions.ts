"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { INSTITUTE_STAFF, requireRole } from "@/lib/authz";
import { syncFinalExamLesson } from "@/lib/feeDue";
import { dayFromKey, dayKey, instituteMonth } from "@/lib/dates";
import { userMessageFor } from "@/lib/errors/report";
import { monthlyFeesToIssue } from "@/lib/monthlyFees";

// Función auxiliar para obtener el usuario autenticado y su instituto
async function getAuthAndInstitute() {
    const auth = await requireRole(INSTITUTE_STAFF);
    if (!auth) return null;
    return { id: auth.userId, instituteId: auth.instituteId, activeRole: auth.activeRole };
}

const START_DATE_REQUIRED = "La fecha de inicio es obligatoria: es la que dice de qué año es el curso";

/**
 * La fecha de inicio es la que le da año al curso. Sin ella, el curso toma el
 * año de hoy y cambia solo el 1 de enero, y la generación de matrículas del año
 * siguiente no lo ve. La pantalla la pide; el servidor no la deja pasar vacía ni
 * mal formada. Ver FIN-28.
 */
function parseStartDate(value: FormDataEntryValue | null): Date | null {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const day = dayFromKey(value);
    // Un 31 de febrero no da error: corre al 3 de marzo. Ida y vuelta, o no es un día.
    return !isNaN(day.getTime()) && dayKey(day) === value ? day : null;
}

export async function createCourseAction(formData: FormData) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado o sin instituto asignado" };

    const name = formData.get("name") as string;
    const level = formData.get("level") as string;
    const color = formData.get("color") as string;
    const teacherId = formData.get("teacherId") as string;
    const classroomId = formData.get("classroomId") as string;
    const startDate = parseStartDate(formData.get("startDate"));
    const endDateStr = formData.get("endDate") as string;
    const monthlyPriceStr = formData.get("monthlyPrice") as string;
    const enrollmentPriceStr = formData.get("enrollmentPrice") as string;
    const examPriceStr = formData.get("examPrice") as string;
    const examDateStr = formData.get("examDate") as string;

    if (!name) {
        return { success: false, error: "El nombre del curso es obligatorio" };
    }
    if (!startDate) return { success: false, error: START_DATE_REQUIRED };

    try {
        await prisma.course.create({
            data: {
                name: name.trim(),
                level: level ? level.trim() : null,
                color: color || "#3b82f6",
                teacherId: teacherId || null,
                classroomId: classroomId || null,
                startDate,
                endDate: endDateStr ? new Date(endDateStr) : null,
                instituteId: user.instituteId as string,
                monthlyPrice: parseFloat(monthlyPriceStr) || 0,
                enrollmentPrice: parseFloat(enrollmentPriceStr) || 0,
                examPrice: parseFloat(examPriceStr) || 0,
                examDate: examDateStr ? new Date(examDateStr) : null,
            }
        });

        revalidatePath("/courses");
        return { success: true };
    } catch (e) {
        return { success: false, error: await userMessageFor(e, "No se pudo crear el curso. Probá de nuevo en un momento.", { action: "cursos.crear" }) };
    }
}

export async function deleteCourseAction(id: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    try {
        // Verificar que el curso pertenece al instituto del usuario actual
        const course = await prisma.course.findUnique({ where: { id } });
        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "Curso no encontrado o no pertenece a tu instituto" };
        }

        await prisma.course.delete({ where: { id } });

        revalidatePath("/courses");
        return { success: true };
    } catch (e: any) {
        return { success: false, error: "No se puede eliminar el curso. Revisa que no tenga alumnos inscriptos." };
    }
}

export async function addCourseScheduleAction(formData: FormData) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    const courseId = formData.get("courseId") as string;
    const dayOfWeekStr = formData.get("dayOfWeek") as string;
    const startTime = formData.get("startTime") as string;
    const endTime = formData.get("endTime") as string;

    if (!courseId || !dayOfWeekStr || !startTime || !endTime) {
        return { success: false, error: "Todos los campos de horario son requeridos" };
    }

    const dayOfWeek = parseInt(dayOfWeekStr);
    if (isNaN(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
        return { success: false, error: "Día de la semana inválido" };
    }

    try {
        const course = await prisma.course.findUnique({ where: { id: courseId } });
        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "Curso no encontrado o sin acceso" };
        }

        await prisma.schedule.create({
            data: {
                courseId,
                dayOfWeek,
                startTime,
                endTime
            }
        });

        revalidatePath(`/courses/${courseId}`);
        revalidatePath(`/courses`);
        return { success: true };
    } catch (e: any) {
        return { success: false, error: "Error al agregar horario" };
    }
}

export async function removeCourseScheduleAction(scheduleId: string, courseId: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };

    try {
        const course = await prisma.course.findUnique({ where: { id: courseId } });
        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "No autorizado para modificar este curso" };
        }

        await prisma.schedule.delete({ where: { id: scheduleId } });

        revalidatePath(`/courses/${courseId}`);
        revalidatePath(`/courses`);
        return { success: true };
    } catch (e: any) {
        return { success: false, error: "Error al eliminar horario" };
    }
}

export async function updateCourseTeacherAction(courseId: string, teacherId: string | null) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };
    if (user.activeRole !== "ADMIN" && user.activeRole !== "SECRETARY") return { success: false, error: "Solo personal administrativo puede cambiar el profesor" };

    try {
        const course = await prisma.course.findUnique({ where: { id: courseId } });
        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "Curso no encontrado o no pertenece a tu instituto" };
        }

        // Verify teacher belongs to the same institute (if not clearing)
        if (teacherId) {
            const teacher = await prisma.user.findUnique({ where: { id: teacherId } });
            if (!teacher || teacher.instituteId !== user.instituteId || !teacher.roles.includes("TEACHER")) {
                return { success: false, error: "Profesor no válido" };
            }
        }

        await prisma.course.update({
            where: { id: courseId },
            data: { teacherId: teacherId || null }
        });

        revalidatePath(`/courses/${courseId}`);
        revalidatePath("/courses");
        return { success: true };
    } catch (e: any) {
        return { success: false, error: "Error al actualizar el profesor del curso" };
    }
}

export async function updateCourseAction(formData: FormData) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };
    if (user.activeRole !== "ADMIN" && user.activeRole !== "SECRETARY") return { success: false, error: "Solo personal administrativo puede editar el curso" };

    const courseId = formData.get("id") as string;
    const name = formData.get("name") as string;
    const level = formData.get("level") as string;
    const color = formData.get("color") as string;
    const classroomId = formData.get("classroomId") as string;
    const teacherId = formData.get("teacherId") as string;
    const startDate = parseStartDate(formData.get("startDate"));
    const endDateStr = formData.get("endDate") as string;
    const monthlyPriceStr = formData.get("monthlyPrice") as string;
    const enrollmentPriceStr = formData.get("enrollmentPrice") as string;
    const examPriceStr = formData.get("examPrice") as string;
    const examDateStr = formData.get("examDate") as string;

    if (!courseId) return { success: false, error: "ID de curso no proporcionado" };
    if (!name?.trim()) {
        return { success: false, error: "El nombre del curso es obligatorio" };
    }
    if (!startDate) return { success: false, error: START_DATE_REQUIRED };

    try {
        const course = await prisma.course.findUnique({ where: { id: courseId } });
        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "Curso no encontrado o no pertenece a tu instituto" };
        }

        const examDate = examDateStr ? new Date(examDateStr) : null;

        await prisma.$transaction(async (tx) => {
            await tx.course.update({
                where: { id: courseId },
                data: {
                    name: name.trim(),
                    level: level?.trim() || null,
                    color: color || "#3b82f6",
                    classroomId: classroomId || null,
                    teacherId: teacherId || null,
                    startDate,
                    endDate: endDateStr ? new Date(endDateStr) : null,
                    monthlyPrice: parseFloat(monthlyPriceStr) || 0,
                    enrollmentPrice: parseFloat(enrollmentPriceStr) || 0,
                    examPrice: parseFloat(examPriceStr) || 0,
                    examDate,
                }
            });

            // Si el curso ya tiene alumnos que rinden, la clase del examen final
            // sigue a la fecha: se crea al cargarla por primera vez y se mueve si
            // cambia. Sin alumnos que rindan no hay examen que poner en el libro.
            const takingExam = await tx.enrollment.count({
                where: { courseId, status: "ACTIVE", takesExam: true }
            });
            if (takingExam > 0) {
                await syncFinalExamLesson(tx, courseId, examDate);
            }
        });

        revalidatePath(`/courses/${courseId}`);
        revalidatePath("/courses");
        // El vencimiento del derecho de examen sale de esta fecha.
        revalidatePath("/guardian/payments");
        revalidatePath("/payments");
        return { success: true };
    } catch (e: any) {
        return { success: false, error: "Error al actualizar el curso" };
    }
}

export async function removeStudentFromCourseAction(enrollmentId: string, courseId: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };
    if (user.activeRole !== "ADMIN" && user.activeRole !== "SECRETARY") return { success: false, error: "Solo personal administrativo puede desinscribir alumnos" };

    try {
        const course = await prisma.course.findUnique({ where: { id: courseId } });
        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "Curso no encontrado o sin acceso" };
        }

        // Borrado físico, y sólo para lo que dice el comentario original: deshacer
        // un error de carga. Una inscripción con cuotas emitidas **no se borra**.
        //
        // Antes se borraba siempre, y como la clave foránea era ON DELETE SET NULL,
        // eso le sacaba el curso a todas las cuotas del alumno —las pagas incluidas—
        // sin avisar. Es como se generaron las cuotas duplicadas que reportó el
        // instituto: se soltaban acá y el generador volvía a emitirlas (FIN-23, y su
        // consecuencia, FIN-22).
        //
        // El corte es **el pago, no la cuota**. Inscribir emite la matrícula en el
        // mismo acto —27 de los 31 cursos tienen matrícula mayor a cero—, así que
        // exigir "ninguna cuota" dejaba sin salida al error de carga: la inscripción
        // nacía imposible de deshacer. Con plata cobrada de por medio, en cambio, no
        // hay error de carga que valga: eso se marca, no se borra.
        //
        // El criterio de "sin pagos" se pregunta por filas de `Payment` y no por
        // `paidAmount`, que es el mismo de FIN-06 y `deleteFeeAction`, y además el
        // único que evita chocar contra `Payment_feeId_fkey`, que es RESTRICT: un
        // pago anulado deja la cuota en cero pero la fila sigue ahí.
        const feesWithPayments = await prisma.fee.count({
            where: { enrollmentId, payments: { some: {} } }
        });

        if (feesWithPayments > 0) {
            return {
                success: false,
                error: "Esta inscripción tiene cuotas con pagos registrados, así que no se puede eliminar sin perderlos. Si el alumno dejó el curso, marcá la inscripción como incompleta. Si pasa a otro curso, usá «Cambiar curso», al lado: se lleva las cuotas con él."
            };
        }

        // Las cuotas se borran junto con la inscripción y en la misma transacción.
        // Van primero por el RESTRICT de FIN-23, igual que en `hardDeleteStudentAction`.
        await prisma.$transaction([
            prisma.fee.deleteMany({ where: { enrollmentId } }),
            prisma.enrollment.delete({ where: { id: enrollmentId } })
        ]);

        revalidatePath(`/courses/${courseId}`);
        revalidatePath("/courses");
        revalidatePath("/students");
        return { success: true };
    } catch (e: any) {
        return { success: false, error: "Error al eliminar la inscripción" };
    }
}

export async function markEnrollmentIncompleteAction(enrollmentId: string, courseId: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };
    if (user.activeRole !== "ADMIN" && user.activeRole !== "SECRETARY") return { success: false, error: "Solo personal administrativo puede modificar inscripciones" };

    try {
        const course = await prisma.course.findUnique({ where: { id: courseId } });
        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "Curso no encontrado o sin acceso" };
        }

        await prisma.enrollment.update({
            where: { id: enrollmentId },
            data: { status: "INCOMPLETE" }
        });

        revalidatePath(`/courses/${courseId}`);
        revalidatePath("/students");
        return { success: true };
    } catch (e: any) {
        return { success: false, error: "Error al marcar como incompleto" };
    }
}

export async function finishCourseAction(courseId: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };
    if (user.activeRole !== "ADMIN" && user.activeRole !== "SECRETARY") return { success: false, error: "Solo personal administrativo puede finalizar cursos" };

    try {
        const course = await prisma.course.findUnique({ where: { id: courseId } });
        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "Curso no encontrado o sin acceso" };
        }

        // 1. Mark the course as FINISHED
        // 2. Mark all currently ACTIVE enrollments as FINISHED
        await prisma.$transaction([
            prisma.course.update({
                where: { id: courseId },
                data: { status: "FINISHED" }
            }),
            prisma.enrollment.updateMany({
                where: { courseId: courseId, status: "ACTIVE" },
                data: { status: "FINISHED" }
            })
        ]);

        revalidatePath(`/courses/${courseId}`);
        revalidatePath("/courses");
        revalidatePath("/students");
        return { success: true };
    } catch (e: any) {
        return { success: false, error: "Error al finalizar el curso" };
    }
}

/**
 * Deshace «Finalizar curso» (FIN-37): el curso y sus inscripciones finalizadas
 * vuelven a activas. Es exacto porque `finishCourseAction` es lo único que pone
 * `FINISHED` a una inscripción; las que dejaron el curso (`INCOMPLETE`) siguen
 * como estaban.
 *
 * Mientras estuvo cerrado pudo correr el generador del mes, que no le emite a
 * un curso finalizado: la cuota del mes en curso se emite acá, con la misma
 * regla que el alta de una inscripción (FIN-29). Lo que ya existe o el
 * instituto borró a mano no se toca. Sólo Dirección.
 */
export async function reopenCourseAction(courseId: string) {
    const user = await getAuthAndInstitute();
    if (!user) return { success: false, error: "No autorizado" };
    if (user.activeRole !== "ADMIN") return { success: false, error: "Sólo Dirección puede reabrir un curso" };

    try {
        const course = await prisma.course.findUnique({ where: { id: courseId } });
        if (!course || course.instituteId !== user.instituteId) {
            return { success: false, error: "Curso no encontrado o sin acceso" };
        }
        if (course.status !== "FINISHED") {
            return { success: false, error: "El curso no está finalizado" };
        }

        const period = instituteMonth();
        await prisma.$transaction(async (tx) => {
            await tx.course.update({
                where: { id: courseId },
                data: { status: "ACTIVE" }
            });
            await tx.enrollment.updateMany({
                where: { courseId, status: "FINISHED" },
                data: { status: "ACTIVE" }
            });

            const { fees } = await monthlyFeesToIssue(tx, {
                instituteId: user.instituteId as string,
                month: period.month,
                year: period.year,
                courseId
            });
            if (fees.length > 0) {
                await tx.fee.createMany({ data: fees, skipDuplicates: true });
            }
        });

        revalidatePath(`/courses/${courseId}`);
        revalidatePath("/courses");
        revalidatePath("/students");
        revalidatePath("/payments");
        return { success: true };
    } catch (e: any) {
        return { success: false, error: await userMessageFor(e, "No se pudo reabrir el curso. Probá de nuevo en un momento.", { action: "cursos.reabrir" }) };
    }
}
