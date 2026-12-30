-- FIN-13: por qué se hizo un descuento.
--
-- Aditiva: no toca ninguna fila. Los cobros anteriores quedan sin motivo: no se
-- inventa uno para lo que nadie anotó.

ALTER TABLE "Payment" ADD COLUMN "discountReason" TEXT,
ADD COLUMN "discountDetail" TEXT;
