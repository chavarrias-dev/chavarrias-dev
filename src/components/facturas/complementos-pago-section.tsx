"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MxDateInput } from "@/components/forms/mx-date-input";
import { ComprobanteArchivoLink } from "@/components/facturas/comprobante-archivo-link";
import {
  deleteComplementoPago,
  saveComplementoPago,
} from "../../../app/dashboard/facturas/complemento-actions";
import type {
  ComplementoPagoFactura,
  ComplementoPagoRecord,
} from "@/lib/complemento-pago";
import {
  COMPROBANTE_PAGO_ACCEPT,
  COMPROBANTE_PAGO_MAX_FACTURAS,
} from "@/lib/comprobante-pago-file";
import { formatShortDate } from "@/lib/format-short-date";
import { uploadComprobantePagoFromBrowser } from "@/lib/upload-archive-client";

type ClientOption = {
  id: string;
  fullName: string;
};

type ComplementosPagoSectionProps = {
  records: ComplementoPagoRecord[];
  assignableFacturas: ComplementoPagoFactura[];
  clients: ClientOption[];
  clientNames: Record<string, string>;
  isStaff: boolean;
  /** En el perfil del cliente el complemento siempre es de ese cliente. */
  lockedClienteId?: string;
  initialClienteId?: string;
  loadError?: string | null;
};

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 shadow-none outline-none transition-all duration-200 placeholder:text-slate-400 focus:border-[#227DE8] focus:ring-2 focus:ring-[#227DE8]/20";

function formatMoney(monto: string): string {
  return Number(monto).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
  });
}

export function ComplementosPagoSection({
  records,
  assignableFacturas,
  clients,
  clientNames,
  isStaff,
  lockedClienteId,
  initialClienteId = "",
  loadError,
}: ComplementosPagoSectionProps) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [clienteId, setClienteId] = useState(
    lockedClienteId || initialClienteId,
  );
  const [fechaPago, setFechaPago] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [draftId, setDraftId] = useState<string | null>(null);
  const [archivoUrl, setArchivoUrl] = useState<string | null>(null);
  const [archivoName, setArchivoName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const complementoByFacturaId = useMemo(() => {
    const map = new Map<string, ComplementoPagoRecord>();
    for (const record of records) {
      for (const factura of record.facturas) {
        map.set(factura.id, record);
      }
    }
    return map;
  }, [records]);

  const visibleFacturas = useMemo(() => {
    if (!clienteId) return [];
    return assignableFacturas
      .filter((factura) => factura.clienteId === clienteId)
      .sort((a, b) => {
        const fechaCmp = b.fecha.localeCompare(a.fecha);
        if (fechaCmp !== 0) return fechaCmp;
        return a.numeroFactura.localeCompare(b.numeroFactura, "es", {
          numeric: true,
        });
      });
  }, [assignableFacturas, clienteId]);

  function openCreate() {
    setEditingId("new");
    setDraftId(crypto.randomUUID());
    setClienteId(lockedClienteId || initialClienteId || "");
    setFechaPago("");
    setSelected(new Set());
    setArchivoUrl(null);
    setArchivoName("");
    setFormError(null);
  }

  function openEdit(record: ComplementoPagoRecord) {
    setEditingId(record.id);
    setDraftId(record.id);
    setClienteId(record.clienteId);
    setFechaPago(record.fechaPago.slice(0, 10));
    setSelected(new Set(record.facturas.map((factura) => factura.id)));
    setArchivoUrl(record.archivoUrl);
    setArchivoName("");
    setFormError(null);
  }

  function closeForm() {
    setEditingId(null);
    setDraftId(null);
    setArchivoUrl(null);
    setArchivoName("");
    setFormError(null);
  }

  function toggleFactura(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
        return next;
      }
      if (next.size >= COMPROBANTE_PAGO_MAX_FACTURAS) {
        setFormError(
          `Un comprobante cubre como máximo ${COMPROBANTE_PAGO_MAX_FACTURAS} facturas`,
        );
        return current;
      }
      setFormError(null);
      next.add(id);
      return next;
    });
  }

  async function onArchivoChange(file: File | null) {
    if (!file || !draftId) return;
    setFormError(null);
    setUploading(true);
    const uploaded = await uploadComprobantePagoFromBrowser(file, draftId);
    setUploading(false);
    if (!uploaded.ok) {
      setFormError(uploaded.error);
      return;
    }
    setArchivoUrl(uploaded.url);
    setArchivoName(file.name);
  }

  function onClienteChange(nextClienteId: string) {
    setClienteId(nextClienteId);
    setSelected((current) => {
      const allowed = new Set(
        assignableFacturas
          .filter((factura) => factura.clienteId === nextClienteId)
          .map((factura) => factura.id),
      );
      return new Set([...current].filter((id) => allowed.has(id)));
    });
  }

  function onSave() {
    if (!editingId || !draftId) return;
    if (!archivoUrl) {
      setFormError("Sube el comprobante en foto o PDF");
      return;
    }
    if (
      selected.size < 1 ||
      selected.size > COMPROBANTE_PAGO_MAX_FACTURAS
    ) {
      setFormError(
        `Elige de 1 a ${COMPROBANTE_PAGO_MAX_FACTURAS} facturas`,
      );
      return;
    }
    setFormError(null);
    const facturaIds = [...selected];

    startTransition(async () => {
      const result = await saveComplementoPago({
        complementoId: draftId,
        clienteId,
        fechaPago,
        facturaIds,
        archivoUrl,
      });
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      closeForm();
      router.refresh();
    });
  }

  function onDelete(record: ComplementoPagoRecord) {
    const label = formatShortDate(record.fechaPago);
    if (
      !confirm(
        `¿Quitar el comprobante de pago del ${label}? Las facturas se conservan y dejan de estar enlazadas.`,
      )
    ) {
      return;
    }

    startTransition(async () => {
      const result = await deleteComplementoPago(record.id);
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      if (editingId === record.id) closeForm();
      router.refresh();
    });
  }

  const showClient = !lockedClienteId;

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 className="text-base font-medium tracking-tight text-slate-900">
            Comprobantes de pago
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Foto o PDF del pago, enlazado a 1, 2 o 3 facturas.
          </p>
        </div>
        {isStaff && editingId == null ? (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#227DE8] px-4 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#1a6ed4]"
          >
            Nuevo comprobante
          </button>
        ) : null}
      </div>

      {loadError ? (
        <p className="mx-4 mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:mx-5">
          No se pudieron cargar los comprobantes: {loadError}
        </p>
      ) : null}

      {formError && editingId == null ? (
        <p className="mx-4 mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:mx-5" role="alert">
          {formError}
        </p>
      ) : null}

      {editingId ? (
        <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
          <h3 className="text-sm font-medium text-slate-900">
            {editingId === "new"
              ? "Nuevo comprobante de pago"
              : "Editar comprobante de pago"}
          </h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {lockedClienteId ? null : (
              <div className="sm:col-span-2">
                <label
                  htmlFor="complemento-cliente"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Cliente <span className="text-red-600">*</span>
                </label>
                <select
                  id="complemento-cliente"
                  className={fieldClass}
                  value={clienteId}
                  disabled={editingId !== "new" || isPending}
                  onChange={(event) => onClienteChange(event.target.value)}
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
              <label
                htmlFor="complemento-fecha"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Fecha de pago <span className="text-red-600">*</span>
              </label>
              <MxDateInput
                id="complemento-fecha"
                value={fechaPago}
                onValueChange={setFechaPago}
                className={fieldClass}
              />
            </div>
            <div>
              <label
                htmlFor="complemento-archivo"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Comprobante (foto o PDF) <span className="text-red-600">*</span>
              </label>
              <input
                id="complemento-archivo"
                type="file"
                accept={COMPROBANTE_PAGO_ACCEPT}
                disabled={uploading || isPending || !draftId}
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = "";
                  void onArchivoChange(file);
                }}
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-[#227DE8]/10 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-[#227DE8]"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                {uploading
                  ? "Subiendo comprobante…"
                  : archivoName
                    ? archivoName
                    : "JPG, PNG, WEBP, HEIC o PDF. Máximo 25 MB."}
              </p>
              {archivoUrl ? (
                <div className="mt-2">
                  <ComprobanteArchivoLink href={archivoUrl} current />
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-700">
                Facturas que cubre <span className="text-red-600">*</span>
              </p>
              {visibleFacturas.length > 0 ? (
                <div className="flex items-center gap-3 text-xs font-medium">
                  <span className="text-slate-500">
                    {selected.size} de {COMPROBANTE_PAGO_MAX_FACTURAS}
                  </span>
                  <button
                    type="button"
                    className="text-slate-500 underline-offset-2 hover:underline"
                    onClick={() => setSelected(new Set())}
                  >
                    Quitar selección
                  </button>
                </div>
              ) : null}
            </div>
            <p className="mb-2 text-xs text-slate-500">
              Elige de 1 a 3 facturas. Quedan enlazadas a este comprobante. Si
              una ya estaba en otro, pasa a este.
            </p>
            {!clienteId ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
                Elige el cliente para ver sus facturas.
              </p>
            ) : visibleFacturas.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
                Este cliente no tiene facturas para asignar.
              </p>
            ) : (
              <ul className="max-h-72 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
                {visibleFacturas.map((factura) => {
                  const other = complementoByFacturaId.get(factura.id);
                  const inOther =
                    other && other.id !== editingId
                      ? formatShortDate(other.fechaPago)
                      : null;
                  const checked = selected.has(factura.id);
                  const atLimit =
                    !checked && selected.size >= COMPROBANTE_PAGO_MAX_FACTURAS;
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
                        <span className="min-w-0 text-sm text-slate-800">
                          <span className="font-medium text-slate-900">
                            {factura.numeroFactura}
                          </span>
                          <span className="text-slate-500">
                            {" "}
                            · {formatShortDate(factura.fecha)} ·{" "}
                            {formatMoney(factura.monto)}
                          </span>
                          {inOther ? (
                            <span className="mt-0.5 block text-xs text-amber-800">
                              Ya está en el comprobante del {inOther}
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

          {formError ? (
            <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
              {formError}
            </p>
          ) : null}

          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeForm}
              disabled={isPending || uploading}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={isPending || uploading}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#227DE8] px-4 text-sm font-medium text-white shadow-sm hover:bg-[#1a6ed4] disabled:opacity-60"
            >
              {uploading ? "Subiendo…" : isPending ? "Guardando…" : "Guardar comprobante"}
            </button>
          </div>
        </div>
      ) : null}

      {records.length === 0 && !loadError ? (
        <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-5">
          Aún no hay comprobantes de pago.
        </p>
      ) : records.length === 0 ? null : (
        <ul className="divide-y divide-slate-100">
          {records.map((record) => (
            <li key={record.id} className="px-4 py-4 sm:px-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    Fecha de pago: {formatShortDate(record.fechaPago)}
                  </p>
                  {showClient ? (
                    <p className="mt-0.5 text-sm text-slate-500">
                      {clientNames[record.clienteId] ?? "Cliente"}
                    </p>
                  ) : null}
                  {record.archivoUrl ? (
                    <div className="mt-2">
                      <ComprobanteArchivoLink href={record.archivoUrl} />
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">Sin archivo.</p>
                  )}
                  <p className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                    Facturas enlazadas
                  </p>
                  {record.facturas.length === 0 ? (
                    <p className="mt-1 text-sm text-slate-500">Sin facturas.</p>
                  ) : (
                    <ul className="mt-1 space-y-1">
                      {record.facturas.map((factura) => (
                        <li
                          key={factura.id}
                          className="text-sm text-slate-700"
                        >
                          <span className="font-medium text-slate-900">
                            {factura.numeroFactura}
                          </span>
                          <span className="text-slate-500">
                            {" "}
                            · {formatShortDate(factura.fecha)} ·{" "}
                            {formatMoney(factura.monto)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {isStaff ? (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(record)}
                      disabled={isPending}
                      className="text-sm font-medium text-[#227DE8] underline-offset-2 hover:underline disabled:opacity-60"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(record)}
                      disabled={isPending}
                      className="text-sm font-medium text-red-700 underline-offset-2 hover:underline disabled:opacity-60"
                    >
                      Quitar
                    </button>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
