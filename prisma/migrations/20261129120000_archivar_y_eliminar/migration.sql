-- ARQ-20: archivar y eliminar, cada uno con su nombre.
--
-- Hasta acá el botón de la ficha decía «Eliminar» pero archivaba: dejaba al
-- alumno en `DELETED`, y restaurarlo lo devolvía a activo. Desde esta migración
-- el archivado es `ARCHIVED` y `DELETED` queda para el eliminado, que sólo se
-- hace desde la lista de Archivados.

-- De dónde venía el archivado, para que restaurarlo lo devuelva ahí.
ALTER TABLE "Student" ADD COLUMN "statusBeforeArchive" TEXT;

-- Los que había en `DELETED` los archivó el botón de la ficha. Pasan a
-- `ARCHIVED`, y su estado anterior queda en blanco: no se guardaba, y el botón
-- sólo se ofrecía al que no era preinscripto, así que restaurarlo lo devuelve a
-- activo como hasta ahora. En prod eran 33, ninguno con cuotas impagas (26/11).
UPDATE "Student" SET "status" = 'ARCHIVED' WHERE "status" = 'DELETED';

-- El eliminado libera su DNI y su correo: las dos únicas pasan a no contarlo.
-- Mismo nombre que antes, que es el que leen los mensajes de dato repetido
-- (`uniqueViolationFields`). Prisma 5 no expresa el `WHERE` ni ve los índices
-- parciales, así que salen del schema: la nota de `Student` dice por qué.
DROP INDEX "Student_dni_instituteId_key";
CREATE UNIQUE INDEX "Student_dni_instituteId_key" ON "Student"("dni", "instituteId") WHERE "status" <> 'DELETED';

DROP INDEX "Student_email_instituteId_key";
CREATE UNIQUE INDEX "Student_email_instituteId_key" ON "Student"("email", "instituteId") WHERE "status" <> 'DELETED';
