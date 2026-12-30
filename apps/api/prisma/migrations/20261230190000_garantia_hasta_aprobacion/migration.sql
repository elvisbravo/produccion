-- La garantía puede durar unos días, hasta que aprueben el trabajo, o no existir.
CREATE TYPE "tipo_garantia" AS ENUM ('hasta_aprobacion', 'por_dias', 'sin_garantia');

ALTER TABLE "tipo_trabajo" ADD COLUMN "garantia" "tipo_garantia" NOT NULL DEFAULT 'por_dias',
ADD COLUMN "meses_sin_respuesta" INTEGER NOT NULL DEFAULT 0;
UPDATE "tipo_trabajo" SET "garantia" = 'sin_garantia' WHERE "dias_garantia" <= 0;
UPDATE "tipo_trabajo" SET "garantia" = 'hasta_aprobacion', "dias_garantia" = 0, "meses_sin_respuesta" = 6
WHERE "nombre" IN ('Tesis', 'Plan de tesis', 'Trabajo de investigación (bachiller)', 'Trabajo de suficiencia profesional');

-- Los contratos ya registrados conservan su garantía por días.
ALTER TABLE "contrato" ADD COLUMN "garantia" "tipo_garantia" NOT NULL DEFAULT 'por_dias',
ADD COLUMN "meses_sin_respuesta" INTEGER NOT NULL DEFAULT 0;
UPDATE "contrato" SET "garantia" = 'sin_garantia' WHERE "dias_garantia" <= 0;

-- Cuándo aprobaron el trabajo (termina la garantía «hasta la aprobación»).
ALTER TABLE "trabajo" ADD COLUMN "aprobado_en" DATE,
ADD COLUMN "aprobacion_nota" VARCHAR(500),
ADD COLUMN "aprobacion_por_id" UUID;
ALTER TABLE "trabajo" ADD CONSTRAINT "trabajo_aprobacion_por_id_fkey" FOREIGN KEY ("aprobacion_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Lo que no cubre la garantía (cambio de tema, pedido nuevo o fuera de plazo).
ALTER TABLE "observacion_cliente" ADD COLUMN "se_cobra" BOOLEAN NOT NULL DEFAULT false;
