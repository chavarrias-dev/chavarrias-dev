import "server-only";

import { getEvolutionConnectionState } from "@/lib/evolution-whatsapp";
import { isN8nWhatsappWebhookConfigured } from "@/lib/n8n-whatsapp";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  WhatsappBotHealthCheck,
  WhatsappBotHealthReport,
  WhatsappBotRecentError,
} from "@/lib/whatsapp-bot-health-types";

export type {
  WhatsappBotHealthCheck,
  WhatsappBotHealthReport,
  WhatsappBotRecentError,
} from "@/lib/whatsapp-bot-health-types";

function envPresent(...keys: string[]): boolean {
  return keys.every((key) => Boolean(process.env[key]?.trim()));
}

function overallFromChecks(
  checks: WhatsappBotHealthCheck[],
): "ok" | "warn" | "error" {
  if (checks.some((check) => check.status === "error")) return "error";
  if (checks.some((check) => check.status === "warn")) return "warn";
  return "ok";
}

export async function buildWhatsappBotHealthReport(): Promise<WhatsappBotHealthReport> {
  const checks: WhatsappBotHealthCheck[] = [];
  const checkedAt = new Date().toISOString();
  const n8nConfigured = isN8nWhatsappWebhookConfigured();
  let evolutionInstance: string | null = null;
  let evolutionState: string | null = null;
  let evolutionConnected = false;

  const evolution = await getEvolutionConnectionState();
  if (!evolution.ok) {
    evolutionInstance = evolution.instance;
    checks.push({
      id: "evolution-connection",
      label: "Conexión Evolution (avisos automáticos)",
      status: "error",
      detail: evolution.error,
    });
  } else if (!evolution.connected) {
    evolutionInstance = evolution.instance;
    evolutionState = evolution.state;
    checks.push({
      id: "evolution-connection",
      label: "Conexión Evolution (avisos automáticos)",
      status: "error",
      detail: `Instancia «${evolution.instance}» en estado «${evolution.state}». Debe estar «open» para enviar mensajes. Usa «Reconectar WhatsApp» y escanea el QR.`,
    });
  } else {
    evolutionInstance = evolution.instance;
    evolutionState = evolution.state;
    evolutionConnected = true;
    checks.push({
      id: "evolution-connection",
      label: "Conexión Evolution (avisos automáticos)",
      status: "ok",
      detail: `Instancia «${evolution.instance}» conectada (${evolution.state}).`,
    });
  }

  checks.push({
    id: "n8n-webhook",
    label: "Webhook n8n",
    status: n8nConfigured ? "ok" : "warn",
    detail: n8nConfigured
      ? "N8N_WHATSAPP_WEBHOOK_URL configurada. El CRM avisará a n8n al revisar o reconectar."
      : "Falta N8N_WHATSAPP_WEBHOOK_URL. El CRM no puede pasar el estado a n8n todavía.",
  });

  const twilioOk = envPresent(
    "TWILIO_ACCOUNT_SID",
    "TWILIO_AUTH_TOKEN",
    "TWILIO_WHATSAPP_NUMBER",
  );
  checks.push({
    id: "twilio-bot",
    label: "Bot Twilio (respuestas al recibir DODA)",
    status: twilioOk ? "ok" : "error",
    detail: twilioOk
      ? "Credenciales Twilio configuradas."
      : "Faltan TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN o TWILIO_WHATSAPP_NUMBER.",
  });

  const cronOk = envPresent("CRON_SECRET");
  checks.push({
    id: "cron",
    label: "Cron de monitoreo DODA",
    status: cronOk ? "ok" : "warn",
    detail: cronOk
      ? "CRON_SECRET configurado. El monitoreo automático puede autenticarse."
      : "Falta CRON_SECRET. Sin cron autorizado no se revisan DODAs ni se disparan avisos.",
  });

  const serviceRoleOk = envPresent(
    "NEXT_PUBLIC_SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
  );
  checks.push({
    id: "service-role",
    label: "Clave de servicio Supabase",
    status: serviceRoleOk ? "ok" : "error",
    detail: serviceRoleOk
      ? "Service role disponible para guardar mensajes y notificar."
      : "Falta SUPABASE_SERVICE_ROLE_KEY. El bot y las notificaciones pueden fallar.",
  });

  let recentErrors: WhatsappBotRecentError[] = [];
  let monitoredCount = 0;

  try {
    const admin = createSupabaseAdminClient();
    const since = new Date();
    since.setDate(since.getDate() - 7);

    const [{ count }, errorsResult] = await Promise.all([
      admin
        .from("dodas")
        .select("id", { count: "exact", head: true })
        .eq("is_monitored", true)
        .eq("is_resolved", false),
      admin
        .from("dodas")
        .select(
          "id, numero_integracion, notification_error, monitoring_stopped_at, last_checked_at, notification_sent_at, created_at",
        )
        .not("notification_error", "is", null)
        .neq("notification_error", "")
        .gte("created_at", since.toISOString())
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

    monitoredCount = count ?? 0;

    if (errorsResult.error) {
      checks.push({
        id: "recent-errors",
        label: "Errores recientes de envío",
        status: "warn",
        detail: `No se pudieron leer errores recientes: ${errorsResult.error.message}`,
      });
    } else {
      recentErrors = ((errorsResult.data ?? []) as Array<{
        id: string;
        numero_integracion: string | null;
        notification_error: string | null;
        monitoring_stopped_at: string | null;
        last_checked_at: string | null;
        notification_sent_at: string | null;
        created_at: string | null;
      }>).map((row) => ({
        id: row.id,
        numeroIntegracion: row.numero_integracion,
        error: row.notification_error?.trim() || "Error sin detalle",
        at:
          row.notification_sent_at ||
          row.monitoring_stopped_at ||
          row.last_checked_at ||
          row.created_at,
      }));

      checks.push({
        id: "recent-errors",
        label: "Errores recientes de envío",
        status: recentErrors.length > 0 ? "warn" : "ok",
        detail:
          recentErrors.length > 0
            ? `${recentErrors.length} DODA(s) con error de notificación en los últimos 7 días.`
            : "Sin errores de notificación registrados en los últimos 7 días.",
      });
    }

    checks.push({
      id: "monitored",
      label: "DODAs en monitoreo",
      status: "ok",
      detail:
        monitoredCount === 0
          ? "No hay DODAs activos en monitoreo ahora."
          : `${monitoredCount} DODA(s) en monitoreo activo.`,
    });
  } catch (error) {
    checks.push({
      id: "database",
      label: "Base de datos",
      status: "error",
      detail:
        error instanceof Error
          ? error.message
          : "No se pudo consultar el estado de notificaciones.",
    });
  }

  return {
    checkedAt,
    overall: overallFromChecks(checks),
    checks,
    recentErrors,
    monitoredCount,
    n8nConfigured,
    evolutionInstance,
    evolutionState,
    evolutionConnected,
  };
}
