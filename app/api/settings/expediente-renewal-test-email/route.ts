import { NextResponse } from "next/server";
import { sendExpedienteRenewalReminderEmail } from "@/lib/expediente-renewal-email";
import { isFacturaSmtpConfigured } from "@/lib/factura-smtp";
import { getUserRole } from "@/lib/supabase/profile-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

type Body = {
  to_email?: string;
};

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }

  const role = await getUserRole(supabase, user.id);
  if (role !== "admin") {
    return NextResponse.json(
      { ok: false, error: "Solo administradores pueden enviar este correo de prueba" },
      { status: 403 },
    );
  }

  if (!isFacturaSmtpConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "SMTP no configurado. Revisa FACTURA_SMTP_USER y FACTURA_SMTP_PASS.",
      },
      { status: 400 },
    );
  }

  const body = (await req.json().catch(() => null)) as Body | null;
  const toEmail =
    (typeof body?.to_email === "string" ? body.to_email.trim() : "") ||
    user.email?.trim() ||
    "";

  if (!toEmail || !toEmail.includes("@")) {
    return NextResponse.json(
      { ok: false, error: "Correo destino inválido" },
      { status: 400 },
    );
  }

  const expiry = new Date();
  expiry.setDate(expiry.getDate() + 7);
  const fechaVencimiento = toDateString(expiry);

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "");
  const expedienteUrl = baseUrl
    ? `${baseUrl.replace(/\/$/, "")}/dashboard/expediente`
    : undefined;

  try {
    await sendExpedienteRenewalReminderEmail({
      toEmail,
      recipientName: "Cliente de prueba",
      docs: [
        {
          documentType: "Constancia de Situación Fiscal",
          displayName: "Constancia de Situación Fiscal",
          fechaVencimiento,
        },
        {
          documentType: "Opinión de Obligaciones Fiscales",
          displayName: "Opinión de Obligaciones Fiscales",
          fechaVencimiento,
        },
      ],
      expedienteUrl,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "No se pudo enviar el correo";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    to: toEmail,
    message: `Correo de prueba de vencimiento enviado a ${toEmail}`,
  });
}
