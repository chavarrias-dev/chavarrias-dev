"use client";

import { useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { SettingsAlert } from "@/components/settings/settings-alert";
import { SettingsCard } from "@/components/settings/settings-card";

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#227DE8] focus:ring-2 focus:ring-[#227DE8]/20";

export function ExpedienteRenewalEmailTestSection() {
  const [toEmail, setToEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  async function handleSend() {
    setSending(true);
    setMessage(null);
    try {
      const response = await fetch(
        "/api/settings/expediente-renewal-test-email",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to_email: toEmail.trim() || undefined,
          }),
        },
      );
      const payload = (await response.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        to?: string;
      };
      if (!response.ok || !payload.ok) {
        setMessage({
          tone: "error",
          text: payload.error || "No se pudo enviar el correo de prueba",
        });
        return;
      }
      setMessage({
        tone: "success",
        text:
          payload.message ||
          `Correo de prueba enviado${payload.to ? ` a ${payload.to}` : ""}`,
      });
    } catch {
      setMessage({
        tone: "error",
        text: "Error de red al enviar el correo de prueba",
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <SettingsCard
      title="Aviso de vencimiento de documentos"
      description="Prueba el aviso de vencimiento (~7 días antes). Debe llegar de javier@chavarrias.com.mx. Si Resend responde error de dominio, verifica chavarrias.com.mx en el panel de Resend."
    >
      {message ? (
        <SettingsAlert tone={message.tone} message={message.text} />
      ) : null}

      <div>
        <label
          htmlFor="expediente_renewal_test_email"
          className="mb-1.5 block text-sm font-medium text-slate-700"
        >
          Correo destino (opcional)
        </label>
        <input
          id="expediente_renewal_test_email"
          type="email"
          className={fieldClass}
          value={toEmail}
          onChange={(event) => setToEmail(event.target.value)}
          placeholder="Dejar vacío para enviarlo a tu correo de admin"
        />
        <p className="mt-1.5 text-xs text-slate-500">
          El mensaje de prueba incluye ambos documentos con una fecha de
          vencimiento de ejemplo (en 7 días).
        </p>
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="button"
          disabled={sending}
          onClick={() => void handleSend()}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#227DE8] bg-white px-4 text-sm font-medium text-[#227DE8] shadow-sm transition hover:bg-[#227DE8]/5 disabled:pointer-events-none disabled:opacity-60"
        >
          {sending ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Enviando…
            </>
          ) : (
            <>
              <Mail className="size-4" aria-hidden />
              Enviar correo de prueba
            </>
          )}
        </button>
      </div>
    </SettingsCard>
  );
}
