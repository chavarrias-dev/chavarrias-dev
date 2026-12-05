"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

/** Overlay a pantalla completa mientras la server action del form está pendiente. */
export function FacturaFormPendingOverlay({
  message = "Enviando…",
}: {
  message?: string;
}) {
  const { pending } = useFormStatus();
  if (!pending) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 px-4 backdrop-blur-[1px]"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-8 py-8 shadow-xl">
        <Loader2
          className="size-9 animate-spin text-[#227DE8]"
          aria-hidden
        />
        <p className="text-center text-base font-medium text-slate-900">
          {message}
        </p>
        <p className="text-center text-xs text-slate-500">
          No cierres ni recargues esta pestaña
        </p>
      </div>
    </div>
  );
}

type FacturaSubmitButtonProps = {
  idleLabel: string;
  pendingLabel: string;
  className: string;
  variant?: "primary" | "outline";
};

export function FacturaSubmitButton({
  idleLabel,
  pendingLabel,
  className,
}: FacturaSubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <button type="submit" disabled={pending} className={className} aria-busy={pending}>
      {pending ? (
        <span className="inline-flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {pendingLabel}
        </span>
      ) : (
        idleLabel
      )}
    </button>
  );
}
