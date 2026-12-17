"use client";

import { Receipt } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CreditPaymentTag } from "@/components/financials/CreditPaymentTag";
import { PaymentPager, usePages } from "@/components/financials/PaymentPager";
import { ReceiptDownloadButton } from "@/components/financials/ReceiptDownloadButton";
import { formatDate } from "@/lib/dates";
import type { PaymentRow } from "@/lib/paymentRows";

const PAGE_SIZE = 10;
const formatter = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

/** «Historial y Recibos»: un renglón por pago, del más nuevo al más viejo (FIN-39). */
export function PaymentHistory({ payments }: { payments: PaymentRow[] }) {
    const { visible, page, totalPages, goTo, listTop } = usePages(payments, PAGE_SIZE);

    return (
        <section className="space-y-6 pt-6">
            <div className="flex items-center justify-between px-2">
                <h3 ref={listTop} className="text-2xl font-black tracking-tight flex items-center gap-2 scroll-mt-28">
                    <Receipt size={24} className="text-emerald-500" /> Historial y Recibos
                </h3>
            </div>

            <Card className="p-0 border-y-0 border-r-0 border-l-4 border-l-emerald-500 shadow-2xl bg-card rounded-[2.5rem] overflow-hidden">
                <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border/50 text-left bg-muted/30">
                                <th className="p-6 text-xs font-black uppercase tracking-widest text-muted-foreground">Alumno / Concepto</th>
                                <th className="p-6 text-xs font-black uppercase tracking-widest text-muted-foreground">Fecha de Pago</th>
                                <th className="p-6 text-xs font-black uppercase tracking-widest text-muted-foreground text-right">Monto</th>
                                <th className="p-6 text-xs font-black uppercase tracking-widest text-muted-foreground text-center">Recibo</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/30">
                            {visible.map(payment => (
                                <tr key={payment.id} className="hover:bg-muted/10 transition-colors group">
                                    <td className="p-6">
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase mb-0.5">{payment.studentName}</p>
                                        <p className="font-black">{payment.label}</p>
                                        {payment.withCredit && <CreditPaymentTag />}
                                    </td>
                                    <td className="p-6">
                                        <span className="text-muted-foreground font-medium">{formatDate(payment.date, "moment", "numericFull")}</span>
                                    </td>
                                    <td className="p-6 text-right">
                                        <span className="font-black text-emerald-600">
                                            {formatter.format(payment.amount)}
                                        </span>
                                    </td>
                                    <td className="p-6 text-center">
                                        {payment.withCredit ? <span className="text-muted-foreground">—</span> : (
                                            <ReceiptDownloadButton
                                                paymentId={payment.id}
                                                variant="ghost"
                                                className="hover:bg-emerald-500/10 text-emerald-600 rounded-xl"
                                            />
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Celular: una lista, como en Movimientos. La tabla no entra, y lo que quedaba
                    afuera era el final del monto y el recibo. */}
                <ul className="sm:hidden divide-y divide-border/30">
                    {visible.map(payment => (
                        <li key={payment.id} className="px-5 pt-4 pb-1.5">
                            <p className="text-[10px] font-bold text-muted-foreground uppercase mb-0.5">{payment.studentName}</p>
                            <div className="flex items-start justify-between gap-3">
                                <p className="text-sm font-black leading-snug min-w-0 text-balance">{payment.label}</p>
                                <p className="text-sm font-black leading-snug text-emerald-600 whitespace-nowrap">
                                    {formatter.format(payment.amount)}
                                </p>
                            </div>
                            <div className="flex items-center justify-between gap-2 min-h-11">
                                <span className="text-xs text-muted-foreground font-medium">{formatDate(payment.date, "moment", "numericFull")}</span>
                                {payment.withCredit ? <CreditPaymentTag /> : (
                                    <ReceiptDownloadButton
                                        paymentId={payment.id}
                                        variant="ghost"
                                        className="min-h-11 px-3 -mr-3 text-xs font-bold hover:bg-emerald-500/10 text-emerald-600 rounded-xl"
                                    />
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
                {totalPages > 1 && (
                    <div className="p-4 sm:p-6 border-t border-border/50">
                        <PaymentPager page={page} totalPages={totalPages} goTo={goTo} />
                    </div>
                )}
            </Card>
        </section>
    );
}
