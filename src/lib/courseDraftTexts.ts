import { listInWords } from "@/lib/courseDraft";
import { formatCurrency } from "@/lib/utils";

/*
 * Los textos del curso que sigue (FEAT-40) que dependen de los datos. Los que dicen
 * dos pantallas están acá para que los digan igual.
 */

/**
 * «Empezá a armar el de 2027 con estos alumnos. Queda en borrador hasta que lo
 * publiques.» Un cuatrimestral puede seguir en el mismo año: ahí decir el año no
 * aclara nada.
 */
export function startNextSentence({ courseYear, year, total }: { courseYear: number; year: number; total: number }): string {
    return `Empezá a armar ${year === courseYear ? "el próximo" : `el de ${year}`}${total > 0 ? " con estos alumnos" : ""}. Queda en borrador hasta que lo publiques.`;
}

/**
 * Debajo de la matrícula de un borrador: si es la que se está cobrando ese año y, si
 * no, cuál es. Va con el monto que se está escribiendo, no con el guardado. Cuando
 * todavía no se cobró ninguna de ese año, la referencia es la del curso anterior.
 */
export function enrollmentPriceHint({ price, year, usual, previous }: {
    price: number;
    year: number;
    usual: number | null;
    previous: { year: number; price: number } | null;
}): string {
    if (usual !== null) {
        return usual === price ? `La que se está cobrando para ${year}.` : `Para ${year} se está cobrando $${formatCurrency(usual)}.`;
    }
    if (previous && previous.price > 0) return `En ${previous.year}: $${formatCurrency(previous.price)}`;
    return "Si el curso no la cobra, dejala vacía.";
}

/** «3 ya tienen la matrícula 2027, que queda en este curso.» */
export function linkedFeesSentence(linked: number, year: number): string {
    return `${linked === 1 ? "1 ya tiene" : `${linked} ya tienen`} la matrícula ${year}, que queda en este curso.`;
}

/**
 * «A los otros 5 se les emite la de $50.000. La familia la ve en «Próximos pagos»
 * hasta que empiece el curso.» Sin familias cargadas —un curso de adultos— la ve el
 * alumno. Si el curso ya empezó, la matrícula es deuda desde hoy (FIN-38) y lo de
 * «Próximos pagos» no va. La matrícula se nombra acá salvo que ya la haya nombrado
 * la frase de arriba, la de los que la tienen.
 */
export function issuedFeesSentence({ linked, issued, year, price, hasFamilies, started }: {
    linked: number;
    issued: number;
    year: number;
    price: number;
    hasFamilies: boolean;
    started: boolean;
}): string {
    const who = linked > 0
        ? (issued === 1 ? "Al otro se le emite" : `A los otros ${issued} se les emite`)
        : (issued === 1 ? "A 1 alumno se le emite" : `A los ${issued} se les emite`);
    const seenBy = hasFamilies ? "La familia la ve" : issued === 1 ? "La ve" : "La ven";
    const where = started ? "" : ` ${seenBy} en «Próximos pagos» hasta que empiece el curso.`;
    return `${who} la ${linked > 0 ? "" : `matrícula ${year} `}de $${formatCurrency(price)}.${where}`;
}

/** «ven los 8 alumnos, sus familias y Laura Benítez», con el verbo que corresponde. */
export function whoSeesIt({ students, hasFamilies, teacher }: { students: number; hasFamilies: boolean; teacher: string }): string {
    if (students === 0) return `ve ${teacher}`;
    const people = students === 1
        ? ["el alumno", ...(hasFamilies ? ["su familia"] : [])]
        : [`los ${students} alumnos`, ...(hasFamilies ? ["sus familias"] : [])];
    return `ven ${listInWords([...people, teacher])}`;
}
