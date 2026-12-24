import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import prisma from "@/lib/prisma";
import { INSTITUTE_ADMINS, requireRole } from "@/lib/authz";
import { Navbar } from "@/components/layout/Navbar";
import { Card } from "@/components/ui/Card";
import { NewDraftForm } from "./NewDraftForm";

export default async function NewCoursePage() {
    // Dirección y secretaría, como el botón: el curso nace en borrador y un docente
    // no lo vería (FEAT-40).
    const user = await requireRole(INSTITUTE_ADMINS);
    if (!user) redirect("/courses");

    const levels = await prisma.level.findMany({
        where: { instituteId: user.instituteId },
        select: { name: true },
        orderBy: { name: "asc" }
    });

    return (
        <div className="min-h-screen bg-background">
            <Navbar currentActiveRole={user.activeRole} />

            <main className="container mx-auto px-4 sm:px-6 py-8 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Link
                    href="/courses"
                    className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
                >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Volver a Cursos
                </Link>

                <Card className="max-w-3xl p-5 sm:p-7 rounded-2xl shadow-md border-border/40">
                    <NewDraftForm levels={levels.map((l) => l.name)} />
                </Card>
            </main>
        </div>
    );
}
