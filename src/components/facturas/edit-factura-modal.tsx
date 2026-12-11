"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { EditFacturaForm } from "@/components/facturas/edit-factura-form";
import { ModalShell } from "@/components/ui/modal-shell";
import { loadFacturaForEdit } from "../../../app/dashboard/facturas/actions";

type EditPayload = Extract<
  Awaited<ReturnType<typeof loadFacturaForEdit>>,
  { ok: true }
>;

type EditFacturaModalProps = {
  facturaId: string | null;
  onClose: () => void;
};

export function EditFacturaModal({ facturaId, onClose }: EditFacturaModalProps) {
  const [payload, setPayload] = useState<EditPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!facturaId) {
      setPayload(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setPayload(null);

    void loadFacturaForEdit(facturaId).then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPayload(result);
    });

    return () => {
      cancelled = true;
    };
  }, [facturaId]);

  return (
    <ModalShell
      open={facturaId != null}
      onClose={onClose}
      align="center"
      overlayClassName="bg-slate-900/40 backdrop-blur-[1px]"
      panelClassName="font-poppins flex max-h-[min(92vh,880px)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-lg font-medium tracking-tight text-slate-900">
            Editar factura
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {payload?.factura.numero_factura
              ? payload.factura.numero_factura
              : "Actualiza los datos o el archivo."}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100"
          aria-label="Cerrar"
        >
          <X className="size-5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Cargando factura…
          </p>
        ) : error ? (
          <p
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            {error}
          </p>
        ) : payload ? (
          <EditFacturaForm
            key={payload.factura.id}
            factura={payload.factura}
            clients={payload.clients}
            canAssignPaymentStatus={payload.canAssignPaymentStatus}
            popup
            onCancel={onClose}
          />
        ) : null}
      </div>
    </ModalShell>
  );
}
