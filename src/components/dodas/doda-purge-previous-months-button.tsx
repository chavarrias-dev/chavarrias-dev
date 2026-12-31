"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useDodaDashboard } from "@/components/dodas/doda-dashboard-context";

type PreviewPayload = {
  ok?: boolean;
  error?: string;
  count?: number;
  currentMonthLabel?: string;
};

type PurgePayload = {
  ok?: boolean;
  error?: string;
  deleted?: number;
  filesRemoved?: number;
  currentMonthLabel?: string;
};

export function DodaPurgePreviousMonthsButton() {
  const { refreshDashboard } = useDodaDashboard();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handlePurge() {
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const previewRes = await fetch("/api/doda/purge-previous-months", {
        method: "GET",
        cache: "no-store",
      });
      const preview = (await previewRes.json()) as PreviewPayload;
      if (!previewRes.ok || !preview.ok) {
        throw new Error(
          preview.error || "No se pudo revisar cuántos DODAs se borrarían",
        );
      }

      const count = preview.count ?? 0;
      const month = preview.currentMonthLabel ?? "este mes";

      if (count === 0) {
        setMessage(`No hay DODAs de meses anteriores a ${month} para borrar.`);
        return;
      }

      const confirmed = window.confirm(
        `Se van a borrar ${count} DODA(s) de meses anteriores a ${month}.\n\n` +
          "Se eliminan por completo (registro y archivos). Los de este mes se quedan.\n\n" +
          "Esta acción no se puede deshacer. ¿Continuar?",
      );
      if (!confirmed) return;

      const purgeRes = await fetch("/api/doda/purge-previous-months", {
        method: "POST",
      });
      const result = (await purgeRes.json()) as PurgePayload;
      if (!purgeRes.ok || !result.ok) {
        throw new Error(result.error || "No se pudieron borrar los DODAs");
      }

      const deleted = result.deleted ?? 0;
      const files = result.filesRemoved ?? 0;
      setMessage(
        deleted === 0
          ? "No había DODAs de meses pasados para borrar."
          : `Listo: se borraron ${deleted} DODA(s)${
              files > 0 ? ` y ${files} archivo(s)` : ""
            }. Se conservaron los de ${result.currentMonthLabel ?? month}.`,
      );
      await refreshDashboard();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron borrar los DODAs de meses pasados",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <h2 className="text-base font-medium text-slate-800">
            Limpiar meses pasados
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Borra por completo los DODAs de meses anteriores para que no se
            acumule información vieja. Los del mes actual se conservan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void handlePurge();
          }}
          disabled={loading}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-sm font-medium text-red-700 shadow-sm transition hover:bg-red-50 disabled:cursor-wait disabled:opacity-70"
        >
          {loading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Trash2 className="size-4" aria-hidden />
          )}
          {loading ? "Borrando…" : "Borrar meses pasados"}
        </button>
      </div>

      {error ? (
        <p
          className="border-t border-red-100 bg-red-50 px-4 py-2.5 text-sm text-red-800 sm:px-6"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {message ? (
        <p className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-sm text-slate-700 sm:px-6">
          {message}
        </p>
      ) : null}
    </section>
  );
}
