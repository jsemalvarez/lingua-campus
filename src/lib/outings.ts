/**
 * Las cuentas de las salidas (FEAT-36), sin base de datos: las usan el servidor
 * al grabar y las pantallas al anunciar cómo queda, para que lo que se anuncia
 * sea lo que pasa. Cómo queda una cuota que cambia de precio es de todas, y vive en
 * `feeAmount.ts`.
 */

import { formatCurrency } from "@/lib/utils";
import { creditGivenBy, feeAtPrice, TOLERANCE } from "@/lib/feeAmount";

/**
 * Lo que se le cobra de la salida, sin los descuentos que se le hicieron: a quien no
 * asiste, lo que «se cobra igual». Con un descuento en el medio, la cuota vale eso más
 * el descuento (ver `feeAtPrice`).
 */
export function netChargeOf(collected: { discount: number }, originalAmount: number) {
    return Math.max(0, originalAmount - collected.discount);
}

/** Lo que una persona de la salida tiene hoy, para anunciar un cambio de precio. */
export type ParticipantMoney = {
    capital: number;
    cash: number;
    originalAmount: number;
};

/**
 * Lo que dice «Cómo quedan las cuotas» al cambiar el precio de una salida. Agrupa por
 * lo que le pasa a cada uno y por el monto, para decir «26 quedan debiendo $ 2.000
 * cada uno» en lugar de 26 renglones.
 */
export function priceChangeSummary(going: ParticipantMoney[], absentOwed: number, newPrice: number) {
    type Kind = "owesAll" | "owesMore" | "owesRest" | "credit" | "lessCredit" | "settled";
    const groups = new Map<string, { kind: Kind; amount: number; count: number }>();
    let owedAfter = absentOwed;
    let creditAdded = 0;

    for (const p of going) {
        const after = feeAtPrice(p, newPrice);
        const creditBefore = creditGivenBy(p, p.originalAmount);
        const creditDelta = after.credit - creditBefore;
        owedAfter += after.remaining;

        let kind: Kind;
        let amount: number;
        if (creditDelta > TOLERANCE) {
            kind = "credit";
            amount = creditDelta;
            creditAdded += creditDelta;
        } else if (creditDelta < -TOLERANCE) {
            kind = "lessCredit";
            amount = -creditDelta;
        } else if (after.remaining > TOLERANCE) {
            // Quién era: el que no había pagado nada, el que había pagado todo o una parte.
            const owedBefore = p.originalAmount - Math.min(p.capital, p.originalAmount);
            kind = p.capital <= TOLERANCE ? "owesAll" : owedBefore > TOLERANCE ? "owesRest" : "owesMore";
            amount = after.remaining;
        } else {
            kind = "settled";
            amount = 0;
        }
        const key = `${kind}:${Math.round(amount * 100)}`;
        const group = groups.get(key) ?? { kind, amount, count: 0 };
        group.count += 1;
        groups.set(key, group);
    }

    const lines = [...groups.values()]
        .sort((a, b) => b.count - a.count)
        .map((g) => ({ kind: g.kind, text: groupText(g.kind, g.count, `$${formatCurrency(g.amount)}`) }));

    return { lines, owedAfter, creditAdded };
}

function groupText(kind: string, count: number, money: string): string {
    const one = count === 1;
    const each = one ? "" : " cada uno";
    switch (kind) {
        case "owesAll":
            return one ? `Uno que no pagó debe ${money}.` : `Los ${count} que no pagaron deben ${money}${each}.`;
        case "owesMore":
            return one ? `Uno que ya pagó queda debiendo ${money}.` : `Los ${count} que ya pagaron quedan debiendo ${money}${each}.`;
        case "owesRest":
            return one ? `Uno que pagó una parte queda debiendo ${money}.` : `Los ${count} que pagaron una parte quedan debiendo ${money}${each}.`;
        case "credit":
            return one ? `Uno que ya pagó tiene ${money} a favor.` : `Los ${count} que ya pagaron tienen ${money} a favor${each}.`;
        case "lessCredit":
            return one ? `A uno se le descuentan ${money} del saldo a favor.` : `A ${count} se les descuentan ${money} del saldo a favor${each}.`;
        default:
            return one ? "Uno queda saldado." : `Los ${count} quedan saldados.`;
    }
}
