DROP TRIGGER IF EXISTS complemento_pago_facturas_max_tres ON "complemento_pago_facturas";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.complemento_pago_max_tres_facturas();
--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
