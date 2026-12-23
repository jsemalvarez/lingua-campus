import { NextRequest, NextResponse } from "next/server";
import { NOT_DELETED } from "@/lib/studentStatus";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { PUBLISHED_COURSE_STATUSES } from "@/lib/courseDraft";
import { INSTITUTE_STAFF, requireRole } from "@/lib/authz";
import {
    reportContentHash,
    resolveSigners,
    templateRequiresSignature
} from "@/lib/reports/signatures";
import { reportError, userMessageFor } from "@/lib/errors/report";
import { COURSE_MEMBER_STATUSES } from "@/lib/enrollmentStatus";
import { familyCourseName } from "@/lib/courseLabel";

export async function PATCH(
    req: NextRequest,
    { params }: { params: Promise<{ id: string; templateId: string }> }
) {
    try {
        const { id: courseId, templateId } = await params;
        const user = await requireRole(INSTITUTE_STAFF);
        if (!user) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const course = await prisma.course.findFirst({
            // El borrador no tiene boletines todavía (FEAT-40).
            where: { id: courseId, status: { in: [...PUBLISHED_COURSE_STATUSES] } },
            select: { id: true, name: true, level: true, instituteId: true, teacherId: true }
        });

        if (!course || course.instituteId !== user.instituteId) {
            return NextResponse.json({ error: "Course not found" }, { status: 404 });
        }

        // Both ADMIN/SECRETARY AND the teacher of the course can publish reports (user request)
        const isAdminOrSecretary = user.activeRole === "ADMIN" || user.activeRole === "SECRETARY";
        const isAuthorized = isAdminOrSecretary || user.userId === course.teacherId;

        if (!isAuthorized) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const body = await req.json();
        const { year, periodIndex, publishedAt } = body;

        if (year === undefined || periodIndex === undefined) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const template = await prisma.reportTemplate.findFirst({
            where: { id: templateId, instituteId: user.instituteId },
            select: { specialFields: true, periodLabels: true }
        });

        if (!template) {
            return NextResponse.json({ error: "Template not found" }, { status: 404 });
        }

        // Los mismos que la planilla: también los del curso ya finalizado (FIN-37).
        const enrollments = await prisma.enrollment.findMany({
            where: { courseId, status: { in: [...COURSE_MEMBER_STATUSES] }, student: NOT_DELETED },
            select: { studentId: true }
        });

        const studentIds = enrollments.map(e => e.studentId);
        const pubDate = publishedAt ? new Date(publishedAt) : null;

        // Despublicar un informe que ya tiene firmas lo saca de la vista de las
        // familias que lo confirmaron, así que queda para el ADMIN (FEAT-09).
        // Las firmas no se borran: si vuelve a publicarse sin cambios, el hash
        // sigue coincidiendo y valen igual.
        if (!pubDate && user.activeRole !== "ADMIN") {
            const firmados = await prisma.signature.count({
                where: {
                    report: { courseId, templateId, year, periodIndex }
                }
            });

            if (firmados > 0) {
                return NextResponse.json(
                    {
                        error:
                            "Este informe ya tiene firmas. Sólo un administrador puede despublicarlo."
                    },
                    { status: 403 }
                );
            }
        }

        // Needed to resolve who has to sign each report (FEAT-09)
        const students = await prisma.student.findMany({
            where: { id: { in: studentIds } },
            select: {
                id: true,
                birthDate: true,
                guardianLinks: { select: { guardianId: true } }
            }
        });
        const studentsById = new Map(students.map(s => [s.id, s]));
        const needsSignature = templateRequiresSignature(template.specialFields);

        // Quiénes ya estaban publicados antes de esta llamada. Sirve para avisar
        // sólo a las familias que todavía no se enteraron: despublicar y volver a
        // publicar no tiene que mandarle la novedad de nuevo a todo el curso.
        const previouslyPublished = new Set(
            (await prisma.studentReport.findMany({
                where: { courseId, year, periodIndex, templateId, publishedAt: { not: null } },
                select: { studentId: true }
            })).map(r => r.studentId)
        );

        // Guarantee report existence and update publishedAt. No bucle por alumno
        // dentro de una `$transaction` interactiva: con cursos grandes esa cuenta
        // de sentencias no entraba en los 5 segundos que Prisma le da a una
        // transacción interactiva contra la base remota, y se caía con
        // "Transaction already closed" (BUG-23). `publishedAt` es el mismo valor
        // para toda la tanda, así que un `updateMany` alcanza para los que ya
        // tenían fila; `createMany` para los que no.
        const existingReports = await prisma.studentReport.findMany({
            where: { courseId, year, periodIndex, templateId, studentId: { in: studentIds } },
            select: { id: true, studentId: true }
        });
        const existingStudentIds = new Set(existingReports.map(r => r.studentId));
        const missingStudentIds = studentIds.filter(id => !existingStudentIds.has(id));

        const reportWrites: Prisma.PrismaPromise<unknown>[] = [];
        if (existingReports.length > 0) {
            reportWrites.push(
                prisma.studentReport.updateMany({
                    where: { id: { in: existingReports.map(r => r.id) } },
                    data: { publishedAt: pubDate }
                })
            );
        }
        if (missingStudentIds.length > 0) {
            reportWrites.push(
                prisma.studentReport.createMany({
                    data: missingStudentIds.map(studentId => ({
                        studentId,
                        courseId,
                        year,
                        periodIndex,
                        templateId,
                        publishedAt: pubDate
                    }))
                })
            );
        }
        if (reportWrites.length > 0) {
            await prisma.$transaction(reportWrites);
        }

        const reports = await prisma.studentReport.findMany({
            where: { courseId, year, periodIndex, templateId, studentId: { in: studentIds } },
            select: { id: true, studentId: true, teacherComments: true }
        });

        // Freeze who has to sign, and snapshot what they are signing.
        // Only on publish, and only for reports that were not frozen before:
        // re-publishing must not re-resolve signers, or a student turning 20
        // in August would change the signer of the report signed in March.
        //
        // A report with zero signer rows is BOTH "sin firmante" and "not
        // frozen yet", and that is deliberate: with no signers there are no
        // signatures to protect, so re-resolving is safe. It also self-heals
        // the common case — the student had no guardian loaded at publish
        // time, someone loads one, and re-publishing makes the report
        // signable. Do not "fix" this with an explicit frozen flag without
        // replacing that recovery path.
        // The hash is written on every publish, even when the template does
        // not ask for a signature: it describes content, not policy. That
        // makes `contentHash != null` mean "published by a version that knows
        // about signatures", which is how the institute screen tells apart a
        // report with nobody to sign it from one published before all this
        // existed — the whole first term, for instance.
        //
        // Below is two bulk statements, not a loop: each report's hash is
        // different, so that write is a parametrized `UPDATE ... FROM (VALUES
        // ...)` (same pattern as `saveLessonAttendanceAction`), and the signer
        // rows go in one `createMany`. Each is idempotent on its own — a
        // failure between them self-heals on the next publish, same as before.
        if (pubDate && reports.length > 0) {
            const reportIds = reports.map(r => r.id);

            const [alreadyFrozenRows, entries] = await Promise.all([
                prisma.reportSigner.findMany({
                    where: { reportId: { in: reportIds } },
                    select: { reportId: true },
                    distinct: ["reportId"]
                }),
                prisma.reportEntry.findMany({
                    where: { reportId: { in: reportIds } },
                    select: { reportId: true, categoryId: true, value: true }
                })
            ]);
            const alreadyFrozen = new Set(alreadyFrozenRows.map(s => s.reportId));
            const entriesByReport = new Map<string, typeof entries>();
            for (const entry of entries) {
                const list = entriesByReport.get(entry.reportId) ?? [];
                list.push(entry);
                entriesByReport.set(entry.reportId, list);
            }

            const hashValues = Prisma.join(
                reports.map(rep => Prisma.sql`(
                    ${rep.id}::text,
                    ${reportContentHash({
                        teacherComments: rep.teacherComments,
                        entries: entriesByReport.get(rep.id) ?? []
                    })}::text
                )`)
            );

            const signerRows: { reportId: string; userId: string | null; studentId: string | null }[] = [];
            for (const rep of reports) {
                if (!needsSignature || alreadyFrozen.has(rep.id)) continue;

                const student = studentsById.get(rep.studentId);
                if (!student) continue;

                // An empty list is a valid outcome: the student has no guardian
                // loaded, so nobody can sign. That is the "sin firmante" state.
                signerRows.push(
                    ...resolveSigners({
                        studentId: rep.studentId,
                        birthDate: student.birthDate,
                        guardianIds: student.guardianLinks.map(l => l.guardianId),
                        publishedAt: pubDate
                    }).map(signer => ({ reportId: rep.id, ...signer }))
                );
            }

            const freezeWrites: Prisma.PrismaPromise<unknown>[] = [
                prisma.$executeRaw`
                    UPDATE "StudentReport" sr
                       SET "contentHash" = v."contentHash"
                      FROM (VALUES ${hashValues}) AS v("id", "contentHash")
                     WHERE sr."id" = v."id"
                `
            ];
            if (signerRows.length > 0) {
                freezeWrites.push(prisma.reportSigner.createMany({ data: signerRows }));
            }
            await prisma.$transaction(freezeWrites);
        }

        const updated = reports;

        // Aviso de publicación al alumno y a sus tutores (FEAT-09).
        //
        // Sólo para publicaciones efectivas: una programada a futuro todavía no
        // se ve, así que avisarla seria mentir. Esas quedan sin aviso hasta que
        // exista algo que corra en la fecha programada.
        if (pubDate && pubDate <= new Date()) {
            const recienPublicados = studentIds.filter(id => !previouslyPublished.has(id));

            if (recienPublicados.length > 0) {
                try {
                    const { createNotificationForStudents, createNotificationForUsers } =
                        await import("@/lib/notifications");

                    const periodLabel =
                        (template.periodLabels as string[])[periodIndex] ??
                        `Período ${periodIndex + 1}`;
                    const title = "Se publicaron las notas del informe";
                    // Va al alumno y a sus tutores: el curso, por su nivel.
                    const body = `Ya podés ver el ${periodLabel} de ${familyCourseName(course)}.`;

                    await createNotificationForStudents({
                        instituteId: user.instituteId,
                        studentIds: recienPublicados,
                        type: "REPORT_PUBLISHED",
                        title,
                        body,
                        link: "/academics"
                    });

                    const guardianIds = [
                        ...new Set(
                            recienPublicados.flatMap(
                                id => studentsById.get(id)?.guardianLinks.map(l => l.guardianId) ?? []
                            )
                        )
                    ];

                    await createNotificationForUsers({
                        instituteId: user.instituteId,
                        userIds: guardianIds,
                        type: "REPORT_PUBLISHED",
                        title,
                        body: needsSignature
                            ? `${body} Al final del informe podés confirmar con tu firma.`
                            : body,
                        link: "/guardian/academics"
                    });
                } catch (notifErr) {
                    // El aviso no puede tumbar una publicación que ya se hizo.
                    await reportError(notifErr, { action: "informes.avisar-publicacion", shownToUser: false });
                }
            }
        }

        return NextResponse.json({ success: true, count: updated.length, publishedAt: pubDate });

    } catch (error: any) {
        return NextResponse.json(
            { error: await userMessageFor(error, "No se pudo publicar el informe. Probá de nuevo en un momento.", { action: "informes.publicar" }) },
            { status: 500 }
        );
    }
}
