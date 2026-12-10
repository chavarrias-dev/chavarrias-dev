import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getDocumentTypeLabels,
  resolveDocumentTypeLabel,
} from "@/lib/document-type-labels";
import {
  EXPEDIENTE_BI_MONTHLY_RENEWAL_TYPES,
  biMonthlyRenewalExpirationFrom,
  shouldSendRenewalReminder,
} from "@/lib/expediente-renewal";
import { sendExpedienteRenewalReminderEmail } from "@/lib/expediente-renewal-email";

type DocRow = {
  id: string;
  client_id: string;
  document_type: string;
  archivo_url: string | null;
  fecha_vencimiento: string | null;
  fecha_subida: string | null;
  recordatorio_vencimiento_para: string | null;
};

type ClientRow = {
  id: string;
  full_name: string;
  email: string;
};

export type ExpedienteRenewalCronResult = {
  scanned: number;
  emailedClients: number;
  marked: number;
  backfilled: number;
  errors: string[];
};

function appBaseUrl(): string {
  const fromEnv =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (fromEnv) {
    return fromEnv.startsWith("http") ? fromEnv.replace(/\/$/, "") : `https://${fromEnv.replace(/\/$/, "")}`;
  }
  return "";
}

/**
 * Ensures bi-monthly docs with a file but no expiry get fecha_vencimiento
 * from fecha_subida + 2 months (or now + 2 months as fallback).
 */
async function backfillMissingExpirations(
  supabase: SupabaseClient,
): Promise<number> {
  const { data, error } = await supabase
    .from("client_documents")
    .select(
      "id, document_type, archivo_url, fecha_vencimiento, fecha_subida, sin_vencimiento",
    )
    .in("document_type", [...EXPEDIENTE_BI_MONTHLY_RENEWAL_TYPES])
    .not("archivo_url", "is", null);

  if (error || !data) {
    console.error("[expediente-renewal-cron] backfill query failed", error);
    return 0;
  }

  let updated = 0;
  for (const row of data as Array<{
    id: string;
    archivo_url: string | null;
    fecha_vencimiento: string | null;
    fecha_subida: string | null;
    sin_vencimiento: boolean | null;
  }>) {
    if (!row.archivo_url?.trim()) continue;
    if (row.fecha_vencimiento?.trim() && row.sin_vencimiento !== true) continue;

    const base = row.fecha_subida
      ? new Date(row.fecha_subida)
      : new Date();
    const fechaVencimiento = biMonthlyRenewalExpirationFrom(base);

    const { error: updErr } = await supabase
      .from("client_documents")
      .update({
        fecha_vencimiento: fechaVencimiento,
        sin_vencimiento: false,
        valido_manualmente: true,
      })
      .eq("id", row.id);

    if (!updErr) updated += 1;
  }

  return updated;
}

export async function processExpedienteRenewalReminders(
  supabase: SupabaseClient,
  referenceDate: Date = new Date(),
): Promise<ExpedienteRenewalCronResult> {
  const errors: string[] = [];
  const backfilled = await backfillMissingExpirations(supabase);

  const { data: docs, error: docsError } = await supabase
    .from("client_documents")
    .select(
      "id, client_id, document_type, archivo_url, fecha_vencimiento, fecha_subida, recordatorio_vencimiento_para",
    )
    .in("document_type", [...EXPEDIENTE_BI_MONTHLY_RENEWAL_TYPES])
    .not("archivo_url", "is", null)
    .not("fecha_vencimiento", "is", null);

  if (docsError) {
    return {
      scanned: 0,
      emailedClients: 0,
      marked: 0,
      backfilled,
      errors: [docsError.message],
    };
  }

  const rows = (docs ?? []) as DocRow[];
  const due = rows.filter(
    (row) =>
      row.archivo_url?.trim() &&
      shouldSendRenewalReminder({
        fechaVencimiento: row.fecha_vencimiento,
        recordatorioVencimientoPara: row.recordatorio_vencimiento_para,
        referenceDate,
      }),
  );

  if (due.length === 0) {
    return {
      scanned: rows.length,
      emailedClients: 0,
      marked: 0,
      backfilled,
      errors,
    };
  }

  const clientIds = [...new Set(due.map((row) => row.client_id))];
  const { data: clientsData, error: clientsError } = await supabase
    .from("clients")
    .select("id, full_name, email")
    .in("id", clientIds);

  if (clientsError) {
    return {
      scanned: rows.length,
      emailedClients: 0,
      marked: 0,
      backfilled,
      errors: [clientsError.message],
    };
  }

  const clientsById = new Map(
    ((clientsData ?? []) as ClientRow[]).map((c) => [c.id, c]),
  );
  const labels = await getDocumentTypeLabels(supabase);
  const baseUrl = appBaseUrl();
  const expedienteUrl = baseUrl ? `${baseUrl}/dashboard/expediente` : undefined;

  const byClient = new Map<string, DocRow[]>();
  for (const row of due) {
    const list = byClient.get(row.client_id) ?? [];
    list.push(row);
    byClient.set(row.client_id, list);
  }

  let emailedClients = 0;
  let marked = 0;

  for (const [clientId, clientDocs] of byClient) {
    const client = clientsById.get(clientId);
    const email = client?.email?.trim();
    if (!client || !email) {
      errors.push(`Cliente ${clientId} sin correo`);
      continue;
    }

    try {
      await sendExpedienteRenewalReminderEmail({
        toEmail: email,
        recipientName: client.full_name,
        docs: clientDocs.map((doc) => ({
          documentType: doc.document_type,
          displayName: resolveDocumentTypeLabel(doc.document_type, labels),
          fechaVencimiento: doc.fecha_vencimiento!,
        })),
        expedienteUrl,
      });
      emailedClients += 1;

      for (const doc of clientDocs) {
        const { error: markErr } = await supabase
          .from("client_documents")
          .update({
            recordatorio_vencimiento_para: doc.fecha_vencimiento,
          })
          .eq("id", doc.id);
        if (markErr) {
          errors.push(`${doc.id}: ${markErr.message}`);
        } else {
          marked += 1;
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Error al enviar correo";
      errors.push(`${email}: ${message}`);
      console.error("[expediente-renewal-cron] email failed", email, error);
    }
  }

  return {
    scanned: rows.length,
    emailedClients,
    marked,
    backfilled,
    errors,
  };
}
