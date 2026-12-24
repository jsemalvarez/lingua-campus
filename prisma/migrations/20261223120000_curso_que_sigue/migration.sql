-- El curso que sigue y su borrador (FEAT-40).
--
-- Aditiva: dos columnas que admiten nulo, con su relación. No toca ninguna fila.
-- El borrador es un valor más de `Course.status` y `Enrollment.status`, que son
-- texto, así que no lleva cambio en la base.

-- AlterTable
ALTER TABLE "Course" ADD COLUMN "previousCourseId" TEXT;

-- AlterTable
ALTER TABLE "Level" ADD COLUMN "nextLevelId" TEXT;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_previousCourseId_fkey" FOREIGN KEY ("previousCourseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Level" ADD CONSTRAINT "Level_nextLevelId_fkey" FOREIGN KEY ("nextLevelId") REFERENCES "Level"("id") ON DELETE SET NULL ON UPDATE CASCADE;
