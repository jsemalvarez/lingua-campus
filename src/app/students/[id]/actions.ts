"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { DEFAULT_PASSWORDS, isDefaultForStudent } from "@/lib/defaultPasswords";
import { requireRole } from "@/lib/authz";
import { invalidateResetTokens } from "@/lib/passwordReset";
import { reportError, uniqueViolationFields, userMessageFor } from "@/lib/errors/report";
import { repeatedStudentMessage, UserError } from "@/lib/errors/userError";

/** Ficha del alumno: los tres roles que ven "Estudiantes" en el menú. */
const STUDENT_EDITORS = ["ADMIN", "SECRETARY", "TEACHER"] as const;

/** Altas, bajas y credenciales: administración y secretaría. */
const STUDENT_ADMINS = ["ADMIN", "SECRETARY"] as const;

export async function editStudentAction(formData: FormData) {
    const user = await requireRole(STUDENT_EDITORS);
    if (!user) return { success: false, error: "Sin permisos" };

    const studentId = formData.get("studentId") as string;
    const name = formData.get("name") as string;
    const email = formData.get("email")?.toString().toLowerCase().trim();
    const phone = formData.get("phone") as string;
    const birthDateStr = formData.get("birthDate") as string;
    const dni = formData.get("dni") as string;
    const address = formData.get("address") as string;
    const schoolInfo = formData.get("schoolInfo") as string;
    const registeredLevel = formData.get("registeredLevel") as string;

    const guardian1Name = formData.get("guardian1Name") as string;
    const guardian1Relation = formData.get("guardian1Relation") as string;
    const guardian1Phone = formData.get("guardian1Phone") as string;
    const guardian1Email = formData.get("guardian1Email")?.toString().toLowerCase().trim();

    const guardian2Name = formData.get("guardian2Name") as string;
    const guardian2Relation = formData.get("guardian2Relation") as string;
    const guardian2Phone = formData.get("guardian2Phone") as string;
    const guardian2Email = formData.get("guardian2Email")?.toString().toLowerCase().trim();

    if (!studentId || !name) {
        return { success: false, error: "Faltan datos obligatorios (nombre)" };
    }

    try {
        // Validación de seguridad para que solo puedan actualizar estudiantes de su mismo instituto
        const student = await prisma.student.findUnique({
            where: { id: studentId }
        });

        if (!student || student.instituteId !== user.instituteId) {
            return { success: false, error: "Estudiante no encontrado o sin permisos" };
        }

        // Lógica de Sincronización de Email de Tutor
        // Si el email cambió, buscamos si hay una cuenta vinculada para actualizarla
        const updateGuardianEmail = async (oldEmail: string | null, newEmail: string | null) => {
            if (!newEmail || oldEmail === newEmail) return;
            const normalizedNewEmail = newEmail.toLowerCase().trim();
            const normalizedOldEmail = oldEmail?.toLowerCase().trim();

            if (!normalizedOldEmail) return;

            // Buscar el usuario vinculado que tenía el email anterior
            const link = await prisma.guardianStudentLink.findFirst({
                where: {
                    studentId: studentId,
                    guardian: { email: normalizedOldEmail }
                },
                include: { guardian: true }
            });

            if (link) {
                // Verificar que el nuevo email no esté en uso
                const conflict = await prisma.user.findUnique({ where: { email: normalizedNewEmail } });
                if (conflict) {
                    throw new UserError(`El email ${normalizedNewEmail} ya está en uso por otro usuario.`);
                }

                // Actualizar el usuario
                await prisma.user.update({
                    where: { id: link.guardianId },
                    data: { email: normalizedNewEmail }
                });
            }
        };

        if (guardian1Email !== student.guardian1Email) {
            await updateGuardianEmail(student.guardian1Email, guardian1Email ?? null);
        }
        if (guardian2Email !== student.guardian2Email) {
            await updateGuardianEmail(student.guardian2Email, guardian2Email ?? null);
        }

        await prisma.student.update({
            where: { id: studentId },
            data: {
                name,
                email: email || null,
                phone: phone || null,
                birthDate: birthDateStr ? new Date(birthDateStr) : null,
                dni: dni || null,
                address: address || null,
                schoolInfo: schoolInfo || null,
                registeredLevel: registeredLevel || null,
                guardian1Name: guardian1Name || null,
                guardian1Relation: guardian1Relation || null,
                guardian1Phone: guardian1Phone || null,
                guardian1Email: guardian1Email || null,
                guardian2Name: guardian2Name || null,
                guardian2Relation: guardian2Relation || null,
                guardian2Phone: guardian2Phone || null,
                guardian2Email: guardian2Email || null,
            }
        });

        revalidatePath(`/students/${studentId}`);
        revalidatePath("/students");
        return { success: true };
    } catch (err) {
        const repeated = uniqueViolationFields(err);
        if (repeated) return { success: false, error: repeatedStudentMessage(repeated) };
        return { success: false, error: await userMessageFor(err, "No se pudieron guardar los datos del alumno. Probá de nuevo en un momento.", { action: "alumnos.actualizar" }) };
    }
}

export async function resetStudentPassword(studentId: string, customPassword?: string) {
    const user = await requireRole(STUDENT_ADMINS);

    if (!user) {
        return { success: false, error: "Sin permisos" };
    }

    try {
        const student = await prisma.student.findUnique({
            where: { id: studentId }
        });

        if (!student || student.instituteId !== user.instituteId) {
            return { success: false, error: "Estudiante no encontrado o sin permisos" };
        }

        const newPassword = customPassword || student.dni || DEFAULT_PASSWORDS.STUDENT_RESET_FALLBACK;
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        await prisma.student.update({
            where: { id: studentId },
            data: {
                password: hashedPassword,
                hasDefaultPassword: isDefaultForStudent(newPassword, student.dni),
            }
        });

        // El instituto le restableció la contraseña, así que el enlace de
        // recuperación que estuviera en la bandeja del tutor deja de servir
        // (FEAT-05). Sin esto, un correo viejo sin usar pisa lo que se acaba de
        // escribir acá.
        await invalidateResetTokens("STUDENT", studentId);

        return { success: true, newPassword };
    } catch {
        return { success: false, error: "Error al restablecer la contraseña" };
    }
}

export async function softDeleteStudent(studentId: string) {
    const user = await requireRole(STUDENT_ADMINS);

    if (!user) {
        return { success: false, error: "Sin permisos para eliminar estudiantes" };
    }

    try {
        const student = await prisma.student.findUnique({
            where: { id: studentId },
            include: {
                enrollments: {
                    where: { status: "ACTIVE" }
                }
            }
        });

        if (!student || student.instituteId !== user.instituteId) {
            return { success: false, error: "Estudiante no encontrado o sin permisos" };
        }

        if (student.enrollments.length > 0) {
            return { success: false, error: "El alumno tiene inscripciones activas a cursos. Primero dalo de baja de la cursada antes de enviarlo a la papelera." };
        }

        await prisma.student.update({
            where: { id: studentId },
            data: { status: "DELETED" }
        });

        revalidatePath("/students");
        revalidatePath("/dashboard");
        return { success: true };
    } catch {
        return { success: false, error: "Error de base de datos al eliminar el estudiante" };
    }
}

export async function restoreStudentAction(studentId: string) {
    const user = await requireRole(STUDENT_ADMINS);

    if (!user) {
        return { success: false, error: "Sin permisos para restaurar estudiantes" };
    }

    try {
        const student = await prisma.student.findUnique({
            where: { id: studentId }
        });

        if (!student || student.instituteId !== user.instituteId) {
            return { success: false, error: "Estudiante no encontrado o sin permisos" };
        }

        await prisma.student.update({
            where: { id: studentId },
            data: { status: "ACTIVE" }
        });

        revalidatePath("/students");
        return { success: true };
    } catch {
        return { success: false, error: "Error de base de datos al restaurar el estudiante" };
    }
}

export async function hardDeleteStudentAction(studentId: string) {
    const user = await requireRole(STUDENT_ADMINS);

    if (!user) {
        return { success: false, error: "Sin permisos para eliminar permanentemente" };
    }

    try {
        const student = await prisma.student.findUnique({
            where: { id: studentId }
        });

        if (!student || student.instituteId !== user.instituteId) {
            return { success: false, error: "Estudiante no encontrado o sin permisos" };
        }

        // Transaction to delete relations
        //
        // Las cuotas van **antes** que las inscripciones. Al revés funcionaba sólo
        // porque la clave foránea era ON DELETE SET NULL y desvinculaba las cuotas
        // en el camino; desde la migración de FIN-23 es RESTRICT, y borrar una
        // inscripción con cuotas vivas aborta la transacción entera.
        //
        // Esta función además sigue rota para cualquier alumno con historial: no
        // borra los pagos (Payment → Fee es RESTRICT), ni los vínculos con tutores,
        // ni las sesiones de práctica. Ver ARQ-14, donde está la discusión de si
        // corresponde arreglarla o sacarla.
        await prisma.$transaction([
            prisma.attendance.deleteMany({ where: { studentId } }),
            prisma.grade.deleteMany({ where: { studentId } }),
            prisma.fee.deleteMany({ where: { studentId } }),
            prisma.enrollment.deleteMany({ where: { studentId } }),
            prisma.student.delete({ where: { id: studentId } })
        ]);

        revalidatePath("/students");
        return { success: true };
    } catch {
        return { success: false, error: "Error al purgar los datos del estudiante" };
    }
}

export async function changeStudentCourseAction(enrollmentId: string, newCourseId: string) {
    const user = await requireRole(STUDENT_ADMINS);

    if (!user) {
        return { success: false, error: "Solo administradores pueden cambiar el curso" };
    }

    try {
        // Verificar que la inscripción existe y pertenece al instituto
        const enrollment = await prisma.enrollment.findUnique({
            where: { id: enrollmentId },
            include: { student: true }
        });

        if (!enrollment || enrollment.student.instituteId !== user.instituteId) {
            return { success: false, error: "Inscripción no encontrada o sin permisos" };
        }

        // Se cambia de curso al que está cursando. Mover una inscripción
        // finalizada mudaría el año entero —cuotas incluidas— al curso nuevo
        // (FIN-37); la pantalla ya no lo ofrece, y esto cubre a la que quedó abierta.
        if (enrollment.status !== "ACTIVE") {
            return { success: false, error: "Ese curso ya terminó para este alumno. Para que vuelva a cursar, inscribilo en el curso nuevo." };
        }

        // Verificar que el nuevo curso existe y pertenece al instituto
        const newCourse = await prisma.course.findUnique({
            where: { id: newCourseId }
        });

        if (!newCourse || newCourse.instituteId !== user.instituteId) {
            return { success: false, error: "El curso de destino no existe o no pertenece a tu instituto" };
        }

        if (newCourse.status !== "ACTIVE") {
            return { success: false, error: "Ese curso ya está finalizado. Elegí uno que se esté dictando." };
        }

        // Actualizar la inscripción
        await prisma.enrollment.update({
            where: { id: enrollmentId },
            data: { courseId: newCourseId }
        });

        revalidatePath(`/students/${enrollment.studentId}`);
        revalidatePath("/courses");
        return { success: true };
    } catch (e: any) {
        await reportError(e, { action: "alumnos.cambiar-curso" });
        return { success: false, error: "Error al cambiar el curso del estudiante" };
    }
}

export async function createGuardianAccount(studentId: string, guardianName: string, relation: string, email: string) {
    // Mezclaba `role` y `roles` con un OR: alcanzaba con que *cualquiera* de las
    // dos fuentes dijera ADMIN. Como todo tutor tenía `role = ADMIN` por el
    // default del schema, un tutor podía crear cuentas de tutor.
    const user = await requireRole(STUDENT_ADMINS);

    if (!user) {
        return { success: false, error: "Sin permisos" };
    }

    if (!email || !studentId) {
        return { success: false, error: "Email y Estudiante son obligatorios" };
    }

    try {
        const normalizedEmail = email.toLowerCase().trim();
        const defaultPassword = DEFAULT_PASSWORDS.GUARDIAN_NEW;
        const hashedPassword = await bcrypt.hash(defaultPassword, 10);

        // 1. Buscar si ya existe el usuario
        const existingUser = await prisma.user.findUnique({
            where: { email: normalizedEmail }
        });

        let targetUserId = "";

        if (existingUser) {
            targetUserId = existingUser.id;
            // 2. Si existe, asegurar que tenga el rol GUARDIAN
            if (!existingUser.roles.includes("GUARDIAN")) {
                await prisma.user.update({
                    where: { id: existingUser.id },
                    data: {
                        roles: {
                            set: [...existingUser.roles, "GUARDIAN"]
                        }
                    }
                });
            }
        } else {
            // 3. Si no existe, crear el usuario
            const newUser = await prisma.user.create({
                data: {
                    email: normalizedEmail,
                    name: guardianName,
                    password: hashedPassword,
                    hasDefaultPassword: true,
                    roles: ["GUARDIAN"],
                    instituteId: user.instituteId,
                    status: "ACTIVE"
                }
            });
            targetUserId = newUser.id;
        }

        // 4. Crear el vínculo Guardian-Student si no existe
        await prisma.guardianStudentLink.upsert({
            where: {
                guardianId_studentId: {
                    guardianId: targetUserId,
                    studentId: studentId
                }
            },
            create: {
                guardianId: targetUserId,
                studentId: studentId,
                relation: relation
            },
            update: {
                relation: relation
            }
        });

        // 5. Sincronizar los campos del Student con los datos del User si estaban vacíos.
        //    Esto garantiza que la ficha del alumno siempre muestre al tutor incluso si
        //    la cuenta se creó antes de que se completaran los datos del Student.
        const studentRecord = await prisma.student.findUnique({ where: { id: studentId } });
        if (studentRecord) {
            const isGuardian1 = studentRecord.guardian1Email?.toLowerCase().trim() === normalizedEmail;
            const isGuardian2 = studentRecord.guardian2Email?.toLowerCase().trim() === normalizedEmail;

            if (isGuardian1 && !studentRecord.guardian1Name && guardianName) {
                await prisma.student.update({
                    where: { id: studentId },
                    data: { guardian1Name: guardianName, guardian1Relation: relation || studentRecord.guardian1Relation }
                });
            } else if (isGuardian2 && !studentRecord.guardian2Name && guardianName) {
                await prisma.student.update({
                    where: { id: studentId },
                    data: { guardian2Name: guardianName, guardian2Relation: relation || studentRecord.guardian2Relation }
                });
            } else if (!isGuardian1 && !isGuardian2) {
                // No hay email cargado en ningún slot — asignar al primer slot vacío
                if (!studentRecord.guardian1Email) {
                    await prisma.student.update({
                        where: { id: studentId },
                        data: {
                            guardian1Name: guardianName || studentRecord.guardian1Name,
                            guardian1Email: normalizedEmail,
                            guardian1Relation: relation || studentRecord.guardian1Relation
                        }
                    });
                } else if (!studentRecord.guardian2Email) {
                    await prisma.student.update({
                        where: { id: studentId },
                        data: {
                            guardian2Name: guardianName || studentRecord.guardian2Name,
                            guardian2Email: normalizedEmail,
                            guardian2Relation: relation || studentRecord.guardian2Relation
                        }
                    });
                }
            }
        }

        revalidatePath(`/students/${studentId}`);
        return { success: true };
    } catch (error: any) {
        await reportError(error, { action: "tutores.crear-cuenta" });
        return { success: false, error: "Error al crear la cuenta del tutor" };
    }
}


export async function generateDataCompletionToken(studentId: string) {
    const user = await requireRole(STUDENT_ADMINS);

    if (!user) {
        return { success: false, error: "Sin permisos" };
    }

    try {
        const student = await prisma.student.findUnique({
            where: { id: studentId }
        });

        if (!student || student.instituteId !== user.instituteId) {
            return { success: false, error: "Estudiante no encontrado" };
        }

        const token = await prisma.studentDataToken.create({
            data: {
                studentId,
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
            }
        });

        return { success: true, token: token.token };
    } catch (error) {
        await reportError(error, { action: "alumnos.generar-enlace-perfil" });
        return { success: false, error: "Error al generar el token" };
    }
}
