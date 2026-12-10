INSERT INTO "document_type_labels" ("document_type", "display_name")
VALUES
	('Acuse de recibo de la última declaración anual presentada ante el SAT', 'Acuse de recibo de la última declaración anual presentada ante el SAT'),
	('T-MEC', 'T-MEC'),
	('FOTOGRAFÍAS DEL EXTERIOR', 'FOTOGRAFÍAS DEL EXTERIOR')
ON CONFLICT ("document_type") DO NOTHING;
