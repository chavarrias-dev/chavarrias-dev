ALTER TABLE "facturas"
ADD COLUMN IF NOT EXISTS "estado_pago" text NOT NULL DEFAULT 'por_pagar';
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "facturas"
    ADD CONSTRAINT "facturas_estado_pago_check"
    CHECK ("estado_pago" IN ('pagada', 'pendiente', 'por_pagar'));
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
UPDATE "facturas"
SET "estado_pago" = 'por_pagar'
WHERE "estado_pago" IS NULL
   OR "estado_pago" NOT IN ('pagada', 'pendiente', 'por_pagar');
