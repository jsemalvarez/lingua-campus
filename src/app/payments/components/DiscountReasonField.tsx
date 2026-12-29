"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import { DISCOUNT_DETAIL_MAX, type DiscountReason } from "@/lib/discountReasons";

/**
 * El motivo del descuento (FIN-13): se elige con un toque, y «Otro» pide escribirlo. Es
 * el mismo en todos los formularios que descuentan.
 */
export function DiscountReasonField({ options, reason, detail, onReason, onDetail }: {
    options: { code: DiscountReason; label: string }[];
    reason: DiscountReason | null;
    detail: string;
    onReason: (reason: DiscountReason) => void;
    onDetail: (detail: string) => void;
}) {
    const id = useId();
    return (
        <div className="space-y-2 animate-in fade-in slide-in-from-top-1">
            <span id={`${id}-label`} className="block text-sm font-semibold">Motivo del descuento</span>
            <div role="group" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
                {options.map(({ code, label }) => {
                    const on = reason === code;
                    return (
                        <button
                            key={code}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onReason(code)}
                            className={cn(
                                "min-h-11 sm:min-h-9 rounded-full border px-3.5 text-[13px] font-semibold transition-colors",
                                on
                                    ? "border-emerald-700 bg-emerald-700 text-white"
                                    : "border-input bg-background/50 text-foreground/80 hover:border-emerald-600 hover:text-foreground"
                            )}
                        >
                            {label}
                        </button>
                    );
                })}
            </div>
            {reason === "OTRO" && (
                <input
                    type="text"
                    autoFocus
                    autoComplete="off"
                    aria-label="Por qué se descuenta"
                    placeholder="¿Por qué se descuenta?"
                    maxLength={DISCOUNT_DETAIL_MAX}
                    value={detail}
                    onChange={(e) => onDetail(e.target.value)}
                    className="w-full px-4 py-2 rounded-lg border border-input bg-background/50 text-sm outline-none shadow-sm focus:ring-2 focus:ring-emerald-500/20"
                />
            )}
        </div>
    );
}
