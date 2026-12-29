import prisma from "@/lib/prisma";
import { getEmailProvider } from "@/lib/email";
import { errorAlertEmail } from "@/lib/email/templates/errorAlert";
import { formatDate, formatTime } from "@/lib/dates";
import { ERROR_AREAS, type ErrorArea } from "./areas";
import type { ErrorContext } from "./report";

/**
 * El aviso por mail de un problema nuevo en un instituto (ARQ-09).
 *
 * **Sale una vez por problema y por instituto, y sólo si el usuario vio el
 * error.** Un problema conocido que aparece en otro instituto avisa de nuevo,
 * porque ese instituto no sabe que ya está visto. Lo que falló por detrás sin
 * cartel va sólo al panel.
 *
 * **Lo que marca «ya avisado» es `ErrorIssueScope.notifiedAt`, no «primera vez
 * en este instituto».** Si la primera falla fue silenciosa y la segunda terminó
 * en un cartel, la que importa es la segunda: con «primera vez» no avisaría nunca.
 *
 * **Un problema marcado como resuelto que vuelve a pasar avisa otra vez.**
 * `reportError` lo reabre y vacía esos `notifiedAt`: el arreglo no alcanzó, y eso
 * no puede quedar sumándose en silencio.
 *
 * A dónde va: `ERROR_ALERT_EMAIL`. Sin esa variable no sale nada, que es lo que
 * conviene en local y en cualquier entorno que no la configuró a propósito.
 */

const ACTION_LABELS: Record<string, string> = {
    "inscripcion.crear": "Inscribirse",
    "inscripcion.manejar-choque": "Inscribirse (ya estaba registrado)",
    "asistencia.guardar": "Guardar asistencia",
    "asistencia.escanear-qr": "Marcar asistencia con QR",
    "practica.chat": "Chat con IA",
    "practica.evaluar": "Evaluar pronunciación",
    "practica.audio": "Escuchar el audio de la práctica",
    "practica.generar-frases": "Generar frases de speaking",
    "practica.generar-listening": "Generar el listening",
    "practica.generar-preguntas": "Generar las preguntas del listening",
    "practica.generar-borrador": "Generar la práctica de la clase",
    "practica.guardar-sesion": "Guardar la sesión de práctica",
    "practica.completar-sesion": "Completar la sesión con el repaso",

    "clase.crear": "Crear una clase",
    "clase.editar": "Editar una clase",
    "clase.eliminar": "Eliminar una clase",
    "clase.generar-calendario": "Generar las clases del curso",
    "clase.sugerir-palabras": "Sugerir palabras para la clase",
    "clase.generar-ideas": "Generar ideas para la clase",
    "notas.guardar": "Guardar notas",
    "informes.ver-del-alumno": "Ver los informes del alumno",
    "informes.listar-plantillas": "Ver las plantillas de informe",
    "informes.crear-plantilla": "Crear una plantilla de informe",
    "informes.editar-plantilla": "Editar una plantilla de informe",
    "informes.eliminar-plantilla": "Eliminar una plantilla de informe",
    "informes.listar-del-curso": "Ver los informes del curso",
    "informes.vincular-al-curso": "Agregar un informe al curso",
    "informes.desvincular-del-curso": "Quitar un informe del curso",
    "informes.ver-notas": "Abrir la planilla del informe",
    "informes.guardar-notas": "Guardar la planilla del informe",
    "informes.publicar": "Publicar el informe",

    "cobros.registrar": "Registrar un cobro",
    "cobros.registrar-pago-unico": "Registrar el pago del curso completo",
    "cobros.registrar-adelanto": "Registrar un adelanto",
    "cobros.aplicar-saldo": "Aplicar saldo a favor",
    "caja.registrar-ingreso-extra": "Registrar un ingreso extra",
    "cuotas.generar-masivas": "Generar las cuotas del mes",
    "cuotas.contar-del-mes": "Contar las cuotas del mes antes de generarlas",
    "cuotas.eliminar": "Eliminar una cuota",
    "cuotas.actualizar": "Editar una cuota",
    "matriculas.contar-del-ano": "Contar las inscripciones del año",
    "matriculas.generar-masivas": "Generar las matrículas",
    "matriculas.generar-anticipada": "Generar una matrícula anticipada",
    "matriculas.ver-del-alumno": "Ver las matrículas de un alumno",
    "matriculas.cargar-examen-final": "Cargar el examen final del curso",
    "recibos.cargar": "Abrir un recibo",
    "recibos.descargar": "Descargar un recibo",
    "recibos.generar-pdf": "Armar el PDF del recibo",
    "recibos.cargar-logo": "Poner el logo en el recibo",
    "alumnos.cambiar-curso": "Cambiar de curso a un alumno",
    "alumnos.generar-enlace-perfil": "Generar el enlace para completar datos",
    "alumnos.abrir-enlace-perfil": "Abrir el enlace para completar datos",
    "alumnos.completar-perfil": "Completar los datos por enlace",
    "tutores.crear-cuenta": "Crear la cuenta de un tutor",
    "tutores.actualizar": "Editar un tutor",
    "tutores.restablecer-contrasena": "Restablecer la contraseña de un tutor",
    "docentes.crear": "Dar de alta un docente",
    "docentes.actualizar": "Editar un docente",
    "docentes.eliminar": "Dar de baja un docente",
    "docentes.restablecer-contrasena": "Restablecer la contraseña de un docente",
    "sueldos.registrar-pago": "Pagar un sueldo",
    "sueldos.pagar-masivo": "Pagar los sueldos",
    "sueldos.ver-liquidacion": "Ver la liquidación de un docente",
    "sueldos.ver-liquidacion-general": "Ver la liquidación de sueldos",
    "cursos.ordenar": "Ordenar los cursos",
    "cursos.crear-horario": "Crear un horario",

    "mensajes.subir-adjunto": "Adjuntar un archivo a un mensaje",
    "mensajes.abrir-adjunto": "Abrir un adjunto",

    "acceso.revisar-contrasenas": "Revisar las contraseñas por defecto",
    "contrasena.cambiar": "Cambiar la contraseña",
    "perfil.actualizar": "Guardar el perfil",

    "cobros.anular": "Anular un cobro",
    "caja.anular-gasto": "Anular un gasto",
    "caja.anular-ingreso": "Anular un ingreso",
    "alumnos.crear": "Dar de alta un alumno",
    "alumnos.actualizar": "Guardar los datos de un alumno",
    "alumnos.archivar": "Archivar un alumno",
    "alumnos.restaurar": "Restaurar un alumno archivado",
    "alumnos.eliminar": "Eliminar un alumno archivado",
    "cursos.crear": "Crear un curso",
    "cursos.reabrir": "Reabrir un curso finalizado",
    "cursos.guardar-borrador": "Completar un curso en borrador",
    "cursos.sumar-alumnos": "Sumar alumnos a un curso",
    "cursos.sacar-alumno": "Sacar un alumno de un borrador",
    "cursos.sacar-horario": "Sacar un día de un borrador",
    "cursos.copiar-horarios": "Usar los días del curso anterior",
    "cursos.preparar-publicacion": "Revisar un curso antes de publicarlo",
    "cursos.publicar": "Publicar un curso",
    "cursos.descartar-borrador": "Descartar un curso en borrador",
    "instituto.actualizar": "Guardar los datos del instituto",
    "informes.avisar-firmantes": "Avisar a quienes tienen que firmar",
    "informes.avisar-publicacion": "Avisar que se publicó el informe",

    "plataforma.crear-instituto": "Crear un instituto",
    "plataforma.editar-instituto": "Editar un instituto",
    "plataforma.agregar-admin": "Agregar un administrador",
    "plataforma.eliminar-admin": "Eliminar un administrador",
    "plataforma.prender-temporada": "Prender una temática en un instituto",
    "plataforma.apagar-temporada": "Apagar la temática de un instituto",
    "plataforma.prender-temporada-todos": "Prender una temática en todos los institutos",
    "plataforma.apagar-temporada-todos": "Apagar una temática en todos los institutos",
    "contrasena.recuperar": "Pedir recuperar la contraseña",
    "contrasena.recuperar-enviar": "Mandar el correo para recuperar la contraseña",
    "inscripcion.avisar-campana": "Avisar de la inscripción en la campanita",
    "inscripcion.enviar-correo": "Mandar el correo de la inscripción",
    "mensajes.vista-previa-enlace": "Armar la vista previa de un enlace",
    "plataforma.manifest": "Armar el ícono de la app del instituto",
    "plataforma.limpiar-errores": "Borrar los errores viejos (cron diario)",
    "plataforma.cambiar-estado-error": "Marcar un error como resuelto o reabrirlo",
};

const ROLE_LABELS: Record<string, string> = {
    STUDENT: "Un alumno",
    GUARDIAN: "Una familia",
    TEACHER: "Un docente",
    SECRETARY: "Secretaría",
    ADMIN: "Administración",
    SUPERADMIN: "Superadmin",
};

export type AlertInput = {
    issueId: string;
    scope: string;
    role: string | null;
    context?: ErrorContext;
    at: Date;
    /** Esta falla reabrió un problema que estaba marcado como resuelto. */
    reopened?: boolean;
};

export async function alertIfFirstSeenInScope({ issueId, scope, role, context, at, reopened = false }: AlertInput): Promise<void> {
    const to = process.env.ERROR_ALERT_EMAIL;
    if (!to) return;

    // Reclamar el aviso antes de mandarlo: si dos fallas llegan juntas, sólo una
    // encuentra `notifiedAt` vacío.
    const claimed = await prisma.errorIssueScope.updateMany({
        where: { issueId, scope, notifiedAt: null },
        data: { notifiedAt: at },
    });
    if (claimed.count === 0) return;

    try {
        const [issue, institutos, institute, detalle] = await Promise.all([
            prisma.errorIssue.findUniqueOrThrow({
                where: { id: issueId },
                select: { action: true, area: true, message: true, count: true },
            }),
            prisma.errorIssueScope.count({ where: { issueId } }),
            scope === "PLATAFORMA"
                ? null
                : prisma.institute.findUnique({ where: { id: scope }, select: { name: true } }),
            describeContext(context),
        ]);

        const email = await errorAlertEmail({
            instituteName: institute?.name ?? "Plataforma",
            area: ERROR_AREAS[issue.area as ErrorArea] ?? issue.area,
            accion: actionLabel(issue.action),
            detalle,
            quien: roleLabel(role),
            cuando: `${formatDate(at, "moment", "numericFull")} a las ${formatTime(at)}`,
            message: issue.message,
            vecesEnTotal: issue.count,
            institutos,
            reabierto: reopened,
        });

        await getEmailProvider().send({
            to,
            ...email,
            from: process.env.EMAIL_FROM ?? "no-responder@lingua-campus.com.ar",
            fromName: "Lingua Campus",
        });
    } catch (failure) {
        // Devolver el reclamo: si el mail no salió, que lo intente la próxima falla.
        // No pasa por `reportError` a propósito: un aviso que falla y se registra
        // dispararía otro aviso.
        await prisma.errorIssueScope
            .updateMany({ where: { issueId, scope, notifiedAt: at }, data: { notifiedAt: null } })
            .catch(() => {});
        console.error("[alertIfFirstSeenInScope] No salió el aviso del error:", failure);
    }
}

export function roleLabel(role: string | null): string {
    return role ? (ROLE_LABELS[role] ?? role) : "Alguien sin sesión (formulario público)";
}

export function actionLabel(action: string): string {
    if (ACTION_LABELS[action]) return ACTION_LABELS[action];
    // Lo que llega por instrumentation.ts: "render /payments", "route /api/…".
    const route = action.match(/^(\w+) (\/\S*)$/);
    if (route) {
        if (route[1] === "render") return `Abrir ${route[2]}`;
        if (route[1] === "navegador") return `Usar ${route[2]} (falló en el navegador)`;
        return `Pedido a ${route[2]}`;
    }
    return action;
}

/**
 * Los ids del contexto, pasados a nombres: «curso Children 4, clase «Unit 21»».
 * Sólo cosas del instituto —cursos y clases—, nunca de un alumno.
 */
export async function describeContext(context?: ErrorContext): Promise<string | null> {
    if (!context) return null;
    const str = (key: string) => (typeof context[key] === "string" ? (context[key] as string) : null);

    const lessonFromPractice = str("lessonPracticeId")
        ? (await prisma.lessonPractice.findUnique({ where: { id: str("lessonPracticeId")! }, select: { lessonId: true } }))?.lessonId
        : null;
    const lessonId = str("lessonId") ?? lessonFromPractice ?? null;

    if (lessonId) {
        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            select: { topic: true, course: { select: { name: true } } },
        });
        if (lesson) return `curso ${lesson.course.name}, clase «${lesson.topic}»`;
    }

    const courseId = str("courseId");
    if (courseId) {
        const course = await prisma.course.findUnique({ where: { id: courseId }, select: { name: true } });
        if (course) return `curso ${course.name}`;
    }

    return null;
}
