/**
 * Cómo queda una cuota cuando cambia lo que vale, sin base de datos: la usan el
 * servidor al grabar y las pantallas al anunciarlo, para que lo que se anuncia sea
 * lo que pasa (como `feePayment.ts` con el cobro).
 *
 * La regla nació en las salidas (FEAT-36) y vale para todas las cuotas desde FIN-40:
 * el precio se corrige tenga o no pagos, y los pagos no se tocan.
 */

// Medio centavo, por los montos en Float (FIN-05).
export const TOLERANCE = 0.005;

/** Lo que importa de un pago válido para repartir la plata. */
export type PaymentAmounts = { amount: number; discount: number; surcharge: number };

/** Lo que ya se le cobró a una cuota, sumando sus pagos válidos. */
export function collectedOf(payments: PaymentAmounts[]) {
    return {
        /** Lo que los pagos le descontaron a la cuota: plata, más descuentos, menos recargos. */
        capital: payments.reduce((t, p) => t + p.amount + p.discount - p.surcharge, 0),
        /** La plata que entró para la cuota. El recargo es interés: no cuenta. */
        cash: payments.reduce((t, p) => t + p.amount - p.surcharge, 0),
        /** Lo que se le perdonó. */
        discount: payments.reduce((t, p) => t + p.discount, 0),
    };
}

/**
 * Cómo queda una cuota cuando cambia lo que vale: el precio de una salida, lo que
 * «se cobra igual» al que no asiste, o el monto que se corrige (FIN-40).
 *
 * - Lo que pagó de más va al **saldo a favor**. Es sólo plata: **un descuento
 *   nunca se vuelve saldo** (el cobro ya lo impide, `paymentProblem`).
 * - Lo que pagó de menos lo queda debiendo.
 *
 * El importe de la cuota no siempre es el precio: con un descuento en el medio
 * queda en `capital - saldo`, para que valga lo que suponen la anulación de un
 * pago y el cobro, que el saldo acreditado es `capital - importe`. Camila pagó
 * $ 15.000 con $ 3.000 de descuento; si la salida baja a $ 15.000, su cuota queda
 * en $ 18.000 saldada y sin saldo, no en $ 15.000 con $ 3.000 a favor.
 */
export function feeAtPrice(
    collected: { capital: number; cash: number },
    price: number,
) {
    const credit = Math.max(0, collected.cash - price);
    return feeWithAmount(collected, Math.max(price, collected.capital - credit));
}

/**
 * Cómo queda una cuota con su **importe ya resuelto**, el que está guardado en
 * `originalAmount`. Es lo que hace falta para reponer una borrada (FEAT-26).
 *
 * No es lo mismo que `feeAtPrice`: ahí entra un precio y el descuento se le suma si
 * hace falta; el importe guardado ya lo tiene adentro. Pasarlo por precio lo sumaba
 * dos veces: una cuota de $ 35.000 con $ 10.000 a favor volvía en $ 40.000 con $ 5.000.
 */
export function feeWithAmount(collected: { capital: number }, originalAmount: number) {
    const paidAmount = Math.min(collected.capital, originalAmount);
    const remaining = Math.max(0, originalAmount - paidAmount);
    const status: "PAID" | "PARTIAL" | "PENDING" =
        remaining <= TOLERANCE ? "PAID"
        : collected.capital > TOLERANCE ? "PARTIAL"
        : "PENDING";
    return { originalAmount, paidAmount, remaining, credit: creditGivenBy(collected, originalAmount), status };
}

/** El saldo a favor que la cuota ya le dio al alumno: lo cobrado por encima de su importe. */
export function creditGivenBy(collected: { capital: number }, originalAmount: number) {
    return Math.max(0, collected.capital - originalAmount);
}

/**
 * Lo mismo, mirando también si la cuota sigue en pie. La que se borró con pagos
 * (FIN-40) queda en `CANCELLED` con su importe intacto —el recibo lo sigue
 * nombrando—, y al saldo fue toda la plata que había entrado.
 */
export function creditGivenByFee(
    collected: { capital: number; cash: number },
    fee: { originalAmount: number; status: string },
) {
    return fee.status === "CANCELLED" ? collected.cash : creditGivenBy(collected, fee.originalAmount);
}

/** Una cuota y lo cobrado, como la necesita la ventana de corregir. */
export type FeeMoney = { originalAmount: number; capital: number; cash: number; discount: number };

/** Lo que pagó, sin lo que ya pasó al saldo a favor, y lo que falta. */
export function moneyOf(fee: FeeMoney) {
    return {
        collected: Math.max(0, fee.cash - creditGivenBy(fee, fee.originalAmount)),
        remaining: Math.max(0, fee.originalAmount - fee.capital),
    };
}

/**
 * Lo que pasa si la cuota pasa a valer `amount`. `unchanged` es que todo queda como
 * está: el mismo monto, o uno que ya cubren lo que pagó y su descuento.
 */
export function amountCorrection(fee: FeeMoney, amount: number) {
    const after = feeAtPrice(fee, amount);
    const creditDelta = after.credit - creditGivenBy(fee, fee.originalAmount);
    return {
        ...after,
        creditDelta,
        unchanged: Math.abs(after.originalAmount - fee.originalAmount) <= TOLERANCE && Math.abs(creditDelta) <= TOLERANCE,
    };
}
