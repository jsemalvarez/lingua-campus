"use client";

import { useTransition, useState, useRef, useEffect } from "react";
import { createPaymentAction, getStudentPendingFeesAction, applyCreditToFeeAction } from "../actions";
import { Button } from "@/components/ui/Button";
import { CheckCircle, AlertCircle, Pencil, Trash2, Wallet } from "lucide-react";
import { EntitySearch } from "./EntitySearch";
import { FeeCorrectionDialog, type CorrectionMode } from "@/components/financials/FeeCorrectionDialog";
import { formatCurrency, getMonthName } from "@/lib/utils";
import { feeAfterPayment, paymentProblem } from "@/lib/feePayment";
import { discountReasonProblem, discountReasons, type DiscountReason } from "@/lib/discountReasons";
import { submitForm } from "@/lib/submitForm";
import { DiscountReasonField } from "./DiscountReasonField";

interface StudentListOption {
    id: string;
    name: string;
}

interface PendingFeeOption {
    type: string;
    year: number;
    month: number;
    enrollment?: { course?: { name?: string | null } | null } | null;
    outing?: { name: string } | null;
}

/**
 * Cómo se nombra una cuota en esta pantalla. La matrícula lleva el curso al lado
 * porque es por curso: un alumno con dos cursos tiene dos matrículas del mismo
 * año y sin eso son indistinguibles al cobrar. La salida, con su nombre (FEAT-36).
 */
function feeLabel(f: PendingFeeOption): string {
    if (f.type === "OUTING") return f.outing?.name ?? `Salida ${f.year}`;
    if (f.type === "ENROLLMENT") {
        return `Matrícula ${f.year}${f.enrollment?.course?.name ? ` - ${f.enrollment.course.name}` : ""}`;
    }
    if (f.type === "EXAM") return `Derecho de Examen ${f.year}`;
    return `Cuota ${getMonthName(f.month)} ${f.year} - ${f.enrollment?.course?.name || "Sin curso"}`;
}

const DISCOUNT_OVER_AMOUNT = "El descuento no puede ser mayor que el importe de la cuota que se paga.";
const FULL_DISCOUNT = "La cuota queda saldada con un descuento del 100%. No entra plata a la caja.";

/**
 * En qué estado queda la cuota. Antes la pantalla decía "Se cancela parte de la
 * deuda" tanto si la saldaba como si la dejaba debiendo, y así pasó el cobro del
 * 03/08 que dejó julio a medio pagar sin que nadie lo notara. Ver FIN-32.
 */
function feeStateText(remaining: number, surplus: number): string {
    if (surplus > 0) return `La cuota queda saldada, y $${formatCurrency(surplus)} van al saldo a favor del alumno.`;
    if (remaining > 0) return `Quedan $${formatCurrency(remaining)} pendientes de la cuota.`;
    return "La cuota queda saldada.";
}

/**
 * El cobro de siempre. Desde una salida (FEAT-36) se abre con el alumno y la cuota
 * ya elegidos (`initialStudent`, `initialFeeId`), y avisa cuando grabó (`onPaid`)
 * para que la salida se actualice.
 */
export function RegisterFeeForm({ students, initialStudent, initialFeeId, onPaid }: {
    students: StudentListOption[];
    initialStudent?: StudentListOption;
    initialFeeId?: string;
    onPaid?: () => void;
}) {
    const [isPending, startTransition] = useTransition();
    const [status, setStatus] = useState<"idle" | "success" | "error" | "credit">("idle");
    const [errorMsg, setErrorMsg] = useState("");
    const [creditMsg, setCreditMsg] = useState("");
    // Lo que el aviso del saldo aplicado dice que falta. Si la cuota ya no debe eso —se
    // anuló, se cobró, se eligió otra—, el aviso no se muestra.
    const [creditLeft, setCreditLeft] = useState(0);
    const [successMsg, setSuccessMsg] = useState("");

    const [selectedStudent, setSelectedStudent] = useState<StudentListOption | null>(initialStudent ?? null);
    const [pendingFees, setPendingFees] = useState<any[]>([]);
    const [selectedFeeId, setSelectedFeeId] = useState("");
    const [isLoadingFees, setIsLoadingFees] = useState(false);
    // Nada de lo que figura venció. No alcanza con que no haya cuota elegida: también
    // queda sin elegir después de borrar o saldar la que estaba.
    const [isUpToDate, setIsUpToDate] = useState(false);
    const [studentCredit, setStudentCredit] = useState(0);
    const [isApplyingCredit, setIsApplyingCredit] = useState(false);
    // La ventana de corregir la cuota elegida (FIN-40).
    const [correcting, setCorrecting] = useState<CorrectionMode | null>(null);
    // Cuál es la última lectura de cuotas que se pidió: una más vieja que llega tarde no
    // pisa a la nueva.
    const lastRead = useRef(0);

    // Form states for dynamic calculation
    const [baseAmount, setBaseAmount] = useState<number>(0);
    const [surcharge, setSurcharge] = useState<number>(0);
    const [discount, setDiscount] = useState<number>(0);
    const [method, setMethod] = useState("EFECTIVO");
    const [reasonPicked, setReasonPicked] = useState<DiscountReason | null>(null);
    const [reasonDetail, setReasonDetail] = useState("");

    /** El recargo y el descuento, con su motivo, son de un solo cobro. */
    const clearAdjustments = () => {
        setSurcharge(0);
        setDiscount(0);
        setReasonPicked(null);
        setReasonDetail("");
    };

    const selectedFee = pendingFees.find(f => f.id === selectedFeeId);
    // Lo que falta de la cuota elegida; 0 sin cuota, y ahí no queda el importe de la anterior.
    const debt: number = selectedFee ? selectedFee.originalAmount - selectedFee.paidAmount : 0;

    // Desde un diálogo (`onPaid`): el aviso queda un momento y se cierra. Corre cuando ya
    // se mostró, que es cuando la pantalla de atrás ya está al día. El del saldo aplicado
    // trae más para leer. Si falta algo de la cuota, no se cierra: se sigue cobrando.
    const closesWhenDone = status === "success" || (status === "credit" && !selectedStudent);
    useEffect(() => {
        if (!closesWhenDone || !onPaid) return;
        const timer = setTimeout(onPaid, status === "credit" ? 4000 : 2000);
        return () => clearTimeout(timer);
    }, [closesWhenDone, status, onPaid]);

    // El importe arranca en lo que falta. Se vuelve a poner sólo si cambia la cuota o lo
    // que falta: releer las cuotas no pisa un importe que ya se escribió.
    useEffect(() => {
        setBaseAmount(debt);
    }, [selectedFeeId, debt]);

    useEffect(() => {
        if (selectedStudent) {
            // El aviso de saldo aplicado es del alumno anterior: al elegir otro se va.
            if (status === "credit") {
                setStatus("idle");
                setCreditMsg("");
            }
            loadFees(selectedStudent.id);
        } else {
            lastRead.current++;
            setPendingFees([]);
            setSelectedFeeId("");
        }
    }, [selectedStudent]);

    // La página se volvió a leer —un cobro, una corrección, una anulación en
    // Movimientos—, y con ella pudo cambiar lo que debe el alumno o su saldo a favor.
    // Antes había que elegirlo de nuevo para verlo (BUG-11).
    const readFor = useRef(students);
    useEffect(() => {
        if (readFor.current === students) return;
        readFor.current = students;
        if (selectedStudent) loadFees(selectedStudent.id, { keep: selectedFeeId });
    }, [students]);

    /**
     * Las cuotas y el saldo del alumno. Con `keep` se releen en silencio y queda la cuota
     * que estaba elegida; si ya no está, **ninguna**: armar el cobro sobre otra cuota sin
     * que nadie la elija es como se asienta un pago que no ocurrió (FIN-27).
     */
    async function loadFees(studentId: string, { keep }: { keep?: string } = {}) {
        const read = ++lastRead.current;
        const silent = keep !== undefined;
        if (!silent) setIsLoadingFees(true);
        const res = await getStudentPendingFeesAction(studentId);
        if (read !== lastRead.current) return;
        if (res.success) {
            const fees = (res.fees || []) as { id: string }[];
            const isThere = (id?: string) => !!id && fees.some(f => f.id === id);
            setPendingFees(res.fees || []);
            setStudentCredit(res.creditBalance || 0);
            setIsUpToDate(!res.suggestedFeeId);
            // La deuda más vieja, o ninguna si está al día: lo que todavía no venció
            // lo elige quien cobra (FIN-35). Salvo que se haya elegido afuera, y
            // sólo para ese alumno: si se cambia de alumno, se elige como siempre.
            const preferred = initialStudent && studentId === initialStudent.id ? initialFeeId : undefined;
            if (silent) setSelectedFeeId(isThere(keep) ? keep : "");
            else setSelectedFeeId(isThere(preferred) ? preferred! : res.suggestedFeeId ?? "");
        }
        setIsLoadingFees(false);
    }

    const handleApplyCredit = async () => {
        if (!selectedStudent || !selectedFee || studentCredit <= 0) return;

        setIsApplyingCredit(true);
        const label = feeLabel(selectedFee);
        // Cuánto se aplica lo dice el servidor, con el saldo de ahora (BUG-11).
        const res = await applyCreditToFeeAction(selectedFeeId);
        if (res.success) {
            // El recargo y el descuento eran para el cobro que se estaba armando antes.
            clearAdjustments();
            setStatus("credit");
            setCreditLeft(res.remaining);
            if (res.remaining > 0) {
                // El saldo no alcanzó: sigue en la misma cuota, con lo que falta, para
                // cobrar el resto sin buscar al alumno de nuevo (FIN-27).
                setCreditMsg(`Saldo aplicado: $${formatCurrency(res.applied)} a ${label}. Quedan $${formatCurrency(res.remaining)} por pagar.`);
                await loadFees(selectedStudent.id, { keep: selectedFeeId });
            } else {
                // Saldada: suelta al alumno. Pasar solo a la cuota siguiente, con el
                // importe cargado bajo «Confirmar Ingreso (+)», terminaba con un clic de
                // más en un cobro en efectivo que nunca ocurrió. Ver FIN-27.
                setCreditMsg(`Saldo aplicado: $${formatCurrency(res.applied)} a ${label}. La cuota queda saldada.`);
                setSelectedStudent(null);
            }
        } else {
            setStatus("error");
            setErrorMsg(res.error || "Error al aplicar saldo");
            // El saldo que se veía ya no era el que tiene: que se vea el de ahora.
            await loadFees(selectedStudent.id, { keep: selectedFeeId });
        }
        setIsApplyingCredit(false);
    };


    const handleSubmit = async (formData: FormData) => {
        setStatus("idle");

        if (!selectedStudent || !selectedFeeId) {
            setStatus("error");
            setErrorMsg("Debes seleccionar un estudiante y una cuota pendiente");
            return;
        }

        // Antes se chequeaba `totalToCollect < 0`, que no se cumplía nunca: el total
        // sale de un `Math.max(0, ...)`. Un descuento que se comía todo terminaba en
        // el "Datos del pago inválidos" del servidor. Ver FIN-32.
        if (problem) {
            setStatus("error");
            setErrorMsg(problem);
            return;
        }

        const reasonProblem = discountReasonProblem({ discount, reason, detail: reasonDetail }, collection);
        if (reasonProblem) {
            setStatus("error");
            setErrorMsg(reasonProblem);
            return;
        }

        const label = feeLabel(selectedFee);
        const settledByDiscount = isFullDiscount;
        formData.append("feeId", selectedFeeId);
        // We overwrite 'amount' to be the exact cash collected (Total a Cobrar)
        formData.set("amount", totalToCollect.toString());
        formData.set("surcharge", surcharge.toString());
        formData.set("discount", discount.toString());
        formData.set("discountReason", reason ?? "");
        formData.set("discountDetail", reasonDetail);

        startTransition(async () => {
            const result = await createPaymentAction(formData);
            if (result.success) {
                const message = `Pago registrado: ${label}. ${settledByDiscount ? FULL_DISCOUNT : feeStateText(result.remaining ?? 0, result.surplus ?? 0)}`;
                if (onPaid) {
                    // Desde la salida: el cobro revalida y su respuesta trae la salida
                    // nueva, pero el resultado llega antes que la página. Dentro de la
                    // transición, el aviso sale cuando la salida nueva ya está atrás, y
                    // el diálogo se cierra 2 s después (el efecto de arriba). Con el
                    // aviso antes, se cerraba mostrando los números viejos.
                    startTransition(() => {
                        setSuccessMsg(message);
                        setStatus("success");
                    });
                    return;
                }
                setSuccessMsg(message);
                setStatus("success");
                setTimeout(() => {
                    setStatus("idle");
                    setSelectedStudent(null);
                    setBaseAmount(0);
                    clearAdjustments();
                    setMethod("EFECTIVO");
                    const formEl = document.getElementById("fee-form") as HTMLFormElement;
                    if (formEl) formEl.reset();
                }, 2000);
            } else {
                setStatus("error");
                setErrorMsg(result.error ?? "No se pudo registrar el pago");
            }
        });
    };

    const rawTotal = baseAmount + surcharge - discount;
    const totalToCollect = Math.max(0, rawTotal);
    // Cómo queda la cuota si se confirma, con la misma cuenta y las mismas reglas
    // que el servidor al grabar: lo que se anuncia acá es lo que pasa.
    const payment = { amount: totalToCollect, discount, surcharge };
    const problem = !selectedFee ? null
        : rawTotal < 0 ? DISCOUNT_OVER_AMOUNT
        : paymentProblem(selectedFee, payment);
    const outcome = selectedFee && !problem ? feeAfterPayment(selectedFee, payment) : null;
    // El único cobro de $0 que pasa las reglas: el descuento del 100%.
    const isFullDiscount = !!outcome && totalToCollect === 0;

    // El motivo elegido vale mientras siga siendo posible: si se cambia a transferencia,
    // «Pago en efectivo» deja de estar y hay que elegir otro (FIN-13).
    const collection = { feeType: selectedFee?.type, method };
    const reasonOptions = discountReasons(collection);
    const reason = reasonOptions.some(r => r.code === reasonPicked) ? reasonPicked : null;

    return (
        <>
        <form id="fee-form" onSubmit={(e) => submitForm(e, handleSubmit)} className="space-y-4">

            {/* Buscador de Estudiantes Autocompletable */}
            <EntitySearch
                entities={students}
                selectedEntity={selectedStudent}
                onSelect={(s) => setSelectedStudent(s)}
                name="studentId"
                colorTheme="emerald"
                placeholder="🔍 Buscar un estudiante..."
                label="Estudiante"
            />

            {selectedStudent && (
                <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                    <div className="space-y-1.5">
                        {/* Los botones van en el renglón del título: al lado de la lista le
                            sacaban el ancho y no se leía qué cuota era. */}
                        <div className="flex items-center justify-between gap-2">
                            <label htmlFor="pending-fee" className="text-sm font-semibold">Cuota Pendiente</label>
                            {/* En la cuota de una salida no van: su precio es de la salida. */}
                            {selectedFee && selectedFee.type !== "OUTING" && (
                                <div className="-my-2 flex">
                                    <button type="button" onClick={() => setCorrecting("amount")} title="Corregir la cuota" aria-label="Corregir la cuota" className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                                        <Pencil size={17} />
                                    </button>
                                    <button type="button" onClick={() => setCorrecting("delete")} title="Borrar la cuota" aria-label="Borrar la cuota" className="flex h-11 w-11 items-center justify-center rounded-lg text-red-600 transition-colors hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40">
                                        <Trash2 size={17} />
                                    </button>
                                </div>
                            )}
                        </div>
                        {isLoadingFees ? (
                            <div className="h-10 w-full animate-pulse bg-muted rounded-lg" />
                        ) : pendingFees.length === 0 ? (
                            <div className="p-3 bg-amber-50 dark:bg-amber-900/20 text-amber-600 rounded-lg text-xs font-medium border border-amber-200/50">
                                Este alumno no tiene cuotas pendientes registradas.
                            </div>
                        ) : (
                            <select
                                id="pending-fee"
                                value={selectedFeeId}
                                onChange={(e) => setSelectedFeeId(e.target.value)}
                                className="h-11 w-full px-4 rounded-lg border border-input bg-background/50 text-sm outline-none shadow-sm focus:ring-2 focus:ring-emerald-500/20"
                            >
                                {!selectedFeeId && <option value="">Elegí qué se paga…</option>}
                                {pendingFees.map(f => (
                                    <option key={f.id} value={f.id}>
                                        {feeLabel(f)} (${formatCurrency(f.originalAmount - f.paidAmount)} pendientes)
                                    </option>
                                ))}
                            </select>
                        )}
                        {!isLoadingFees && isUpToDate && pendingFees.length > 0 && !selectedFeeId && (
                            <p className="text-xs text-muted-foreground">
                                Está al día: lo que figura todavía no venció.
                            </p>
                        )}
                    </div>

                    {/* Credit Balance Alert Section */}
                    {studentCredit > 0 && (
                        <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl flex items-center justify-between animate-in zoom-in-95 duration-300">
                            <div className="flex items-center gap-2">
                                <div className="p-1.5 bg-blue-100 dark:bg-blue-800 rounded-lg text-blue-600 dark:text-blue-300">
                                    <Wallet size={16} />
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600/70 dark:text-blue-400/70">Saldo a Favor</p>
                                    <p className="text-sm font-bold text-blue-700 dark:text-blue-300">${studentCredit.toLocaleString("es-AR")}</p>
                                </div>
                            </div>
                            <Button 
                                type="button"
                                size="sm" 
                                onClick={handleApplyCredit}
                                disabled={isApplyingCredit || !selectedFeeId}
                                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-3"
                            >
                                {isApplyingCredit ? "Aplicando..." : "Usar Saldo"}
                            </Button>
                        </div>
                    )}
                </div>
            )}

            <div className="space-y-4">
                <div className="space-y-1.5">
                    <label className="text-sm font-semibold">Importe de la cuota que se paga ($)</label>
                    <input 
                        type="number" 
                        min="1" 
                        step="0.01" 
                        required 
                        value={baseAmount || ""}
                        onChange={(e) => setBaseAmount(parseFloat(e.target.value) || 0)}
                        className="w-full px-4 py-2 rounded-lg border border-input bg-background/50 text-sm outline-none shadow-sm focus:ring-2 focus:ring-emerald-500/20" 
                    />
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-red-600 dark:text-red-400">Recargo (+)</label>
                        <input 
                            type="number" 
                            min="0" 
                            step="0.01" 
                            value={surcharge || ""}
                            onChange={(e) => setSurcharge(parseFloat(e.target.value) || 0)}
                            className="w-full px-4 py-2 rounded-lg border border-red-200 dark:border-red-900/30 bg-red-50/30 dark:bg-red-950/20 text-sm outline-none shadow-sm focus:ring-2 focus:ring-red-500/20" 
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Descuento (-)</label>
                        <input 
                            type="number" 
                            min="0" 
                            step="0.01" 
                            value={discount || ""}
                            onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
                            className="w-full px-4 py-2 rounded-lg border border-emerald-200 dark:border-emerald-900/30 bg-emerald-50/30 dark:bg-emerald-950/20 text-sm outline-none shadow-sm focus:ring-2 focus:ring-emerald-500/20" 
                        />
                    </div>
                </div>
                {discount > 0 && (
                    <DiscountReasonField
                        options={reasonOptions}
                        reason={reason}
                        detail={reasonDetail}
                        onReason={setReasonPicked}
                        onDetail={setReasonDetail}
                    />
                )}
            </div>

            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-900/30 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                    <span className="font-semibold text-emerald-900 dark:text-emerald-100 text-sm">Total a cobrar</span>
                    <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                        ${formatCurrency(totalToCollect)}
                    </span>
                </div>
                {selectedFee && baseAmount > 0 && (
                    <div className="pt-2 border-t border-emerald-200/30">
                        {!outcome ? (
                            <p className="text-sm text-red-600 dark:text-red-400 font-semibold flex items-start gap-1.5">
                                <AlertCircle size={16} className="mt-0.5 shrink-0" /> {problem}
                            </p>
                        ) : outcome.settled && outcome.surplus === 0 ? (
                            <p className="text-sm text-emerald-700 dark:text-emerald-300 font-semibold flex items-start gap-1.5">
                                <CheckCircle size={16} className="mt-0.5 shrink-0" /> {isFullDiscount ? FULL_DISCOUNT : feeStateText(outcome.remaining, outcome.surplus)}
                            </p>
                        ) : (
                            <p className="text-sm text-amber-700 dark:text-amber-400 font-semibold flex items-start gap-1.5">
                                <AlertCircle size={16} className="mt-0.5 shrink-0" /> {feeStateText(outcome.remaining, outcome.surplus)}
                            </p>
                        )}
                    </div>
                )}
            </div>

            <div className="space-y-1.5">
                <label className="text-sm font-semibold">Método de Pago</label>
                <select name="method" value={method} onChange={(e) => setMethod(e.target.value)} className="w-full px-4 py-2 rounded-lg border border-input bg-background/50 text-sm outline-none shadow-sm focus:ring-2 focus:ring-emerald-500/20">
                    <option value="EFECTIVO">Efectivo 💵</option>
                    <option value="TRANSFERENCIA">Transferencia 🏦</option>
                    <option value="TARJETA">Tarjeta 💳</option>
                    <option value="MERCADOPAGO">MercadoPago 📱</option>
                    <option value="OTROS">Otros 💠</option>
                </select>
            </div>

            <div className="space-y-1.5">
                <label className="text-sm font-semibold">Notas / Concepto</label>
                <input name="notes" placeholder="Ej: Pago parcial, adelantado, etc." className="w-full px-4 py-2 rounded-lg border border-input bg-background/50 text-sm outline-none shadow-sm focus:ring-2 focus:ring-emerald-500/20" />
            </div>

            {status === "success" && (
                <div className="flex items-center gap-2 p-3 mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-sm font-medium animate-in">
                    <CheckCircle size={16} className="shrink-0" /> {successMsg}
                </div>
            )}

            {status === "credit" && (!selectedStudent || Math.abs(debt - creditLeft) < 0.005) && (
                <div className="flex items-start gap-2 p-3 mt-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-sm font-medium animate-in">
                    <Wallet size={16} className="mt-0.5 shrink-0" />
                    <div>
                        <p>{creditMsg}</p>
                        <p className="text-[11px] font-normal opacity-80 mt-1">
                            No ingresó dinero a la caja: ese saldo ya se había cobrado. Se puede anular
                            desde la ficha del alumno o desde Movimientos Recientes.
                        </p>
                    </div>
                </div>
            )}

            {status === "error" && (
                <div className="flex items-center gap-2 p-3 mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-sm font-medium animate-in">
                    <AlertCircle size={16} /> {errorMsg}
                </div>
            )}

            <Button type="submit" className="w-full font-bold mt-2 bg-emerald-600 hover:bg-emerald-700 text-white" disabled={isPending || status === "success"}>
                {isPending ? "Grabando..." : "Confirmar Ingreso (+)"}
            </Button>
        </form>
        {correcting && selectedFee && selectedStudent && (
            <FeeCorrectionDialog
                feeId={selectedFee.id}
                mode={correcting}
                onClose={() => setCorrecting(null)}
                onSaved={() => {
                    setCorrecting(null);
                    loadFees(selectedStudent.id, { keep: selectedFee.id });
                }}
            />
        )}
        </>
    );
}
