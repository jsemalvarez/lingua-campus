-- Temporadas del campus: la temática que se ve en cada instituto.
--
-- Aditiva: no toca ninguna fila. Las dos columnas arrancan vacías, así que en
-- todos los institutos el campus sigue como siempre hasta que el super
-- administrador prenda una temporada.

CREATE TYPE "Season" AS ENUM ('CHRISTMAS', 'SUMMER', 'EASTER', 'AUTUMN', 'WINTER', 'SPRING', 'HALLOWEEN');

ALTER TABLE "Institute" ADD COLUMN "season" "Season",
ADD COLUMN "seasonSince" TIMESTAMP(3);
