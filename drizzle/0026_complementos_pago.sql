CREATE TABLE IF NOT EXISTS "complementos_pago" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "cliente_id" uuid NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "fecha_pago" date NOT NULL,
  "archivo_url" text,
  "created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "complementos_pago_cliente_fecha_idx"
  ON "complementos_pago" ("cliente_id", "fecha_pago" DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "complemento_pago_facturas" (
  "factura_id" uuid PRIMARY KEY REFERENCES "facturas"("id") ON DELETE CASCADE,
  "complemento_id" uuid NOT NULL REFERENCES "complementos_pago"("id") ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "complemento_pago_facturas_complemento_idx"
  ON "complemento_pago_facturas" ("complemento_id");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.complemento_pago_factura_same_client()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  factura_cliente uuid;
  complemento_cliente uuid;
BEGIN
  SELECT cliente_id INTO factura_cliente FROM public.facturas WHERE id = NEW.factura_id;
  SELECT cliente_id INTO complemento_cliente FROM public.complementos_pago WHERE id = NEW.complemento_id;
  IF factura_cliente IS NULL OR complemento_cliente IS NULL OR factura_cliente <> complemento_cliente THEN
    RAISE EXCEPTION 'La factura no pertenece al cliente del complemento de pago';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS complemento_pago_facturas_same_client ON "complemento_pago_facturas";
--> statement-breakpoint
CREATE TRIGGER complemento_pago_facturas_same_client
  BEFORE INSERT OR UPDATE ON "complemento_pago_facturas"
  FOR EACH ROW
  EXECUTE FUNCTION public.complemento_pago_factura_same_client();
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.complemento_pago_factura_same_client() FROM PUBLIC;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "complementos_pago" TO authenticated, service_role;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "complemento_pago_facturas" TO authenticated, service_role;
--> statement-breakpoint
ALTER TABLE "complementos_pago" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "complemento_pago_facturas" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$ BEGIN
  CREATE POLICY "complementos_pago_select"
  ON "complementos_pago"
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "profiles"
      WHERE "profiles"."id" = auth.uid()
      AND "profiles"."role" IN ('admin', 'empleado')
    )
    OR EXISTS (
      SELECT 1 FROM "clients"
      WHERE "clients"."id" = "complementos_pago"."cliente_id"
      AND lower(btrim("clients"."email")) = lower(btrim(coalesce(auth.jwt() ->> 'email', '')))
    )
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE POLICY "complementos_pago_staff_insert"
  ON "complementos_pago"
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "profiles"
      WHERE "profiles"."id" = auth.uid()
      AND "profiles"."role" IN ('admin', 'empleado')
    )
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE POLICY "complementos_pago_staff_update"
  ON "complementos_pago"
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "profiles"
      WHERE "profiles"."id" = auth.uid()
      AND "profiles"."role" IN ('admin', 'empleado')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "profiles"
      WHERE "profiles"."id" = auth.uid()
      AND "profiles"."role" IN ('admin', 'empleado')
    )
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE POLICY "complementos_pago_staff_delete"
  ON "complementos_pago"
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "profiles"
      WHERE "profiles"."id" = auth.uid()
      AND "profiles"."role" IN ('admin', 'empleado')
    )
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE POLICY "complemento_pago_facturas_select"
  ON "complemento_pago_facturas"
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "complementos_pago"
      WHERE "complementos_pago"."id" = "complemento_pago_facturas"."complemento_id"
    )
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE POLICY "complemento_pago_facturas_staff_insert"
  ON "complemento_pago_facturas"
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "profiles"
      WHERE "profiles"."id" = auth.uid()
      AND "profiles"."role" IN ('admin', 'empleado')
    )
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE POLICY "complemento_pago_facturas_staff_update"
  ON "complemento_pago_facturas"
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "profiles"
      WHERE "profiles"."id" = auth.uid()
      AND "profiles"."role" IN ('admin', 'empleado')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "profiles"
      WHERE "profiles"."id" = auth.uid()
      AND "profiles"."role" IN ('admin', 'empleado')
    )
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE POLICY "complemento_pago_facturas_staff_delete"
  ON "complemento_pago_facturas"
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "profiles"
      WHERE "profiles"."id" = auth.uid()
      AND "profiles"."role" IN ('admin', 'empleado')
    )
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
