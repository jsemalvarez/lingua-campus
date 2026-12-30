/**
 * Por qué se descuenta algo al cobrar (FIN-13).
 *
 * Es una lista corta y no un texto libre: de los 1.152 descuentos de 2026, 1.067 eran
 * el mismo, el de pagar en efectivo, y a mano nadie lo escribe igual dos veces. Los
 * demás motivos salen de las notas que sí se habían escrito. «Otro» pide decir cuál.
 *
 * Los códigos quedan guardados en `Payment.discountReason`: el nombre se puede cambiar,
 * el código no.
 */
const LABELS = {
    EFECTIVO: "Pago en efectivo",
    CONTADO: "Pago contado",
    HERMANOS: "Hermanos",
    BECA: "Beca",
    MES_INCOMPLETO: "Mes incompleto",
    OTRO: "Otro",
} as const;

export type DiscountReason = keyof typeof LABELS;

export const DISCOUNT_DETAIL_MAX = 120;

export function discountReasonLabel(reason: string | null | undefined): string | null {
    return LABELS[reason as DiscountReason] ?? null;
}

/** Lo que define qué motivos tienen sentido en un cobro. */
interface Collection {
    /** El tipo de la cuota; vacío si todavía no se eligió. */
    feeType?: string | null;
    method: string;
}

/**
 * Los motivos que se pueden elegir. Se ofrecen sólo los que pueden ser ciertos: «Pago en
 * efectivo» no aparece en una transferencia, ni «Mes incompleto» en una matrícula.
 */
export function discountReasons({ feeType, method }: Collection): { code: DiscountReason; label: string }[] {
    const codes: DiscountReason[] = [];
    if (feeType === "FULL_COURSE") codes.push("CONTADO");
    if (method === "EFECTIVO") codes.push("EFECTIVO");
    codes.push("HERMANOS", "BECA");
    if (feeType === "MONTHLY") codes.push("MES_INCOMPLETO");
    codes.push("OTRO");
    return codes.map((code) => ({ code, label: LABELS[code] }));
}

/**
 * Por qué un descuento no se puede grabar así, o `null` si se puede. Como
 * `paymentProblem`: la pantalla lo dice y el servidor lo hace cumplir.
 */
export function discountReasonProblem(
    { discount, reason, detail }: { discount: number; reason: string | null; detail: string | null },
    collection: Collection
): string | null {
    if (discount <= 0) return null;
    if (!discountReasons(collection).some((r) => r.code === reason)) return "Elegí el motivo del descuento.";
    if (reason === "OTRO" && !detail?.trim()) return "Escribí por qué se descuenta.";
    return null;
}

/** Lo que se graba en el pago: nada si no hubo descuento, y el detalle sólo con «Otro». */
export function discountReasonData({ discount, reason, detail }: { discount: number; reason: string | null; detail: string | null }) {
    if (discount <= 0) return { discountReason: null, discountDetail: null };
    return {
        discountReason: reason,
        discountDetail: reason === "OTRO" ? detail?.trim().slice(0, DISCOUNT_DETAIL_MAX) || null : null,
    };
}
