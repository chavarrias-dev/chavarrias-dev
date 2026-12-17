"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  QrCode,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { SettingsCard } from "@/components/settings/settings-card";
import type { WhatsappBotHealthReport } from "@/lib/whatsapp-bot-health-types";

function formatCheckedAt(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusIcon({ status }: { status: "ok" | "warn" | "error" }) {
  if (status === "ok") {
    return <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden />;
  }
  if (status === "warn") {
    return <AlertTriangle className="size-4 shrink-0 text-amber-600" aria-hidden />;
  }
  return <XCircle className="size-4 shrink-0 text-red-600" aria-hidden />;
}

function overallLabel(overall: WhatsappBotHealthReport["overall"]): string {
  if (overall === "ok") return "Todo en orden";
  if (overall === "warn") return "Hay avisos que revisar";
  return "Hay problemas de conexión o envío";
}

function overallClass(overall: WhatsappBotHealthReport["overall"]): string {
  if (overall === "ok") return "border-emerald-200 bg-emerald-50 text-emerald-900";
  if (overall === "warn") return "border-amber-200 bg-amber-50 text-amber-950";
  return "border-red-200 bg-red-50 text-red-900";
}

function evolutionNeedsReconnect(report: WhatsappBotHealthReport | null): boolean {
  if (!report) return false;
  const evolution = report.checks.find((check) => check.id === "evolution-connection");
  return evolution?.status === "error";
}

type N8nDelivery = {
  ok: boolean;
  delivered?: boolean;
  reason?: string;
  error?: string;
};

function n8nDeliveryLabel(n8n: N8nDelivery | null): string | null {
  if (!n8n) return null;
  if (n8n.ok && n8n.delivered) return "Estado compartido con las alertas automáticas.";
  if (n8n.ok && !n8n.delivered) {
    return "La conexión se revisó. Las alertas externas aún no están configuradas.";
  }
  return "La conexión se revisó, pero no se pudo avisar al sistema de alertas.";
}

export function WhatsappBotHealthSection() {
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectMessage, setConnectMessage] = useState<string | null>(null);
  const [n8nNote, setN8nNote] = useState<string | null>(null);
  const [qrBase64, setQrBase64] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [report, setReport] = useState<WhatsappBotHealthReport | null>(null);
  const pollRef = useRef<number | null>(null);
  const notifiedOpenRef = useRef(false);

  useEffect(() => {
    return () => {
      if (pollRef.current != null) {
        window.clearInterval(pollRef.current);
      }
    };
  }, []);

  async function runCheck(options?: { quiet?: boolean; notifyN8n?: boolean }) {
    const notifyN8n = options?.notifyN8n !== false;
    if (!options?.quiet) {
      setLoading(true);
      setError(null);
    }
    try {
      const query = notifyN8n ? "?notify_n8n=1" : "";
      const response = await fetch(`/api/settings/whatsapp-bot-health${query}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        report?: WhatsappBotHealthReport;
        n8n?: N8nDelivery | null;
      };
      if (!response.ok || !payload.ok || !payload.report) {
        throw new Error(payload.error || "No se pudo revisar el bot");
      }
      setReport(payload.report);
      if (notifyN8n) {
        setN8nNote(n8nDeliveryLabel(payload.n8n ?? null));
      }

      if (payload.report.evolutionConnected) {
        setQrBase64(null);
        setPairingCode(null);
        setConnectMessage(
          "WhatsApp ya está conectado. Los avisos automáticos pueden enviarse.",
        );
        if (pollRef.current != null) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
        notifiedOpenRef.current = true;
      }
      return payload.report;
    } catch (err) {
      if (!options?.quiet) {
        setReport(null);
        setError(
          err instanceof Error ? err.message : "No se pudo revisar el bot",
        );
      }
      return null;
    } finally {
      if (!options?.quiet) {
        setLoading(false);
      }
    }
  }

  function startPolling() {
    if (pollRef.current != null) {
      window.clearInterval(pollRef.current);
    }
    notifiedOpenRef.current = false;
    pollRef.current = window.setInterval(() => {
      void runCheck({ quiet: true, notifyN8n: !notifiedOpenRef.current });
    }, 4000);
  }

  async function reconnect() {
    setConnecting(true);
    setError(null);
    setConnectMessage(null);
    setN8nNote(null);
    setQrBase64(null);
    setPairingCode(null);
    try {
      const response = await fetch("/api/settings/whatsapp-bot-health/connect", {
        method: "POST",
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        connected?: boolean;
        qrBase64?: string | null;
        pairingCode?: string | null;
        message?: string;
        n8n?: N8nDelivery | null;
      };
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "No se pudo iniciar la reconexión");
      }

      setConnectMessage(payload.message ?? "Reconexión iniciada.");
      setQrBase64(payload.qrBase64 ?? null);
      setPairingCode(payload.pairingCode ?? null);
      setN8nNote(n8nDeliveryLabel(payload.n8n ?? null));

      if (payload.connected) {
        await runCheck({ quiet: true, notifyN8n: false });
      } else {
        startPolling();
        await runCheck({ quiet: true, notifyN8n: false });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo reconectar el bot",
      );
    } finally {
      setConnecting(false);
    }
  }

  const showReconnect = evolutionNeedsReconnect(report) || Boolean(qrBase64);

  return (
    <SettingsCard
      title="Chavarrias bot"
      description="Aquí ves si el WhatsApp del bot está conectado. Si se desconecta, puedes volver a vincularlo con el código QR."
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600">
          Revisa el estado o reconecta el bot cuando haga falta. Si está
          desconectado, los avisos automáticos no se envían.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {showReconnect ? (
            <button
              type="button"
              onClick={() => {
                void reconnect();
              }}
              disabled={loading || connecting}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-[#227DE8] bg-white px-4 text-sm font-medium text-[#227DE8] shadow-sm transition hover:bg-[#227DE8]/5 disabled:cursor-wait disabled:opacity-70"
            >
              {connecting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <QrCode className="size-4" aria-hidden />
              )}
              {connecting ? "Generando QR…" : "Reconectar WhatsApp"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              void runCheck({ notifyN8n: true });
            }}
            disabled={loading || connecting}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#227DE8] px-4 text-sm font-medium text-white shadow-sm transition hover:bg-[#1a6ed4] disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="size-4" aria-hidden />
            )}
            {loading ? "Revisando…" : "Revisar conexión"}
          </button>
        </div>
      </div>

      {error ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {connectMessage ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
          {connectMessage}
        </p>
      ) : null}

      {n8nNote ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
          {n8nNote}
        </p>
      ) : null}

      {qrBase64 || pairingCode ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm font-medium text-slate-900">
            Escanea para vincular el bot
          </p>
          <p className="mt-1 text-xs text-slate-500">
            En el celular: WhatsApp → Dispositivos vinculados → Vincular un
            dispositivo.
          </p>
          {qrBase64 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrBase64}
              alt="Código QR para reconectar WhatsApp"
              className="mx-auto mt-4 size-56 rounded-lg border border-slate-200 bg-white object-contain p-2"
            />
          ) : null}
          {pairingCode ? (
            <p className="mt-3 text-center text-sm text-slate-700">
              Código de emparejamiento:{" "}
              <span className="font-mono font-semibold tracking-wide">
                {pairingCode}
              </span>
            </p>
          ) : null}
        </div>
      ) : null}

      {report ? (
        <div className="space-y-4">
          <div
            className={`rounded-lg border px-3.5 py-3 text-sm ${overallClass(
              report.evolutionConnected ? "ok" : report.overall,
            )}`}
          >
            <div className="flex items-start gap-2.5">
              <StatusIcon
                status={report.evolutionConnected ? "ok" : report.overall}
              />
              <div className="min-w-0">
                <p className="font-medium">
                  {report.evolutionConnected
                    ? "Chavarrias bot conectado"
                    : overallLabel(report.overall)}
                </p>
                <p className="mt-0.5 text-xs opacity-90">
                  {report.evolutionConnected
                    ? "Los avisos por WhatsApp pueden enviarse con normalidad."
                    : "Si ves este aviso, usa «Reconectar WhatsApp» y escanea el código."}
                </p>
                <p className="mt-1 text-xs opacity-80">
                  Revisado el {formatCheckedAt(report.checkedAt)}
                  {report.monitoredCount > 0
                    ? ` · ${report.monitoredCount} DODA(s) en seguimiento`
                    : ""}
                </p>
              </div>
            </div>
          </div>

          {report.recentErrors.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-medium text-slate-800">
                Avisos que no se pudieron enviar
              </p>
              <ul className="max-h-56 space-y-2 overflow-y-auto">
                {report.recentErrors.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950"
                  >
                    <p className="font-medium">
                      DODA {item.numeroIntegracion?.trim() || "sin número"}
                      {item.at ? (
                        <span className="font-normal text-amber-800">
                          {" "}
                          · {formatCheckedAt(item.at)}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1 text-amber-900/90">
                      No se envió el aviso. Revisa la conexión del bot e
                      inténtalo de nuevo.
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </SettingsCard>
  );
}
