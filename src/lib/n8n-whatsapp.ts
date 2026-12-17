import "server-only";

/**
 * Webhook de n8n para estado / reconexión del bot WhatsApp (Evolution).
 * En n8n: Workflow → Webhook (POST) → usa la URL de producción.
 */
export function getN8nWhatsappWebhookUrl(): string | null {
  const url = process.env.N8N_WHATSAPP_WEBHOOK_URL?.trim();
  return url || null;
}

export function isN8nWhatsappWebhookConfigured(): boolean {
  return Boolean(getN8nWhatsappWebhookUrl());
}

/** Secreto opcional para que n8n consulte el estado del bot (Bearer). */
export function isAuthorizedN8nStatusRequest(req: Request): boolean {
  const secret =
    process.env.N8N_WEBHOOK_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    "";
  if (!secret) return false;
  const auth = req.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

export type N8nWhatsappBotEventType =
  | "whatsapp.bot.health"
  | "whatsapp.bot.reconnect"
  | "whatsapp.bot.connected"
  | "whatsapp.bot.disconnected";

export type N8nWhatsappBotEventPayload = {
  event: N8nWhatsappBotEventType;
  source: "chavarrias-crm";
  at: string;
  instance: string | null;
  state?: string | null;
  connected?: boolean;
  overall?: "ok" | "warn" | "error";
  message?: string | null;
  pairingCode?: string | null;
  /** QR en data-URL; n8n puede reenviarlo a Telegram/Slack. */
  qrBase64?: string | null;
  monitoredCount?: number;
  checks?: Array<{
    id: string;
    label: string;
    status: "ok" | "warn" | "error";
    detail: string;
  }>;
  recentErrorCount?: number;
  detail?: Record<string, unknown>;
};

export type NotifyN8nResult =
  | { ok: true; delivered: true }
  | { ok: true; delivered: false; reason: string }
  | { ok: false; error: string };

/**
 * Envía un evento al webhook de n8n. No lanza: el CRM sigue aunque n8n falle.
 */
export async function notifyN8nWhatsappBotEvent(
  payload: N8nWhatsappBotEventPayload,
): Promise<NotifyN8nResult> {
  const url = getN8nWhatsappWebhookUrl();
  if (!url) {
    return {
      ok: true,
      delivered: false,
      reason: "N8N_WHATSAPP_WEBHOOK_URL no está configurada",
    };
  }

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const secret = process.env.N8N_WEBHOOK_SECRET?.trim();
    if (secret) {
      headers.Authorization = `Bearer ${secret}`;
    }

    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      const error = `n8n respondió ${response.status}${text ? `: ${text.slice(0, 200)}` : ""}`;
      console.error("[n8n-whatsapp]", error);
      return { ok: false, error };
    }

    return { ok: true, delivered: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error al avisar a n8n";
    console.error("[n8n-whatsapp]", message);
    return { ok: false, error: message };
  }
}
