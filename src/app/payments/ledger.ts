import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { expenseLabel, incomeLabel } from "@/lib/cashCategories";
import { formatFeeLabel } from "@/lib/utils";

/**
 * Los Movimientos de Finanzas, de a una página (ARQ-19).
 *
 * Antes la página traía la caja entera —pago, cuota, alumno y curso de cada asiento— y
 * en memoria sumaba el mes, buscaba y cortaba veinte renglones. Tardaba ocho segundos y
 * crecía con cada cobro. Ahora cada cosa lee lo suyo: los indicadores, el mes; la tabla,
 * sus veinte; el buscador, sólo los textos.
 */

/** Lo que usa un renglón de la tabla. */
const MOVEMENT = {
    id: true, date: true, amount: true, type: true, status: true, method: true,
    description: true, operatorId: true, paymentId: true, expenseId: true, miscIncomeId: true,
    payment: {
        select: {
            status: true, method: true, amount: true, notes: true, feeId: true,
            discount: true, discountReason: true, discountDetail: true,
            fee: {
                select: {
                    type: true, month: true, year: true, status: true,
                    student: { select: { name: true } },
                    // El curso distingue dos cuotas del mismo mes de un alumno con dos inscripciones (FIN-33).
                    enrollment: { select: { course: { select: { name: true } } } },
                    // La cuota de una salida se nombra con la salida (FEAT-36).
                    outing: { select: { name: true } }
                }
            }
        }
    },
    expense: { select: { description: true, category: true, ticketNumber: true, recipient: { select: { name: true } } } },
    miscIncome: { select: { description: true, category: true, ticketNumber: true, student: { select: { name: true } } } }
} satisfies Prisma.TransactionSelect;

export type Movement = Prisma.TransactionGetPayload<{ select: typeof MOVEMENT }>;

// El `id` desempata: con dos asientos del mismo instante, sin él un renglón podía salir
// en dos páginas y otro en ninguna.
const NEWEST_FIRST: Prisma.TransactionOrderByWithRelationInput[] = [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }];

/**
 * Qué asientos se muestran: los que movieron plata, y dos que valen $0.
 *
 * - **La aplicación de saldo a favor** —la plata entró antes, cuando se cobró de más—,
 *   porque es el único movimiento en $0 sobre el que hay algo que hacer: mientras
 *   exista, el pago original no se puede anular. Se reconoce por estructura y no por el
 *   texto. Su contra-asiento queda afuera: comparte pago, tipo e importe con el
 *   original, y se distinguen porque al anular el original queda VOIDED y el
 *   contra-asiento nace VALID. El original tachado ya dice que se anuló. Ver FIN-11.
 * - **El descuento del 100%**: es la única huella en la caja de quién perdonó la cuota,
 *   y desde acá se anula. Ver FIN-32.
 *
 * La secretaría no ve lo que sale de la caja (SEC-03).
 */
function shown(instituteId: string, isSecretary: boolean): Prisma.TransactionWhereInput {
    return {
        instituteId,
        ...(isSecretary && { type: { notIn: ["EXPENSE", "PAYROLL"] }, expenseId: null }),
        OR: [
            { amount: { not: 0 } },
            { type: "PAYMENT", payment: { discount: { gt: 0 } } },
            { type: "ADJUSTMENT", payment: { method: "SALDO" }, NOT: { status: "VALID", payment: { status: "VOIDED" } } }
        ]
    };
}

export function isCreditApplication(t: Movement): boolean {
    return t.type === "ADJUSTMENT" && t.payment?.method === "SALDO"
        && !(t.payment.status === "VOIDED" && t.status === "VALID");
}

export function isFullDiscount(t: Movement): boolean {
    return t.type === "PAYMENT" && t.amount === 0 && (t.payment?.discount ?? 0) > 0;
}

/** Los textos de un asiento: lo que se muestra de él y lo que se busca. */
interface MovementText {
    type: string;
    description: string | null;
    payment: {
        notes: string | null;
        fee: {
            type: string; month: number; year: number;
            student: { name: string } | null;
            enrollment: { course: { name: string } } | null;
            outing: { name: string } | null;
        };
    } | null;
    expense: { description: string; category: string; recipient: { name: string } | null } | null;
    miscIncome: { description: string; category: string; student: { name: string } | null } | null;
}

/**
 * Qué muestra cada fila de Movimientos, por partes: el concepto, a quién corresponde y
 * dónde. Antes era un solo título —«Cuota Octubre 2026 - Paz…»— sin el curso, y dos
 * cobros del mismo mes en dos inscripciones del mismo alumno se leían idénticos
 * (FIN-33). El contra-asiento de una anulación lleva el pago, el gasto o el ingreso que
 * anula, así que se describe con sus datos: «ANULACIÓN · Matrícula 2026», con el alumno
 * y el curso debajo.
 */
export function describeMovement(t: MovementText): { concept: string; who: string | null; where: string | null } {
    const fee = t.payment?.fee;
    if (fee?.student) {
        return {
            concept: formatFeeLabel(fee.type, fee.month, fee.year, fee.outing?.name),
            who: fee.student.name,
            where: fee.enrollment?.course.name ?? null
        };
    }
    const expense = t.expense;
    if (expense) {
        // Los sueldos se cargan como gasto de categoría "Payroll" (createExpenseAction).
        if (expense.category === "Payroll") {
            return { concept: expense.description || "Pago de sueldo", who: expense.recipient?.name ?? null, where: null };
        }
        const recipient = expense.recipient?.name ?? null;
        const category = expenseLabel(expense.category);
        return { concept: expense.description, who: recipient ?? category, where: recipient ? category : null };
    }
    const income = t.miscIncome;
    if (income) {
        if (income.category === "ADELANTO") {
            return { concept: "Adelanto de pago", who: income.student?.name ?? null, where: null };
        }
        return { concept: income.description, who: income.student?.name ?? null, where: incomeLabel(income.category) };
    }
    return { concept: (t.description || "").split(" - Motivo: ")[0], who: null, where: null };
}

/** El concepto, a quién y dónde, en un solo texto: lo usan el buscador y el cartel de anular. */
export function movementTitle({ concept, who, where }: ReturnType<typeof describeMovement>): string {
    return [concept, who, where].filter(Boolean).join(" - ");
}

/** La nota: el motivo de una anulación, la que se escribió al cobrar, o el detalle de un adelanto. */
export function movementNote(t: MovementText): string | null {
    const reason = (t.description || "").split(" - Motivo: ")[1];
    return reason
        ?? (t.type === "PAYMENT" ? t.payment?.notes || null : null)
        ?? (t.type === "MISC_INCOME" && t.miscIncome?.category === "ADELANTO" ? t.miscIncome.description || null : null);
}

/** Quién lo registró. Sin operador es la carga inicial; el que ya no está activo no se nombra. */
export function operatorNameOf(operatorId: string | null, names: Record<string, string>): string | undefined {
    return operatorId ? names[operatorId] : "Sistema";
}

const plain = (text: string | null | undefined) =>
    (text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Los asientos cuyo texto contiene lo buscado.
 *
 * Se busca sobre lo que se lee en la fila —«Cuota Octubre 2026 - Paz»—, que lo arma
 * `describeMovement` y no está escrito en ninguna columna. Repetir esa regla en SQL es
 * tener dos que un día dicen distinto, así que se traen **sólo los textos**, en una sola
 * consulta, y se compara acá. Los renglones enteros se leen después, los veinte.
 */
async function matchingIds(instituteId: string, search: string, operators: Record<string, string>): Promise<Set<string>> {
    const rows = await prisma.$queryRaw<{
        id: string; type: string; description: string | null; operatorId: string | null;
        notes: string | null; feeType: string | null; month: number; year: number;
        student: string | null; course: string | null; outing: string | null;
        expense: string | null; expenseCategory: string | null; expenseTicket: string | null; recipient: string | null;
        income: string | null; incomeCategory: string | null; incomeTicket: string | null; incomeStudent: string | null;
    }[]>`
        SELECT t."id", t."type"::text AS "type", t."description", t."operatorId",
               p."notes", f."type"::text AS "feeType", f."month", f."year",
               s."name" AS "student", c."name" AS "course", o."name" AS "outing",
               e."description" AS "expense", e."category" AS "expenseCategory", e."ticketNumber" AS "expenseTicket", r."name" AS "recipient",
               m."description" AS "income", m."category" AS "incomeCategory", m."ticketNumber" AS "incomeTicket", ms."name" AS "incomeStudent"
          FROM "Transaction" t
          LEFT JOIN "Payment" p ON p."id" = t."paymentId"
          LEFT JOIN "Fee" f ON f."id" = p."feeId"
          LEFT JOIN "Student" s ON s."id" = f."studentId"
          LEFT JOIN "Enrollment" en ON en."id" = f."enrollmentId"
          LEFT JOIN "Course" c ON c."id" = en."courseId"
          LEFT JOIN "Outing" o ON o."id" = f."outingId"
          LEFT JOIN "Expense" e ON e."id" = t."expenseId"
          LEFT JOIN "User" r ON r."id" = e."recipientId"
          LEFT JOIN "MiscellaneousIncome" m ON m."id" = t."miscIncomeId"
          LEFT JOIN "Student" ms ON ms."id" = m."studentId"
         WHERE t."instituteId" = ${instituteId}`;

    const query = plain(search);
    return new Set(rows.filter((row) => {
        const text: MovementText = {
            type: row.type,
            description: row.description,
            payment: row.feeType === null ? null : {
                notes: row.notes,
                fee: {
                    type: row.feeType, month: row.month, year: row.year,
                    student: row.student === null ? null : { name: row.student },
                    enrollment: row.course === null ? null : { course: { name: row.course } },
                    outing: row.outing === null ? null : { name: row.outing }
                }
            },
            expense: row.expenseCategory === null ? null : {
                description: row.expense ?? "", category: row.expenseCategory,
                recipient: row.recipient === null ? null : { name: row.recipient }
            },
            miscIncome: row.incomeCategory === null ? null : {
                description: row.income ?? "", category: row.incomeCategory,
                student: row.incomeStudent === null ? null : { name: row.incomeStudent }
            }
        };
        return [
            movementTitle(describeMovement(text)),
            movementNote(text),
            row.expenseTicket || row.incomeTicket,
            operatorNameOf(row.operatorId, operators),
            row.recipient
        ].some((part) => plain(part).includes(query));
    }).map((row) => row.id));
}

/** Una página de Movimientos, del más nuevo al más viejo, y cuántas hay. */
export async function movementsPage({ instituteId, isSecretary, search, page, perPage, operators }: {
    instituteId: string;
    isSecretary: boolean;
    search: string;
    page: number;
    perPage: number;
    /** El nombre de cada usuario activo: también se busca por quién lo cargó. */
    operators: Record<string, string>;
}): Promise<{ movements: Movement[]; totalPages: number }> {
    const where = shown(instituteId, isSecretary);
    const skip = Math.max(0, Math.floor(page) - 1) * perPage;

    if (search) {
        const [all, matching] = await Promise.all([
            prisma.transaction.findMany({ where, select: { id: true }, orderBy: NEWEST_FIRST }),
            matchingIds(instituteId, search, operators)
        ]);
        const found = all.filter((t) => matching.has(t.id));
        const movements = await prisma.transaction.findMany({
            where: { instituteId, id: { in: found.slice(skip, skip + perPage).map((t) => t.id) } },
            select: MOVEMENT, orderBy: NEWEST_FIRST
        });
        return { movements, totalPages: Math.ceil(found.length / perPage) };
    }

    const [movements, total] = await Promise.all([
        prisma.transaction.findMany({ where, select: MOVEMENT, orderBy: NEWEST_FIRST, skip, take: perPage }),
        prisma.transaction.count({ where })
    ]);
    return { movements, totalPages: Math.ceil(total / perPage) };
}

/** Los asientos vigentes de un mes, con lo justo para sumar los indicadores. */
export function monthMovements(instituteId: string, { first, next }: { first: Date; next: Date }) {
    return prisma.transaction.findMany({
        where: { instituteId, status: "VALID", date: { gte: first, lt: next } },
        select: {
            type: true, amount: true, method: true, operatorId: true,
            payment: { select: { discount: true, surcharge: true } }
        }
    });
}
