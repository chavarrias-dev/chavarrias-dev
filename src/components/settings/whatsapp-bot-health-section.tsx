"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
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

export function WhatsappBotHealthSection() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<WhatsappBotHealthReport | null>(null);

  async function runCheck() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/settings/whatsapp-bot-health", {
        method: "GET",
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        report?: WhatsappBotHealthReport;
      };
      if (!response.ok || !payload.ok || !payload.report) {
        throw new Error(payload.error || "No se pudo revisar el bot");
      }
      setReport(payload.report);
    } catch (err) {
      setReport(null);
      setError(
        err instanceof Error ? err.message : "No se pudo revisar el bot",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <SettingsCard
      title="Estado del bot de WhatsApp"
      description="Revisa cada día si Evolution está conectado, si el bot puede responder y si hubo errores al enviar avisos automáticos."
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600">
          Comprueba la conexión y los últimos fallos de envío sin salir de
          Configuración.
        </p>
        <button
          type="button"
          onClick={() => {
            void runCheck();
          }}
          disabled={loading}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#227DE8] px-4 text-sm font-medium text-white shadow-sm transition hover:bg-[#1a6ed4] disabled:cursor-wait disabled:opacity-70"
        >
          {loading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <RefreshCw className="size-4" aria-hidden />
          )}
          {loading ? "Revisando…" : "Revisar conexión del bot"}
        </button>
      </div>

      {error ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {report ? (
        <div className="space-y-4">
          <div
            className={`rounded-lg border px-3.5 py-3 text-sm ${overallClass(report.overall)}`}
          >
            <p className="font-medium">{overallLabel(report.overall)}</p>
            <p className="mt-0.5 text-xs opacity-90">
              Revisado el {formatCheckedAt(report.checkedAt)}
              {report.monitoredCount > 0
                ? ` · ${report.monitoredCount} DODA(s) en monitoreo`
                : ""}
            </p>
          </div>

          <ul className="space-y-2">
            {report.checks.map((check) => (
              <li
                key={check.id}
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5"
              >
                <StatusIcon status={check.status} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {check.label}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">{check.detail}</p>
                </div>
              </li>
            ))}
          </ul>

          {report.recentErrors.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-medium text-slate-800">
                Errores de envío recientes
              </p>
              <ul className="max-h-56 space-y-2 overflow-y-auto">
                {report.recentErrors.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950"
                  >
                    <p className="font-medium">
                      DODA {item.numeroIntegracion?.trim() || item.id.slice(0, 8)}
                      {item.at ? (
                        <span className="font-normal text-amber-800">
                          {" "}
                          · {formatCheckedAt(item.at)}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1 break-words text-amber-900/90">
                      {item.error}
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
