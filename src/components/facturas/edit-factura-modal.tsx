"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ComprobantePreview } from "@/components/facturas/comprobante-preview";
import { EditFacturaForm } from "@/components/facturas/edit-factura-form";
import { ModalShell } from "@/components/ui/modal-shell";
import { loadFacturaForEdit } from "../../../app/dashboard/facturas/actions";

type EditPayload = Extract<
  Awaited<ReturnType<typeof loadFacturaForEdit>>,
  { ok: true }
>;

type EditFacturaModalProps = {
  facturaId: string | null;
  comprobanteUrl?: string | null;
  onClose: () => void;
};

export function EditFacturaModal({
  facturaId,
  comprobanteUrl = null,
  onClose,
}: EditFacturaModalProps) {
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
      panelClassName={`font-poppins flex max-h-[min(92vh,920px)] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl ${comprobanteUrl ? "max-w-6xl" : "max-w-4xl"}`}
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
          <div
            className={
              comprobanteUrl
                ? "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]"
                : undefined
            }
          >
            <EditFacturaForm
              key={payload.factura.id}
              factura={payload.factura}
              clients={payload.clients}
              canAssignPaymentStatus={payload.canAssignPaymentStatus}
              popup
              onCancel={onClose}
            />
            {comprobanteUrl ? (
              <aside className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="mb-3 text-sm font-medium text-slate-800">
                  Comprobante de pago
                </p>
                <ComprobantePreview url={comprobanteUrl} compact />
              </aside>
            ) : null}
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}
