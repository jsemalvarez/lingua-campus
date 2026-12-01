"use client";

import { useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { AlertTriangle, Archive, KeyRound } from "lucide-react";
import { resetStudentPassword, archiveStudentAction } from "./actions";
import { useRouter } from "next/navigation";

/**
 * Restablecer la contraseña y archivar (ARQ-20). Archivar no es peligroso —se
 * restaura—, así que su botón no es rojo: es lo que se hace cuando un alumno se
 * va, y nadie aprieta un botón rojo para anotar eso. Eliminar no está acá: se
 * hace sólo desde Archivados.
 */
export function StudentDangerZone({ studentId, studentName, studentStatus }: { studentId: string; studentName: string; studentStatus?: string }) {
    const router = useRouter();
    const [isResetting, setIsResetting] = useState(false);
    const [isArchiving, setIsArchiving] = useState(false);
    const [customPassword, setCustomPassword] = useState("");
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [archiveError, setArchiveError] = useState<string | null>(null);

    const isPreInscribed = studentStatus === "PRE_INSCRIBED";
    const isArchived = studentStatus === "ARCHIVED";

    const handleReset = async () => {
        if (!confirm("¿Estás seguro de restablecer la contraseña de este estudiante?")) return;

        setIsResetting(true);
        setError(null);
        setSuccessMessage(null);

        const res = await resetStudentPassword(studentId, customPassword || undefined);

        if (res.success) {
            setSuccessMessage(`¡Contraseña restablecida exitosamente! Nueva contraseña temporal: ${res.newPassword}`);
            setCustomPassword("");
        } else {
            setError(res.error || "Ocurrió un error inesperado.");
        }
        setIsResetting(false);
    };

    const handleArchive = async () => {
        const confirmMsg = isPreInscribed
            ? `¿Archivar la preinscripción de ${studentName}?\n\nPasa a Archivados. Si es falsa o está repetida, desde ahí se elimina; si fue un error, se restaura y vuelve a Pre-inscriptos.`
            : `¿Archivar a ${studentName}?\n\nDeja de entrar al campus y pasa a Archivados. Sus pagos, notas y asistencia se conservan, y desde Archivados se puede restaurar.`;

        if (!confirm(confirmMsg)) return;

        setIsArchiving(true);
        setArchiveError(null);

        const res = await archiveStudentAction(studentId);

        if (res.success) {
            router.push(isPreInscribed ? "/students?tab=pre-enrolled" : "/students");
            router.refresh();
        } else {
            setArchiveError(res.error || "No se pudo archivar al alumno.");
            setIsArchiving(false);
        }
    };

    return (
        <Card className="mt-8 border-red-500/30 bg-red-500/5">
            <div className="p-6">
                <div className="flex items-center gap-2 text-red-600 mb-4">
                    <AlertTriangle size={24} />
                    <h3 className="text-lg font-bold">Zona de Peligro</h3>
                </div>

                <div className="space-y-6">
                    {/* Restablecer Contraseña (Oculto para Pre-inscriptos) */}
                    {studentStatus !== "PRE_INSCRIBED" && (
                        <>
                            <div>
                                <h4 className="font-semibold text-foreground">Restablecer Contraseña</h4>
                                <p className="text-sm text-muted-foreground mt-1">
                                    Permite asignar una nueva contraseña al estudiante para que pueda acceder a su cuenta. Si dejas el campo vacío, se asignará su **DNI** como contraseña por defecto.
                                </p>
                            </div>

                            {successMessage && (
                                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 rounded-md text-sm font-medium">
                                    {successMessage}
                                </div>
                            )}
                            {error && (
                                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-700 rounded-md text-sm font-medium">
                                    {error}
                                </div>
                            )}

                            <div className="flex flex-col sm:flex-row gap-3">
                                <input
                                    type="text"
                                    placeholder="Nueva contraseña (Opcional)"
                                    value={customPassword}
                                    onChange={(e) => setCustomPassword(e.target.value)}
                                    className="flex h-10 w-full rounded-md border border-input bg-background/50 px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-not-allowed disabled:opacity-50 sm:max-w-[250px]"
                                />
                                <Button
                                    variant="destructive"
                                    onClick={handleReset}
                                    disabled={isResetting}
                                    className="bg-red-600 hover:bg-red-700 w-full sm:w-auto"
                                >
                                    <KeyRound size={16} className="mr-2" />
                                    {isResetting ? "Restableciendo..." : "Restablecer"}
                                </Button>
                            </div>

                            {/* Separador */}
                            <div className="border-t border-red-500/20" />
                        </>
                    )}

                    {/* Archivar */}
                    {isArchived ? (
                        <div>
                            <h4 className="font-semibold text-foreground">Archivado</h4>
                            <p className="text-sm text-muted-foreground mt-1">
                                No entra al campus. Desde{" "}
                                <Link href="/students?tab=inactive" className="font-medium text-primary hover:underline">
                                    Archivados
                                </Link>{" "}
                                se restaura o se elimina.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                <div>
                                    <h4 className="font-semibold text-foreground">
                                        {isPreInscribed ? "Archivar preinscripción" : "Archivar alumno"}
                                    </h4>
                                    <p className="text-sm text-muted-foreground mt-1">
                                        {isPreInscribed
                                            ? "Si es falsa o está repetida, archivala: desde Archivados se elimina."
                                            : "Pasa a Archivados y deja de entrar al campus. Sus pagos, notas y asistencia se conservan, y se puede restaurar."}
                                    </p>
                                </div>
                                <Button
                                    variant="outline"
                                    onClick={handleArchive}
                                    disabled={isArchiving}
                                    className="w-full sm:w-auto flex-shrink-0"
                                >
                                    <Archive size={16} className="mr-2" />
                                    {isArchiving ? "Archivando..." : "Archivar"}
                                </Button>
                            </div>
                            {archiveError && (
                                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-700 rounded-md text-sm font-medium">
                                    {archiveError}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </Card>
    );
}
