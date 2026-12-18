/** Un pago, como renglón del historial que ven las familias. */
export interface PaymentRow {
    id: string;
    /** Qué se pagó: «Cuota Noviembre 2026 - Children 3». */
    label: string;
    studentName: string;
    /** Lo que se pagó, que es el total del recibo. */
    amount: number;
    date: Date;
    /** Se pagó con saldo a favor: no entró plata, y por eso no lleva recibo. */
    withCredit: boolean;
}

interface FeePayment {
    id: string;
    amount: number;
    method: string;
    date: Date;
}

/** El método con el que se guarda el pago hecho con saldo a favor (`applyCreditToFeeAction`). */
export const CREDIT_METHOD = "SALDO";

/**
 * Los pagos de unas cuotas, uno por renglón y del más nuevo al más viejo (FIN-39).
 *
 * Antes las pantallas de las familias mostraban un renglón por cuota **saldada**: el
 * pago parcial no figuraba en ningún lado, la cuota pagada en tres veces ofrecía un
 * solo recibo, y el monto era el valor de la cuota y no lo que habían pagado, así que
 * con un descuento o un recargo no coincidía con el recibo ni con la transferencia.
 *
 * Los pagos llegan ya filtrados: sólo los válidos.
 */
export function paymentRows<F extends { payments: FeePayment[] }>(
    fees: F[],
    describe: (fee: F) => { label: string; studentName: string }
): PaymentRow[] {
    return fees
        .flatMap(fee => fee.payments.map(payment => ({
            id: payment.id,
            ...describe(fee),
            amount: payment.amount,
            date: payment.date,
            withCredit: payment.method === CREDIT_METHOD
        })))
        .sort((a, b) => b.date.getTime() - a.date.getTime());
}
