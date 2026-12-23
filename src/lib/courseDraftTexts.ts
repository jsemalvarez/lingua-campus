import { listInWords } from "@/lib/courseDraft";
import { formatCurrency } from "@/lib/utils";

/**
 * Lo que se avisa antes de que un curso exista para las familias (FEAT-40). Lo
 * dicen dos pantallas —publicar un borrador y sumar alumnos a un curso publicado— y
 * tienen que decirlo igual.
 */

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
