/**
 * La marca del pago hecho con saldo a favor (FIN-39). Ese renglón va sin recibo: la
 * plata entró en un pago anterior, y es el recibo de aquél el que lo dice. El azul es
 * el de «SALDO APLICADO» en Movimientos.
 */
export function CreditPaymentTag() {
    return (
        <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-400 whitespace-nowrap">
            Con saldo a favor
        </span>
    );
}
