-- FIN-40 y FEAT-26: corregir lo que vale una cuota, y reponer la que se borró.
--
-- Aditiva: no toca ninguna fila. "FeeDeletion" suma de qué cuota y de qué
-- inscripción era, cuánto pasó al saldo a favor y si se repuso; las anteriores
-- quedan con esos datos vacíos. "FeeAmountChange" es nueva y arranca vacía: hasta
-- hoy un cambio de monto no dejaba registro.

ALTER TABLE "FeeDeletion" ADD COLUMN "feeId" TEXT,
ADD COLUMN "enrollmentId" TEXT,
ADD COLUMN "credited" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "restoredAt" TIMESTAMP(3),
ADD COLUMN "restoredById" TEXT;

CREATE TABLE "FeeAmountChange" (
    "id" TEXT NOT NULL,
    "instituteId" TEXT NOT NULL,
    "feeId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "studentName" TEXT NOT NULL,
    "type" "FeeType" NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "courseName" TEXT,
    "fromAmount" DOUBLE PRECISION NOT NULL,
    "toAmount" DOUBLE PRECISION NOT NULL,
    "credited" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL,
    "changedById" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeeAmountChange_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FeeAmountChange_instituteId_changedAt_idx" ON "FeeAmountChange"("instituteId", "changedAt");
