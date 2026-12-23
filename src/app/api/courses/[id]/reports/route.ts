import { NextRequest, NextResponse } from "next/server";
import { NOT_DELETED } from "@/lib/studentStatus";
import prisma from "@/lib/prisma";
import { PUBLISHED_COURSE_STATUSES } from "@/lib/courseDraft";
import { instituteMonth } from "@/lib/dates";
import { INSTITUTE_ADMINS, INSTITUTE_STAFF, requireRole } from "@/lib/authz";
import { userMessageFor } from "@/lib/errors/report";
import { COURSE_MEMBER_STATUSES } from "@/lib/enrollmentStatus";

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id: courseId } = await params;

        const user = await requireRole(INSTITUTE_STAFF);
        if (!user) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const course = await prisma.course.findFirst({
            // El borrador no tiene boletines todavía (FEAT-40).
            where: { id: courseId, status: { in: [...PUBLISHED_COURSE_STATUSES] } },
            select: { id: true, instituteId: true, teacherId: true }
        });

        if (!course || course.instituteId !== user.instituteId) {
            return NextResponse.json({ error: "Course not found" }, { status: 404 });
        }

        const isAdminOrSecretary = user.activeRole === "ADMIN" || user.activeRole === "SECRETARY";
        const isAuthorizedGet = isAdminOrSecretary || user.userId === course.teacherId;

        if (!isAuthorizedGet) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const searchParams = req.nextUrl.searchParams;
        const year = searchParams.get("year") 
            ? parseInt(searchParams.get("year")!) 
            : instituteMonth().year;

        // Los que cursaron, como la planilla: el curso finalizado no queda en 0 (FIN-37).
        const totalStudents = await prisma.enrollment.count({
            where: { courseId, status: { in: [...COURSE_MEMBER_STATUSES] }, student: NOT_DELETED }
        });

        // Find linked report templates
        const linkedTemplates = await prisma.courseReportTemplate.findMany({
            where: { courseId, isActive: true },
            include: {
                template: {
                    include: {
                        categories: { orderBy: { order: "asc" } }
                    }
                }
            }
        });

        const linkedTemplatesWithStats = await Promise.all(
            linkedTemplates.map(async (crt) => {
                const template = crt.template;
                
                // Fetch student reports for this template, course and academic year
                const studentReports = await prisma.studentReport.findMany({
                    where: {
                        courseId,
                        templateId: crt.templateId,
                        year
                    },
                    select: {
                        periodIndex: true,
                        publishedAt: true
                    }
                });

                // Calculate stats for each period
                const stats = template.periodLabels.map((label, index) => {
                    const reportsForPeriod = studentReports.filter(r => r.periodIndex === index);
                    const gradedCount = reportsForPeriod.length;
                    const publishedCount = reportsForPeriod.filter(r => r.publishedAt !== null).length;

                    return {
                        periodIndex: index,
                        periodLabel: label,
                        gradedCount,
                        publishedCount,
                        totalStudents
                    };
                });

                return {
                    id: crt.id,
                    templateId: crt.templateId,
                    isActive: crt.isActive,
                    template: {
                        id: template.id,
                        name: template.name,
                        periodType: template.periodType,
                        periodCount: template.periodCount,
                        periodLabels: template.periodLabels,
                        specialFields: template.specialFields,
                        categories: template.categories
                    },
                    stats
                };
            })
        );

        // Fetch all templates in the institute that are active and not currently linked to this course
        const linkedIds = linkedTemplates.map(l => l.templateId);
        const availableTemplates = await prisma.reportTemplate.findMany({
            where: {
                instituteId: user.instituteId,
                isActive: true,
                id: { notIn: linkedIds }
            },
            include: {
                categories: { orderBy: { order: "asc" } }
            },
            orderBy: { name: "asc" }
        });

        return NextResponse.json({
            linked: linkedTemplatesWithStats,
            available: availableTemplates
        });

    } catch (error: any) {
        return NextResponse.json(
            { error: await userMessageFor(error, "No se pudieron cargar los informes del curso. Probá de nuevo en un momento.", { action: "informes.listar-del-curso" }) },
            { status: 500 }
        );
    }
}

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id: courseId } = await params;

        // Only ADMIN or SECRETARY can link templates to course
        const user = await requireRole(INSTITUTE_ADMINS);
        if (!user) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const course = await prisma.course.findFirst({
            // El borrador no tiene boletines todavía (FEAT-40).
            where: { id: courseId, status: { in: [...PUBLISHED_COURSE_STATUSES] } },
            select: { id: true, instituteId: true }
        });

        if (!course || course.instituteId !== user.instituteId) {
            return NextResponse.json({ error: "Course not found" }, { status: 404 });
        }

        const body = await req.json();
        const { templateId } = body;

        if (!templateId) {
            return NextResponse.json({ error: "Missing templateId" }, { status: 400 });
        }

        // Verify template exists in same institute and is active
        const template = await prisma.reportTemplate.findFirst({
            where: {
                id: templateId,
                instituteId: user.instituteId,
                isActive: true
            }
        });

        if (!template) {
            return NextResponse.json({ error: "Template not found or inactive" }, { status: 404 });
        }

        // Link template to course using upsert to avoid duplicate/inactive issues
        const linked = await prisma.courseReportTemplate.upsert({
            where: {
                courseId_templateId: {
                    courseId,
                    templateId
                }
            },
            update: {
                isActive: true
            },
            create: {
                courseId,
                templateId,
                isActive: true
            },
            include: {
                template: true
            }
        });

        return NextResponse.json(linked, { status: 201 });

    } catch (error: any) {
        return NextResponse.json(
            { error: await userMessageFor(error, "No se pudo agregar el informe al curso. Probá de nuevo en un momento.", { action: "informes.vincular-al-curso" }) },
            { status: 500 }
        );
    }
}
