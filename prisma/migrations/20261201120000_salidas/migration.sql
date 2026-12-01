-- FEAT-36: las salidas.
--
-- Aditiva: no toca ninguna fila. Una salida (`Outing`) con quiénes van
-- (`OutingParticipant`), y a cada uno una cuota `OUTING` que apunta a la salida y
-- vence el día de la salida (`Fee.dueDate`).

ALTER TYPE "FeeType" ADD VALUE 'OUTING';

ALTER TABLE "Fee" ADD COLUMN "dueDate" DATE,
ADD COLUMN "outingId" TEXT;

CREATE TABLE "Outing" (
    "id" TEXT NOT NULL,
    "instituteId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "description" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Outing_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutingParticipant" (
    "id" TEXT NOT NULL,
    "outingId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "absentAt" TIMESTAMP(3),
    "absentReason" TEXT,
    "absentById" TEXT,
    "absentCharge" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutingParticipant_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Outing_instituteId_date_idx" ON "Outing"("instituteId", "date");

CREATE UNIQUE INDEX "OutingParticipant_outingId_studentId_key" ON "OutingParticipant"("outingId", "studentId");

-- Una cuota por alumno y salida. La única de siempre no la alcanza: estas cuotas
-- van sin inscripción, y en Postgres los NULL no chocan entre sí.
CREATE UNIQUE INDEX "Fee_outingId_studentId_key" ON "Fee"("outingId", "studentId");

ALTER TABLE "Fee" ADD CONSTRAINT "Fee_outingId_fkey" FOREIGN KEY ("outingId") REFERENCES "Outing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OutingParticipant" ADD CONSTRAINT "OutingParticipant_outingId_fkey" FOREIGN KEY ("outingId") REFERENCES "Outing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OutingParticipant" ADD CONSTRAINT "OutingParticipant_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
