"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { MxDateInput } from "@/components/forms/mx-date-input";
import { ModalShell } from "@/components/ui/modal-shell";
import { saveComplementoPago } from "../../../app/dashboard/facturas/complemento-actions";
import type {
  ComplementoPagoFactura,
  ComplementoPagoRecord,
} from "@/lib/complemento-pago";
import {
  COMPROBANTE_PAGO_ACCEPT,
  COMPROBANTE_PAGO_MAX_FACTURAS,
  isComprobantePhotoUrl,
} from "@/lib/comprobante-pago-file";
import { formatShortDate } from "@/lib/format-short-date";
import { uploadComprobantePagoFromBrowser } from "@/lib/upload-archive-client";

type ClientOption = {
  id: string;
  fullName: string;
};

type AgregarComprobantePagoButtonProps = {
  assignableFacturas: ComplementoPagoFactura[];
  clients: ClientOption[];
  records: ComplementoPagoRecord[];
  lockedClienteId?: string;
  initialClienteId?: string;
  className?: string;
};

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 outline-none transition focus:border-[#227DE8] focus:ring-2 focus:ring-[#227DE8]/20";

function todayIso(): string {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatMoney(monto: string): string {
  return Number(monto).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
  });
}

export function AgregarComprobantePagoButton({
  assignableFacturas,
  clients,
  records,
  lockedClienteId,
  initialClienteId = "",
  className,
}: AgregarComprobantePagoButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [clienteId, setClienteId] = useState(lockedClienteId || initialClienteId);
  const [fechaPago, setFechaPago] = useState(todayIso);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [file, setFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const linkedByFactura = useMemo(() => {
    const map = new Map<string, string>();
    for (const record of records) {
      for (const factura of record.facturas) {
        map.set(factura.id, record.fechaPago);
      }
    }
    return map;
  }, [records]);

  const visibleFacturas = useMemo(() => {
    if (!clienteId) return [];
    return assignableFacturas
      .filter((factura) => factura.clienteId === clienteId)
      .sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [assignableFacturas, clienteId]);

  function reset() {
    if (localPreview) URL.revokeObjectURL(localPreview);
    setDraftId(null);
    setClienteId(lockedClienteId || initialClienteId);
    setFechaPago(todayIso());
    setSelected(new Set());
    setFile(null);
    setLocalPreview(null);
    setDragOver(false);
    setError(null);
  }

  function openModal() {
    reset();
    setDraftId(crypto.randomUUID());
    setOpen(true);
  }

  function closeModal() {
    setOpen(false);
    reset();
  }

  function takeFile(next: File | null) {
    if (!next) return;
    if (localPreview) URL.revokeObjectURL(localPreview);
    setFile(next);
    setLocalPreview(URL.createObjectURL(next));
    setError(null);
  }

  function toggleFactura(id: string) {
    if (selected.has(id)) {
      setError(null);
      setSelected((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      return;
    }
    if (selected.size >= COMPROBANTE_PAGO_MAX_FACTURAS) {
      setError(
        `Un comprobante cubre como máximo ${COMPROBANTE_PAGO_MAX_FACTURAS} facturas`,
      );
      return;
    }
    setError(null);
    setSelected((current) => {
      const next = new Set(current);
      next.add(id);
      return next;
    });
  }

  function onSave() {
    if (!draftId) return;
    if (!clienteId) {
      setError("Elige el cliente");
      return;
    }
    if (!file) {
      setError("Arrastra o selecciona el comprobante");
      return;
    }
    if (selected.size < 1 || selected.size > COMPROBANTE_PAGO_MAX_FACTURAS) {
      setError(`Elige de 1 a ${COMPROBANTE_PAGO_MAX_FACTURAS} facturas`);
      return;
    }
    setError(null);
    const facturaIds = [...selected];
    const comprobanteId = draftId;
    const chosen = file;

    startTransition(async () => {
      const uploaded = await uploadComprobantePagoFromBrowser(chosen, comprobanteId);
      if (!uploaded.ok) {
        setError(uploaded.error);
        return;
      }
      const result = await saveComplementoPago({
        complementoId: comprobanteId,
        clienteId,
        fechaPago,
        facturaIds,
        archivoUrl: uploaded.url,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      closeModal();
      router.refresh();
    });
  }

  const photoPreview = file ? isComprobantePhotoUrl(file.name) || file.type.startsWith("image/") : false;

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className={
          className ??
          "inline-flex h-10 w-full items-center justify-center rounded-lg border border-[#227DE8] bg-white px-4 text-sm font-medium text-[#227DE8] shadow-sm transition-all duration-200 hover:bg-[#227DE8]/5 sm:w-auto"
        }
      >
        Agregar comprobante de pago
      </button>

      <ModalShell
        open={open}
        onClose={closeModal}
        overlayClassName="bg-slate-900/40 backdrop-blur-[1px]"
        panelClassName="font-poppins flex max-h-[min(92vh,860px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-medium text-slate-900">
              Agregar comprobante de pago
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Sube la foto o el PDF y elige de 1 a 3 facturas.
            </p>
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Cerrar"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              takeFile(event.dataTransfer.files?.[0] ?? null);
            }}
            className={`rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
              dragOver
                ? "border-[#227DE8] bg-[#227DE8]/5"
                : "border-slate-300 bg-slate-50/70"
            }`}
          >
            <p className="text-sm font-medium text-slate-800">
              Arrastra el comprobante aquí
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Foto o PDF, máximo 25 MB
            </p>
            <label className="mt-4 inline-flex h-10 cursor-pointer items-center justify-center rounded-lg bg-[#227DE8] px-4 text-sm font-medium text-white hover:bg-[#1a6ed4]">
              Seleccionar archivo
              <input
                type="file"
                accept={COMPROBANTE_PAGO_ACCEPT}
                className="sr-only"
                onChange={(event) => {
                  takeFile(event.target.files?.[0] ?? null);
                  event.target.value = "";
                }}
              />
            </label>
            {file ? (
              <p className="mt-3 text-sm text-slate-700">{file.name}</p>
            ) : null}
          </div>

          {localPreview && file ? (
            photoPreview && !file.name.toLowerCase().endsWith(".heic") &&
            !file.name.toLowerCase().endsWith(".heif") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={localPreview}
                alt="Vista previa del comprobante"
                className="mx-auto max-h-56 w-auto max-w-full rounded-lg border border-slate-200 object-contain"
              />
            ) : file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf") ? (
              <iframe
                src={localPreview}
                title="Vista previa del comprobante"
                className="h-56 w-full rounded-lg border border-slate-200"
              />
            ) : null
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            {lockedClienteId ? null : (
              <div className="sm:col-span-2">
                <label htmlFor="comprobante-cliente" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Cliente
                </label>
                <select
                  id="comprobante-cliente"
                  className={fieldClass}
                  value={clienteId}
                  onChange={(event) => {
                    const next = event.target.value;
                    setClienteId(next);
                    setSelected(new Set());
                  }}
                >
                  <option value="">Selecciona un cliente</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="comprobante-fecha" className="mb-1.5 block text-sm font-medium text-slate-700">
                Fecha de pago
              </label>
              <MxDateInput
                id="comprobante-fecha"
                value={fechaPago}
                onValueChange={setFechaPago}
                className={fieldClass}
              />
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-700">
                Facturas que cubre
              </p>
              <span className="text-xs text-slate-500">
                {selected.size} de {COMPROBANTE_PAGO_MAX_FACTURAS}
              </span>
            </div>
            {!clienteId ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
                Elige el cliente para ver sus facturas.
              </p>
            ) : visibleFacturas.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
                Este cliente no tiene facturas.
              </p>
            ) : (
              <ul className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
                {visibleFacturas.map((factura) => {
                  const checked = selected.has(factura.id);
                  const atLimit =
                    !checked && selected.size >= COMPROBANTE_PAGO_MAX_FACTURAS;
                  const other = linkedByFactura.get(factura.id);
                  return (
                    <li key={factura.id}>
                      <label
                        className={`flex items-start gap-3 rounded-md px-2 py-2 ${atLimit ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-slate-50"}`}
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 accent-[#227DE8]"
                          checked={checked}
                          disabled={atLimit}
                          onChange={() => toggleFactura(factura.id)}
                        />
                        <span className="text-sm text-slate-800">
                          <span className="font-medium text-slate-900">
                            {factura.numeroFactura}
                          </span>
                          <span className="text-slate-500">
                            {" "}
                            · {formatShortDate(factura.fecha)} · {formatMoney(factura.monto)}
                          </span>
                          {other ? (
                            <span className="mt-0.5 block text-xs text-amber-800">
                              Ya está en el comprobante del {formatShortDate(other)}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={closeModal}
            disabled={isPending}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={isPending}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#227DE8] px-4 text-sm font-medium text-white hover:bg-[#1a6ed4] disabled:opacity-60"
          >
            {isPending ? "Guardando…" : "Guardar comprobante"}
          </button>
        </div>
      </ModalShell>
    </>
  );
}
