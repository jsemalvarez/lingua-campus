import prisma from "@/lib/prisma";
import { collectedOf, creditGivenBy } from "@/lib/feeAmount";
import { COURSE_MEMBER_STATUSES } from "@/lib/enrollmentStatus";
import { NOT_DELETED, STUDENT_STATUS } from "@/lib/studentStatus";
import { dayKey, formatDate, formatDayRange, instituteMonth, instituteToday, instituteTodayKey } from "@/lib/dates";

// Medio centavo, por los montos en Float (FIN-05).
const TOLERANCE = 0.005;

export type ExamState = "paid" | "part" | "none";

/** Un alumno que rinde, con su plata ya repartida. */
export type ExamRow = {
    feeId: string;
    studentId: string;
    name: string;
    course: string;
    state: ExamState;
    /** La plata que entró para el examen, sin recargos ni lo que pasó al saldo a favor. */
    collected: number;
    discount: number;
    remaining: number;
    /** «09/12», o «3 pagos, último 09/12». Sólo si ya pagó todo. */
    paidWhen: string | null;
};

export type ExamCourse = {
    id: string;
    name: string;
    hasDate: boolean;
    /** «vie 18 dic», sólo cuando los cursos no rinden todos el mismo día. */
    examDay: string | null;
    students: ExamRow[];
    /** Lo que falta cobrarle al curso. La secretaría no ve sumas: le llega `null`. */
    owed: number | null;
};

/** Un renglón de «A revisar»: se resuelve desde la ficha del alumno. */
export type ReviewRow = {
    key: string;
    studentId: string;
    name: string;
    course: string;
    amount: number;
    note: string | null;
};

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "es");
const STATE_ORDER: Record<ExamState, number> = { paid: 0, part: 1, none: 2 };

/**
 * Los pagos del examen final (FEAT-38). Rinde quien tiene el examen emitido y cursa
 * el curso, o lo terminó. El que dejó el curso y lo quedó debiendo va aparte, en
 * «A revisar», y no suma en lo que falta cobrar.
 *
 * El año es el del último examen emitido, no el del calendario: lo que quedó sin pagar
 * del examen de diciembre se sigue viendo en enero, hasta que se cargue el siguiente.
 */
export async function loadExamPayments(instituteId: string, { withTotals }: { withTotals: boolean }) {
    const live = { instituteId, type: "EXAM" as const, status: { not: "CANCELLED" as const } };
    const currentYear = instituteMonth().year;
    const latest = await prisma.fee.aggregate({ where: live, _max: { year: true } });
    const year = latest._max.year ?? currentYear;

    const [fees, courses, deletions] = await Promise.all([
        prisma.fee.findMany({
            where: { ...live, year, student: NOT_DELETED },
            select: {
                id: true,
                studentId: true,
                enrollmentId: true,
                originalAmount: true,
                paidAmount: true,
                student: { select: { name: true } },
                enrollment: { select: { status: true, course: { select: { id: true, name: true, examDate: true } } } },
                payments: {
                    where: { status: "VALID" },
                    select: { amount: true, discount: true, surcharge: true, date: true },
                    orderBy: { date: "asc" }
                }
            }
        }),
        // Lo que falta cargar es del año en curso: con el examen del año pasado en
        // pantalla, los cursos nuevos todavía no tienen nada pendiente.
        year !== currentYear ? [] : prisma.course.findMany({
            // El curso que todavía no empezó rinde el examen del año que viene.
            where: { instituteId, status: "ACTIVE", OR: [{ startDate: null }, { startDate: { lte: instituteToday() } }] },
            select: {
                id: true,
                name: true,
                examPrice: true,
                enrollments: {
                    where: { status: "ACTIVE", student: { status: STUDENT_STATUS.ACTIVE } },
                    select: { id: true, studentId: true, takesExam: true, customExamPrice: true, student: { select: { name: true } } }
                }
            },
            orderBy: { name: "asc" }
        }),
        prisma.feeDeletion.findMany({
            where: { instituteId, type: "EXAM", year, restoredAt: null },
            select: { studentId: true, courseName: true }
        })
    ]);

    const byCourse = new Map<string, { id: string; name: string; examDate: Date | null; students: ExamRow[] }>();
    const left: ReviewRow[] = [];
    const withFee = new Set<string>();

    for (const fee of fees) {
        // Un examen sin inscripción no tiene curso donde mostrarse. No hay ninguno:
        // la inscripción con cuotas no se puede borrar (FIN-23).
        if (!fee.enrollment) continue;
        const { course, status } = fee.enrollment;
        const name = fee.student.name.trim();
        const remaining = Math.max(0, fee.originalAmount - fee.paidAmount);
        if (fee.enrollmentId) withFee.add(fee.enrollmentId);

        if (!(COURSE_MEMBER_STATUSES as readonly string[]).includes(status)) {
            if (remaining > TOLERANCE) {
                left.push({ key: fee.id, studentId: fee.studentId, name, course: course.name, amount: remaining, note: null });
            }
            continue;
        }

        const money = collectedOf(fee.payments);
        const state: ExamState = remaining <= TOLERANCE ? "paid" : money.capital > TOLERANCE ? "part" : "none";
        const last = fee.payments.at(-1);
        const lastDay = last ? formatDate(last.date, "moment", "numericDayMonth") : null;
        const entry = byCourse.get(course.id) ?? { ...course, students: [] };
        entry.students.push({
            feeId: fee.id,
            studentId: fee.studentId,
            name,
            course: course.name,
            state,
            collected: Math.max(0, money.cash - creditGivenBy(money, fee.originalAmount)),
            discount: money.discount,
            remaining,
            paidWhen: state !== "paid" ? null : fee.payments.length > 1 ? `${fee.payments.length} pagos, último ${lastDay}` : lastDay
        });
        byCourse.set(course.id, entry);
    }

    const examDates = [...byCourse.values()].flatMap((c) => (c.examDate ? [c.examDate] : [])).sort((a, b) => a.getTime() - b.getTime());
    const sameDay = examDates.length > 0 && dayKey(examDates[0]) === dayKey(examDates[examDates.length - 1]);

    const loaded = [...byCourse.values()]
        .map((c) => ({ ...c, owed: c.students.reduce((t, s) => t + s.remaining, 0) }))
        .sort((a, b) => b.owed - a.owed || byName(a, b));

    // Los que cursan un curso con el examen cargado y no lo tienen. Quedan afuera el
    // que no paga (su precio es $ 0) y el que tenía la cuota y se la eliminaron con
    // motivo: eso ya se decidió, y está en «Correcciones».
    const deleted = new Set(deletions.map((d) => `${d.studentId}|${d.courseName ?? ""}`));
    const notTaking: ReviewRow[] = courses.filter((c) => byCourse.has(c.id)).flatMap((c) =>
        c.enrollments.flatMap((e) => {
            const amount = e.customExamPrice ?? c.examPrice;
            if (withFee.has(e.id) || amount <= 0) return [];
            if (e.takesExam && deleted.has(`${e.studentId}|${c.name}`)) return [];
            return [{
                key: e.id,
                studentId: e.studentId,
                name: e.student.name.trim(),
                course: c.name,
                amount,
                note: e.takesExam ? "Anotado, sin la cuota emitida" : null
            }];
        })
    );

    const everyone = loaded.flatMap((c) => c.students);
    const owed = loaded.reduce((t, c) => t + c.owed, 0);

    return {
        year,
        dates: examDates.length === 0 ? null : {
            label: sameDay
                ? formatDate(examDates[0], "day", "weekdayDayMonth")
                : formatDayRange(dayKey(examDates[0]), dayKey(examDates[examDates.length - 1])),
            sameDay,
            past: dayKey(examDates[examDates.length - 1]) < instituteTodayKey()
        },
        courses: loaded.map((c): ExamCourse => ({
            id: c.id,
            name: c.name,
            hasDate: c.examDate !== null,
            examDay: c.examDate && !sameDay ? formatDate(c.examDate, "day", "weekdayDayMonthShort") : null,
            students: [...c.students].sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || byName(a, b)),
            owed: withTotals ? c.owed : null
        })),
        // Tienen precio de examen y nadie anotado: los que faltan cargar.
        pending: courses
            .filter((c) => c.examPrice > 0 && c.enrollments.length > 0 && !byCourse.has(c.id))
            .map((c) => ({ id: c.id, name: c.name, students: c.enrollments.length, price: c.examPrice })),
        left: left.sort((a, b) => a.course.localeCompare(b.course, "es") || byName(a, b)),
        notTaking: notTaking.sort((a, b) => a.course.localeCompare(b.course, "es") || byName(a, b)),
        totals: withTotals ? {
            collected: everyone.reduce((t, s) => t + s.collected, 0),
            discount: everyone.reduce((t, s) => t + s.discount, 0),
            owed
        } : null
    };
}

export type ExamPaymentsData = Awaited<ReturnType<typeof loadExamPayments>>;
