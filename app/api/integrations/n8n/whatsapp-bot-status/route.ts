import { NextResponse } from "next/server";
import {
  isAuthorizedN8nStatusRequest,
  notifyN8nWhatsappBotEvent,
} from "@/lib/n8n-whatsapp";
import { buildWhatsappBotHealthReport } from "@/lib/whatsapp-bot-health";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Endpoint para n8n (cron diario u On webhook).
 * Auth: Authorization: Bearer {N8N_WEBHOOK_SECRET o CRON_SECRET}
 *
 * GET  → estado completo del bot (para decidir alertas en n8n)
 * POST → mismo estado + reenvía el evento al webhook N8N_WHATSAPP_WEBHOOK_URL
 */
export async function GET(req: Request) {
  if (!isAuthorizedN8nStatusRequest(req)) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }

  try {
    const report = await buildWhatsappBotHealthReport();
    return NextResponse.json({
      ok: true,
      event: "whatsapp.bot.health",
      source: "chavarrias-crm",
      report,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error al consultar el bot";
    console.error("[api/integrations/n8n/whatsapp-bot-status]", error);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!isAuthorizedN8nStatusRequest(req)) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }

  try {
    const report = await buildWhatsappBotHealthReport();
    const event = report.evolutionConnected
      ? ("whatsapp.bot.connected" as const)
      : ("whatsapp.bot.disconnected" as const);

    const notify = await notifyN8nWhatsappBotEvent({
      event: report.overall === "ok" ? "whatsapp.bot.health" : event,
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
        recentErrors: report.recentErrors.slice(0, 8),
      },
    });

    return NextResponse.json({
      ok: true,
      report,
      n8n: notify,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error al consultar el bot";
    console.error("[api/integrations/n8n/whatsapp-bot-status]", error);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
