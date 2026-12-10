import { NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { processExpedienteRenewalReminders } from "@/lib/expediente-renewal-cron";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Daily cron: emails clients ~1 week before Constancia / Opinión expire (2-month cycle).
 *
 * Header: Authorization: Bearer {CRON_SECRET}
 * Suggested schedule: once daily (e.g. 09:00 America/Mexico_City).
 */
export async function GET(req: Request) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }

  try {
    const supabase = createSupabaseAdminClient();
    const result = await processExpedienteRenewalReminders(supabase);

    console.info("[api/cron/expediente-renewal-reminders]", result);

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Error en cron de recordatorios de expediente";
    console.error("[api/cron/expediente-renewal-reminders]", error);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return GET(req);
}
