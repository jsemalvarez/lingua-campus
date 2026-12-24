"use client";

import { useState, useTransition } from "react";
import { XCircle, AlertTriangle, Pencil } from "lucide-react";
import { voidExpenseAction, voidPaymentAction, voidIncomeAction } from "../actions";
import { Download, Loader2 } from "lucide-react";
import { downloadPaymentReceipt } from "@/lib/pdf/paymentReceipt";
import { Portal } from "@/components/ui/Portal";
import { FeeCorrectionDialog } from "@/components/financials/FeeCorrectionDialog";
import { reportClientError } from "@/lib/errors/client";

interface TransactionActionsProps {
    tx: {
        id: string; // The originalId, which is paymentId, expenseId, etc
        description: string;
        amount: number;
        source: "PAYMENT" | "EXPENSE" | "MISC_INCOME" | "PAYROLL" | "REFUND" | "ADJUSTMENT" | string;
        /**
         * Aplicación de saldo a favor. Es un `ADJUSTMENT` —el resto se oculta, para
         * que no se anulen los contra-asientos— pero sí se anula: mientras exista,
         * el pago original que generó ese saldo queda trabado. Ver FIN-11.
         */
        isCreditApplication?: boolean;
        /** Cuota saldada con un descuento del 100%: se anula como un cobro, pero no devuelve plata. */
        isFullDiscount?: boolean;
        /**
         * La cuota de este pago, si se puede corregir (FIN-40). Es el único camino a la
         * que ya está saldada: Cobros y Deudores listan lo que falta pagar. Va al lado de
         * «Anular» y se elige según qué está mal, la cuota o el cobro.
         */
        correctableFeeId?: string | null;
    };
    /**
     * Para la lista del celular: ahí no hay mouse que pase por la fila, así que
     * los botones se ven siempre y tienen el tamaño de un dedo (44 px).
     */
    alwaysVisible?: boolean;
}

export function TransactionActions({ tx, alwaysVisible = false }: TransactionActionsProps) {
    const [isPending, startTransition] = useTransition();
    const [isDownloading, setIsDownloading] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [isCorrecting, setIsCorrecting] = useState(false);
    const [reason, setReason] = useState("");

    const handleDownload = async () => {
        if (isDownloading) return;
        setIsDownloading(true);
        try {
            const error = await downloadPaymentReceipt(tx.id);
            if (error) alert(error);
        } catch (error) {
            reportClientError(error, { action: "recibos.descargar", shownToUser: true, context: { paymentId: tx.id } });
            alert("Error al descargar el comprobante");
        } finally {
            setIsDownloading(false);
        }
    };

    // Filter out actions for adjustments or refunds themselves
    if ((tx.source === "REFUND" || tx.source === "ADJUSTMENT") && !tx.isCreditApplication) {
        return null;
    }

    const handleVoid = () => {
        startTransition(async () => {
            let result;
            if (tx.isCreditApplication || tx.source === "PAYMENT") {
                    result = await voidPaymentAction(tx.id, reason.trim() || undefined);
            } else if (tx.source === "EXPENSE" || tx.source === "PAYROLL") {
                result = await voidExpenseAction(tx.id, reason.trim() || undefined);
            } else if (tx.source === "MISC_INCOME") {
                result = await voidIncomeAction(tx.id, reason.trim() || undefined);
            } else {
                return;
            }

            if (result.success) {
                setShowDeleteConfirm(false);
                setReason("");
            } else {
                alert(result.error || "No se pudo anular el registro");
            }
        });
    };

    return (
        <div className={`flex justify-end items-center gap-1 transition-all duration-200 ${alwaysVisible ? "" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"}`}>
            {tx.source === "PAYMENT" && (
                <button
                    onClick={handleDownload}
                    disabled={isDownloading}
                    title="Descargar Comprobante"
                    aria-label="Descargar comprobante"
                    className={`${alwaysVisible ? "p-3.5" : "p-2"} hover:bg-muted rounded-full transition-colors text-muted-foreground hover:text-primary disabled:opacity-50`}
                >
                    {isDownloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                </button>
            )}
            {tx.correctableFeeId && (
                <button
                    onClick={() => setIsCorrecting(true)}
                    title="Corregir la cuota"
                    aria-label="Corregir la cuota"
                    className={`${alwaysVisible ? "p-3.5" : "p-2"} hover:bg-muted rounded-full transition-colors text-muted-foreground hover:text-primary`}
                >
                    <Pencil size={16} />
                </button>
            )}
            {tx.correctableFeeId && isCorrecting && (
                <FeeCorrectionDialog
                    feeId={tx.correctableFeeId}
                    mode="amount"
                    onClose={() => setIsCorrecting(false)}
                    onSaved={() => setIsCorrecting(false)}
                />
            )}
            <button
                onClick={() => setShowDeleteConfirm(true)}
                title={tx.correctableFeeId ? "Anular el pago" : "Anular"}
                aria-label={tx.correctableFeeId ? "Anular el pago" : "Anular"}
                className={`${alwaysVisible ? "p-3.5" : "p-2"} hover:bg-muted rounded-full transition-colors text-muted-foreground hover:text-rose-600`}
            >
                <XCircle size={16} />
            </button>

            {/* Modal de Confirmación de Anulación. Va en un portal: si se
                dibuja acá adentro, el `<main>` con `animate-in` lo captura y el
                cartel termina centrado en la página en vez de en la pantalla.
                Ver BUG-24. */}
            {showDeleteConfirm && (
                <Portal>
                <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200 whitespace-normal">
                    <div className="bg-background border border-border rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200 text-left">
                        <div className="p-6 text-center">
                            <div className="w-12 h-12 bg-rose-100 dark:bg-rose-900/30 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
                                <AlertTriangle size={24} />
                            </div>
                            <h3 className="text-xl font-bold mb-2">
                                {tx.isCreditApplication ? "¿Anular esta aplicación de saldo?" : "¿Confirmar anulación?"}
                            </h3>
                            <p className="text-muted-foreground text-sm">
                                Estás a punto de anular: <br/>
                                <span className="font-semibold text-foreground">"{tx.description}"</span> por <span className="font-semibold text-foreground">${tx.amount.toLocaleString("es-AR")}</span>.
                                <br/><br/>
                                {tx.isCreditApplication
                                    ? "El importe vuelve al saldo a favor del alumno y la cuota queda impaga. No sale ni entra plata de la caja: ese dinero ya había ingresado."
                                    : tx.isFullDiscount
                                    ? "La cuota vuelve a quedar impaga. No sale plata de la caja: con el descuento del 100% no había entrado."
                                    : "Esto generará un asiento contable de ajuste para revertir el balance. No se eliminará del historial."}
                            </p>
                            <textarea
                                className="w-full mt-4 p-3 rounded-lg border border-input bg-background text-sm resize-none focus:ring-2 focus:ring-primary/20 outline-none"
                                rows={2}
                                placeholder="Motivo de la anulación (opcional)..."
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                            />
                        </div>
                        <div className="flex border-t border-border/50">
                            <button
                                onClick={() => setShowDeleteConfirm(false)}
                                className="flex-1 py-4 text-sm font-medium hover:bg-muted transition-colors border-r border-border/50"
                                disabled={isPending}
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleVoid}
                                className="flex-1 py-4 text-sm font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                                disabled={isPending}
                            >
                                {isPending ? "Procesando..." : "Sí, Anular"}
                            </button>
                        </div>
                    </div>
                </div>
                </Portal>
            )}
        </div>
    );
}
