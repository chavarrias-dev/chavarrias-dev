import { NextResponse } from "next/server";
import { connectEvolutionInstance } from "@/lib/evolution-whatsapp";
import { notifyN8nWhatsappBotEvent } from "@/lib/n8n-whatsapp";
import { getUserRole } from "@/lib/supabase/profile-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Admin: inicia reconexión Evolution, avisa a n8n y, si aplica, devuelve QR. */
export async function POST() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonError("No autorizado", 401);
  }

  const role = await getUserRole(supabase, user.id);
  if (role !== "admin") {
    return jsonError("Solo administradores pueden reconectar el bot", 403);
  }

  try {
    const result = await connectEvolutionInstance();
    if (!result.ok) {
      await notifyN8nWhatsappBotEvent({
        event: "whatsapp.bot.disconnected",
        source: "chavarrias-crm",
        at: new Date().toISOString(),
        instance: process.env.EVOLUTION_INSTANCE?.trim() || null,
        connected: false,
        message: result.error,
        detail: { triggeredBy: user.email ?? user.id, phase: "reconnect_failed" },
      });
      return jsonError(result.error, 502);
    }

    const n8n = await notifyN8nWhatsappBotEvent({
      event: result.connected
        ? "whatsapp.bot.connected"
        : "whatsapp.bot.reconnect",
      source: "chavarrias-crm",
      at: new Date().toISOString(),
      instance: result.instance,
      state: result.state,
      connected: result.connected,
      message: result.message,
      pairingCode: result.pairingCode,
      qrBase64: result.qrBase64,
      detail: {
        triggeredBy: user.email ?? user.id,
        phase: "reconnect_from_crm",
      },
    });

    return NextResponse.json({
      ok: true,
      instance: result.instance,
      state: result.state,
      connected: result.connected,
      qrBase64: result.qrBase64,
      pairingCode: result.pairingCode,
      message: result.message,
      n8n,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo reconectar la instancia de WhatsApp";
    console.error("[api/settings/whatsapp-bot-health/connect]", error);
    return jsonError(message, 500);
  }
}
