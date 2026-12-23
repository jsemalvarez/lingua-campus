/**
 * Los campos de las pantallas del borrador (FEAT-40): los mismos de Salidas, a 44 px de alto.
 * El `color-scheme` es por los íconos de fecha y hora, que los dibuja el navegador: sin
 * eso salen negros sobre el fondo oscuro.
 */
export const inputClass =
    "dark:[color-scheme:dark] w-full h-11 px-3.5 rounded-lg border border-input bg-background/50 text-sm font-medium outline-none transition-colors focus:ring-2 focus:ring-primary/30 focus:border-primary disabled:opacity-50";

export const labelClass = "text-sm font-semibold";
export const hintClass = "text-xs leading-relaxed text-muted-foreground";

/** Los botones chicos de esas pantallas: «Usar», «Agregar un día», «Sumar un alumno». */
export const miniButtonClass =
    "inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 rounded-lg border border-input bg-transparent text-xs font-bold transition-colors hover:border-foreground/40 hover:bg-muted/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 disabled:pointer-events-none";
