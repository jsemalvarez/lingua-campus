"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Donde está «Finalizar Curso», al pie del curso. Cuando se finaliza, ahí mismo
 * aparece el resultado y lo que sigue: la tarjeta de arriba queda lejos de quien
 * acaba de cerrarlo. A quien abre un curso ya terminado no se le muestra dos veces:
 * le alcanza con la de arriba.
 */
export function FinishCourseSection({ isFinished, finished, children }: {
    isFinished: boolean;
    /** Lo que se ve recién finalizado. */
    finished: React.ReactNode;
    /** El bloque de finalizar. */
    children: React.ReactNode;
}) {
    // Si se vio abierto y ahora está terminado, se finalizó desde esta pantalla.
    const [seenOpen, setSeenOpen] = useState(!isFinished);
    if (!isFinished && !seenOpen) setSeenOpen(true);
    const justFinished = isFinished && seenOpen;

    // El botón que tenía el foco ya no está: pasa al resultado, que así queda a la vista.
    const result = useRef<HTMLDivElement>(null);
    useEffect(() => { if (justFinished) result.current?.focus(); }, [justFinished]);

    if (!isFinished) return children;
    if (!justFinished) return null;
    return <div ref={result} tabIndex={-1} className="outline-hidden">{finished}</div>;
}
