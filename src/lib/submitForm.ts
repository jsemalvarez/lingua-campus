import type { FormEvent } from "react";

/**
 * Para el `onSubmit` de un formulario que lee sus campos con `FormData`.
 *
 * **No usar `<form action={…}>` para cobrar.** React 19 vacía el formulario apenas
 * termina la acción, haya salido bien o mal: con un error, la forma de pago volvía sola
 * a «Efectivo» y la nota se borraba, así que corregir y confirmar asentaba una
 * transferencia como efectivo (BUG-45). Con `onSubmit` no se toca nada: lo que se
 * limpia, lo limpia el formulario cuando el cobro quedó grabado.
 */
export function submitForm(handler: (data: FormData) => void) {
    return (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        handler(new FormData(event.currentTarget));
    };
}
