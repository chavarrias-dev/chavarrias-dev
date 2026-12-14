CREATE TABLE IF NOT EXISTS "pedimento_archivos" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "pedimento_id" uuid NOT NULL REFERENCES "pedimentos"("id") ON DELETE CASCADE,
  "archivo_url" text NOT NULL,
  "nombre" text NOT NULL,
  "created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pedimento_archivos_pedimento_idx"
  ON "pedimento_archivos" ("pedimento_id", "created_at");
--> statement-breakpoint
INSERT INTO "pedimento_archivos" ("pedimento_id", "archivo_url", "nombre")
SELECT
  p.id,
  p.archivo_url,
  CASE
    WHEN p.archivo_url ILIKE '%.pdf%' THEN 'Archivo.pdf'
    WHEN p.archivo_url ILIKE '%.rar%' THEN 'Archivo.rar'
    WHEN p.archivo_url ILIKE '%.zip%' THEN 'Archivo.zip'
    ELSE 'Archivo'
  END
FROM "pedimentos" p
WHERE p.archivo_url IS NOT NULL
  AND btrim(p.archivo_url) <> ''
  AND NOT EXISTS (
    SELECT 1
    FROM "pedimento_archivos" a
    WHERE a.pedimento_id = p.id
      AND a.archivo_url = p.archivo_url
  );
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.pedimento_archivos_max_quince()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  total integer;
BEGIN
  SELECT count(*) INTO total
  FROM public.pedimento_archivos
  WHERE pedimento_id = NEW.pedimento_id;
  IF total > 15 THEN
    RAISE EXCEPTION 'Un pedimento admite como máximo 15 archivos';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS pedimento_archivos_max_quince ON "pedimento_archivos";
--> statement-breakpoint
CREATE TRIGGER pedimento_archivos_max_quince
  AFTER INSERT OR UPDATE ON "pedimento_archivos"
  FOR EACH ROW
  EXECUTE FUNCTION public.pedimento_archivos_max_quince();
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "pedimento_archivos" TO authenticated, service_role;
--> statement-breakpoint
ALTER TABLE "pedimento_archivos" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$ BEGIN
  CREATE POLICY "pedimento_archivos_select"
  ON "pedimento_archivos"
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM "profiles"
      WHERE "profiles"."id" = auth.uid()
      AND "profiles"."role" IN ('admin', 'empleado')
    )
    OR EXISTS (
      SELECT 1
      FROM "pedimentos"
      JOIN "clients" ON "clients"."id" = "pedimentos"."cliente_id"
      WHERE "pedimentos"."id" = "pedimento_archivos"."pedimento_id"
        AND lower(btrim("clients"."email")) = lower(btrim(coalesce(auth.jwt() ->> 'email', '')))
    )
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE POLICY "pedimento_archivos_staff_insert"
  ON "pedimento_archivos"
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
  CREATE POLICY "pedimento_archivos_staff_update"
  ON "pedimento_archivos"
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
  CREATE POLICY "pedimento_archivos_staff_delete"
  ON "pedimento_archivos"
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
