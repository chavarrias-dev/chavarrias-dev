-- Pedimentos: RAR/ZIP hasta 100 MB. El bucket debe permitirlo.
UPDATE storage.buckets
SET file_size_limit = 104857600
WHERE id = 'crm-documents';
--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
