"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Eye, RotateCcw, Trash2, AlertTriangle, X } from "lucide-react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { restoreStudentAction, deleteStudentAction } from "../[id]/actions";
import { activateStudentAction } from "../actions/activate";
import { useRouter } from "next/navigation";
import { UserCheck } from "lucide-react";
import { CompletionLinkButton } from "./CompletionLinkButton";
import { statusAfterRestore } from "@/lib/studentStatus";

/**
 * En la columna de la derecha, los íconos aparecen al pasar el mouse; donde no
 * hay mouse (una tablet grande) se ven siempre.
 */
const COLUMN = "flex justify-end gap-2 items-center opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 transition-all";

/**
 * Las acciones de cada fila de la lista de alumnos.
 *
 * `layout="column"` es la columna de la derecha, que la tabla sólo muestra desde
 * 1024 px. `layout="inline"` va debajo del nombre en pantallas angostas, siempre
 * visible y con la palabra al lado del ícono —en el celular no hay tooltip—, y
 * trae sólo lo que no tiene otro lugar: restaurar y eliminar existen sólo en
 * Archivados, y activar es el paso que sigue en Pre-inscriptos. En Activos no
 * trae nada: el nombre ya lleva a la ficha, y el enlace para completar datos
 * está ahí.
 */
export function StudentListActions({
    studentId,
    studentName,
    isActive,
    status: currentStatus,
    statusBeforeArchive = null,
    layout = "column",
}: {
    studentId: string;
    studentName: string;
    isActive: boolean;
    status: string;
    statusBeforeArchive?: string | null;
    layout?: "column" | "inline";
}) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
    const [errorMsg, setErrorMsg] = useState("");

    const inline = layout === "inline";

    // Restaurar devuelve al estado que tenía (ARQ-20), y la confirmación lo dice.
    const restoresTo = statusAfterRestore(statusBeforeArchive) === "PRE_INSCRIBED" ? "Pre-inscriptos" : "Activos";

    const handleRestore = () => {
        if (!confirm(`¿Restaurar a ${studentName}? Vuelve a ${restoresTo}.`)) return;

        startTransition(async () => {
            const res = await restoreStudentAction(studentId);
            if (res.success) {
                router.refresh();
            } else {
                alert(res.error || "Ocurrió un error");
            }
        });
    };

    const handleDelete = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus("idle");

        startTransition(async () => {
            const res = await deleteStudentAction(studentId);
            if (res.success) {
                setStatus("success");
                setTimeout(() => {
                    setIsModalOpen(false);
                    router.refresh();
                }, 1000);
            } else {
                setStatus("error");
                setErrorMsg(res.error || "No se pudo eliminar al alumno.");
            }
        });
    };

    const handleActivate = () => {
        if (!confirm(`¿Activar a ${studentName} y moverlo a la lista de alumnos activos?`)) return;

        startTransition(async () => {
            const res = await activateStudentAction(studentId);
            if (res.success) {
                router.refresh();
            } else {
                alert(res.error || "Ocurrió un error");
            }
        });
    };

    if (isActive) {
        if (inline) return null;
        return (
            <div className={COLUMN}>
                <CompletionLinkButton studentId={studentId} variant="icon" />
                <Link href={`/students/${studentId}`}>
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary transition-all rounded-full h-8 w-8">
                        <Eye size={16} />
                    </Button>
                </Link>
            </div>
        );
    }

    if (currentStatus === "PRE_INSCRIBED") {
        if (inline) {
            return (
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleActivate}
                        disabled={isPending}
                        className="h-8 px-3 text-xs gap-1.5 text-primary border-primary/30"
                    >
                        <UserCheck size={14} /> Activar
                    </Button>
                </div>
            );
        }
        return (
            <div className={COLUMN}>
                <CompletionLinkButton studentId={studentId} variant="icon" />
                <Button
                    variant="ghost"
                    size="icon"
                    title="Activar alumno"
                    onClick={handleActivate}
                    disabled={isPending}
                    className="text-primary hover:text-primary/80 hover:bg-primary/5 h-8 w-8 rounded-full border border-primary/20"
                >
                    <UserCheck size={16} />
                </Button>
                <Link href={`/students/${studentId}`}>
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary transition-all rounded-full h-8 w-8">
                        <Eye size={16} />
                    </Button>
                </Link>
            </div>
        );
    }

    return (
        <div className={inline ? "flex flex-wrap gap-2" : COLUMN}>
            {inline ? (
                <>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleRestore}
                        disabled={isPending}
                        className="h-8 px-3 text-xs gap-1.5 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                    >
                        <RotateCcw size={14} /> Restaurar
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsModalOpen(true)}
                        disabled={isPending}
                        className="h-8 px-3 text-xs gap-1.5 text-red-600 dark:text-red-400"
                    >
                        <Trash2 size={14} /> Eliminar
                    </Button>
                </>
            ) : (
                <>
                    <Button
                        variant="ghost"
                        size="icon"
                        title={`Restaurar (vuelve a ${restoresTo})`}
                        onClick={handleRestore}
                        disabled={isPending}
                        className="text-emerald-500 hover:text-emerald-600 hover:bg-emerald-50 h-8 w-8 rounded-full"
                    >
                        <RotateCcw size={16} />
                    </Button>

                    <Button
                        variant="ghost"
                        size="icon"
                        title="Eliminar"
                        onClick={() => setIsModalOpen(true)}
                        disabled={isPending}
                        className="text-red-500 hover:text-red-600 hover:bg-red-50 h-8 w-8 rounded-full"
                    >
                        <Trash2 size={16} />
                    </Button>
                </>
            )}

            {isModalOpen && createPortal(
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in">
                    <div className="bg-card w-full max-w-md rounded-2xl shadow-xl border border-border/60 overflow-hidden animate-in zoom-in-95">
                        <div className="px-6 py-4 border-b border-border/40 flex items-center justify-between">
                            <h2 className="text-xl font-bold flex items-center gap-2 text-red-600">
                                <AlertTriangle className="text-red-500" /> Eliminar alumno
                            </h2>
                            <Button variant="ghost" size="icon" onClick={() => !isPending && setIsModalOpen(false)}>
                                <X size={20} />
                            </Button>
                        </div>

                        <form onSubmit={handleDelete} className="p-6 space-y-4">
                            <p className="text-sm text-muted-foreground mb-4 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 p-3 rounded-lg border border-red-200 dark:border-red-900/50 leading-relaxed">
                                <strong>{studentName}</strong> sale del sistema: no aparece en ninguna lista y su DNI y su correo quedan libres para una inscripción nueva. Sus cobros siguen en la caja, y lo que debía deja de figurar como deuda.<br/><br/>
                                Esta acción <strong>no se puede deshacer</strong>.
                            </p>

                            {status === "success" && (
                                <p className="text-sm font-medium text-emerald-600">Eliminado.</p>
                            )}
                            {status === "error" && (
                                <p className="text-sm font-medium text-red-600">{errorMsg}</p>
                            )}

                            <div className="pt-4 flex justify-end gap-3 border-t border-border/40 mt-2">
                                <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)} disabled={isPending}>
                                    Cancelar
                                </Button>
                                <Button type="submit" variant="destructive" disabled={isPending}>
                                    {isPending ? "Eliminando..." : "Sí, eliminar"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
