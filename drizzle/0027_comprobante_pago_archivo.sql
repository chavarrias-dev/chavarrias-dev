ALTER TABLE "complementos_pago"
ADD COLUMN IF NOT EXISTS "archivo_url" text;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.complemento_pago_max_tres_facturas()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  total integer;
BEGIN
  SELECT count(*) INTO total
  FROM public.complemento_pago_facturas
  WHERE complemento_id = NEW.complemento_id;
  IF total > 3 THEN
    RAISE EXCEPTION 'Un comprobante de pago cubre como máximo 3 facturas';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS complemento_pago_facturas_max_tres ON "complemento_pago_facturas";
--> statement-breakpoint
CREATE TRIGGER complemento_pago_facturas_max_tres
  AFTER INSERT OR UPDATE ON "complemento_pago_facturas"
  FOR EACH ROW
  EXECUTE FUNCTION public.complemento_pago_max_tres_facturas();
--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
