import { NextResponse } from "next/server";
import { buildWhatsappBotHealthReport } from "@/lib/whatsapp-bot-health";
import { getUserRole } from "@/lib/supabase/profile-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function GET() {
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

  try {
    const report = await buildWhatsappBotHealthReport();
    return NextResponse.json({ ok: true, report });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo revisar el estado del bot de WhatsApp";
    console.error("[api/settings/whatsapp-bot-health]", error);
    return jsonError(message, 500);
  }
}
