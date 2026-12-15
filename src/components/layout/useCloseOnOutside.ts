"use client";

import { useEffect, type RefObject } from "react";

/**
 * Cierra un menú desplegable de la barra de arriba al tocar fuera de él o con Escape.
 *
 * Reemplaza al fondo invisible `fixed inset-0` que usaban los menús: la barra
 * tiene `backdrop-filter` (la clase `glass`), y eso hace que un hijo `fixed`
 * quede encerrado en la barra y no cubra la pantalla. Así, tocar la página no
 * cerraba el menú. Escuchar el toque en todo el documento no depende de eso.
 */
export function useCloseOnOutside(ref: RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
    useEffect(() => {
        if (!open) return;
        const onPointerDown = (e: PointerEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) onClose();
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("pointerdown", onPointerDown);
        window.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [ref, open, onClose]);
}
