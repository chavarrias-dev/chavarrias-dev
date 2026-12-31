import { NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(req: Request) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { processMonitoredDodasBatch } = await import("@/lib/doda-cron");
    const { processed, results } = await processMonitoredDodasBatch(supabase);

    console.info("[api/cron/check-dodas]", { processed });

    return NextResponse.json({
      ok: true,
      processed,
      results,
      checked: results.filter((item) => !item.error).length,
      errors: results.filter((item) => item.error).length,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error en cron de DODAs";

    console.error("[api/cron/check-dodas]", error);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
