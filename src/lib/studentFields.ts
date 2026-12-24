import type { Prisma } from "@prisma/client";

/**
 * Los datos de la ficha de un alumno: los que se ven y se editan en la ficha, en
 * «Mi perfil» y en el formulario que se manda por enlace. Las tres pantallas
 * leen esta lista, así un campo nuevo de la ficha se suma en un solo lugar.
 *
 * **Lo que una página le pasa a un componente del navegador viaja entero**,
 * aunque en pantalla se vea sólo el nombre. Pedir la fila completa mandaba
 * también la contraseña cifrada, y el formulario por enlace se abre sin ingresar
 * (SEC-15). Por eso una página pide los campos que usa: `npm run lint:datos`,
 * que va en el build, frena la que trae la contraseña.
 */
export const STUDENT_PROFILE_FIELDS = {
    name: true,
    email: true,
    phone: true,
    birthDate: true,
    dni: true,
    address: true,
    schoolInfo: true,
    registeredLevel: true,
    guardian1Name: true,
    guardian1Relation: true,
    guardian1Phone: true,
    guardian1Email: true,
    guardian2Name: true,
    guardian2Relation: true,
    guardian2Phone: true,
    guardian2Email: true,
} satisfies Prisma.StudentSelect;
