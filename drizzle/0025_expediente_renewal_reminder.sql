ALTER TABLE "client_documents"
ADD COLUMN IF NOT EXISTS "recordatorio_vencimiento_para" date;
