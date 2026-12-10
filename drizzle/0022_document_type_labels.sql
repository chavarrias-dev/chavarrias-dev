CREATE TABLE IF NOT EXISTS "document_type_labels" (
	"document_type" text PRIMARY KEY,
	"display_name" text NOT NULL,
	"updated_at" timestamp DEFAULT now(),
	"updated_by" uuid
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "document_type_labels" ADD CONSTRAINT "document_type_labels_updated_by_profiles_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
INSERT INTO "document_type_labels" ("document_type", "display_name")
VALUES
	('Acta Constitutiva', 'Acta Constitutiva'),
	('Poder Notarial', 'Poder Notarial'),
	('Identificación del Representante Legal', 'Identificación del Representante Legal'),
	('Datos de Contacto', 'Datos de Contacto'),
	('Constancia de Situación Fiscal', 'Constancia de Situación Fiscal'),
	('Opinión de Obligaciones Fiscales', 'Opinión de Obligaciones Fiscales'),
	('Comprobante de Domicilio', 'Comprobante de Domicilio'),
	('Documento de Propiedad o Arrendamiento', 'Documento de Propiedad o Arrendamiento'),
	('Manifestación bajo Protesta', 'Manifestación bajo Protesta'),
	('Captura Estatus Domicilio SAT', 'Captura Estatus Domicilio SAT'),
	('Fotografías de Oficinas', 'Fotografías de Oficinas'),
	('Acuse de Adición a Patente', 'Acuse de Adición a Patente'),
	('Carta Encomienda', 'Carta Encomienda'),
	('Acuse de recibo de la última declaración anual presentada ante el SAT', 'Acuse de recibo de la última declaración anual presentada ante el SAT'),
	('T-MEC', 'T-MEC'),
	('FOTOGRAFÍAS DEL EXTERIOR', 'FOTOGRAFÍAS DEL EXTERIOR')
ON CONFLICT ("document_type") DO NOTHING;
--> statement-breakpoint
ALTER TABLE "document_type_labels" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$ BEGIN
 CREATE POLICY "document_type_labels_authenticated_select"
 ON "document_type_labels"
 FOR SELECT
 TO authenticated
 USING (true);
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 CREATE POLICY "document_type_labels_admin_insert"
 ON "document_type_labels"
 FOR INSERT
 TO authenticated
 WITH CHECK (
   EXISTS (
     SELECT 1 FROM "profiles"
     WHERE "profiles"."id" = auth.uid()
     AND "profiles"."role" = 'admin'
   )
 );
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 CREATE POLICY "document_type_labels_admin_update"
 ON "document_type_labels"
 FOR UPDATE
 TO authenticated
 USING (
   EXISTS (
     SELECT 1 FROM "profiles"
     WHERE "profiles"."id" = auth.uid()
     AND "profiles"."role" = 'admin'
   )
 )
 WITH CHECK (
   EXISTS (
     SELECT 1 FROM "profiles"
     WHERE "profiles"."id" = auth.uid()
     AND "profiles"."role" = 'admin'
   )
 );
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
