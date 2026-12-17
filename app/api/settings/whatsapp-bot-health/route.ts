import { NextResponse } from "next/server";
import { notifyN8nWhatsappBotEvent } from "@/lib/n8n-whatsapp";
import { buildWhatsappBotHealthReport } from "@/lib/whatsapp-bot-health";
import { getUserRole } from "@/lib/supabase/profile-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function GET(req: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonError("No autorizado", 401);
  }

  const role = await getUserRole(supabase, user.id);
  if (role !== "admin" && role !== "empleado") {
    return jsonError("Solo personal del despacho puede revisar el bot", 403);
  }

  const { searchParams } = new URL(req.url);
  const notifyN8n =
    searchParams.get("notify_n8n") === "1" ||
    searchParams.get("notify_n8n") === "true";

  try {
    const report = await buildWhatsappBotHealthReport();
    let n8n: Awaited<ReturnType<typeof notifyN8nWhatsappBotEvent>> | null = null;

    if (notifyN8n) {
      n8n = await notifyN8nWhatsappBotEvent({
        event: report.evolutionConnected
          ? "whatsapp.bot.connected"
          : report.overall === "ok"
            ? "whatsapp.bot.health"
            : "whatsapp.bot.disconnected",
        source: "chavarrias-crm",
        at: report.checkedAt,
        instance: report.evolutionInstance,
        state: report.evolutionState,
        connected: report.evolutionConnected,
        overall: report.overall,
        monitoredCount: report.monitoredCount,
        checks: report.checks,
        recentErrorCount: report.recentErrors.length,
        detail: {
          triggeredBy: user.email ?? user.id,
          recentErrors: report.recentErrors.slice(0, 8),
        },
      });
    }

    return NextResponse.json({ ok: true, report, n8n });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo revisar el estado del bot de WhatsApp";
    console.error("[api/settings/whatsapp-bot-health]", error);
    return jsonError(message, 500);
  }
}
