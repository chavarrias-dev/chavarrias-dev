"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArchiveFileLink } from "@/components/files/archive-file-link";
import { FacturaArchiveFilesInput } from "@/components/files/factura-archive-files-input";
import { FacturaCorreosAdicionalesField } from "@/components/facturas/factura-correos-adicionales-field";
import { FacturaPaymentStatusBadge } from "@/components/facturas/factura-payment-status-badge";
import { FacturaPaymentStatusField } from "@/components/facturas/factura-payment-status-field";
import {
  FacturaFormPendingOverlay,
  FacturaSubmitButton,
} from "@/components/facturas/factura-form-pending";
import { MxDateInput } from "@/components/forms/mx-date-input";
import type { ClientOption } from "@/components/clients/types";
import {
  resendFacturaEmail,
  updateFactura,
  updateFacturaPopup,
} from "../../../app/dashboard/facturas/actions";

export type EditFacturaInitial = {
  id: string;
  cliente_id: string;
  numero_factura: string;
  fecha: string;
  monto: string;
  estado_pago?: string | null;
  notas: string | null;
  correos_adicionales: string | null;
  archivo_url: string | null;
};

type EditFacturaFormProps = {
  factura: EditFacturaInitial;
  clients: ClientOption[];
  errorMessage?: string;
  noticeMessage?: string;
  noticeError?: boolean;
  /** Solo admin puede cambiar el estado de pago. */
  canAssignPaymentStatus?: boolean;
  /** Edición dentro del popup del listado. */
  popup?: boolean;
  onCancel?: () => void;
};

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 shadow-none outline-none transition-all duration-200 placeholder:text-slate-400 focus:border-[#227DE8] focus:ring-2 focus:ring-[#227DE8]/20";

function formatDateForInput(isoOrDate: string): string {
  if (!isoOrDate) return "";
  const d = isoOrDate.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : "";
}

function formatMontoForInput(monto: string): string {
  const n = Number.parseFloat(monto);
  if (!Number.isFinite(n)) return monto;
  return String(n);
}

export function EditFacturaForm({
  factura,
  clients,
  errorMessage,
  noticeMessage,
  noticeError,
  canAssignPaymentStatus = false,
  popup = false,
  onCancel,
}: EditFacturaFormProps) {
  const [popupState, popupAction] = useActionState(updateFacturaPopup, null);
  const fechaInput = formatDateForInput(factura.fecha);
  const montoInput = formatMontoForInput(factura.monto);
  const selectedClient =
    clients.find((client) => client.id === factura.cliente_id) ?? null;
  const clientEmail = selectedClient?.email?.trim() ?? "";

  const shownError = popup ? popupState?.error : errorMessage;

  return (
    <div className={popup ? "w-full" : "mx-auto w-full max-w-xl"}>
      {popup ? null : (
        <header className="mb-8">
          <h1 className="text-2xl font-medium tracking-tight text-slate-900">
            Editar factura
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Actualiza los datos o reemplaza el PDF.
          </p>
        </header>
      )}

      <form
        action={popup ? popupAction : updateFactura}
        className="space-y-5"
      >
        {popup ? <input type="hidden" name="popup" value="1" /> : null}
        <FacturaFormPendingOverlay message="Guardando y enviando…" />
        <input type="hidden" name="factura_id" value={factura.id} />

        <div className={popup ? "grid gap-5 sm:grid-cols-2" : "space-y-5"}>
          <div>
            <label
              htmlFor="cliente_id"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Cliente <span className="text-red-600">*</span>
            </label>
            <select
              id="cliente_id"
              name="cliente_id"
              required
              className={fieldClass}
              defaultValue={factura.cliente_id}
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="numero_factura"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Número de factura <span className="text-red-600">*</span>
            </label>
            <input
              id="numero_factura"
              name="numero_factura"
              type="text"
              required
              defaultValue={factura.numero_factura}
              className={fieldClass}
              placeholder="Ej. A-1234"
            />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="fecha"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Fecha <span className="text-red-600">*</span>
            </label>
            <MxDateInput
              id="fecha"
              name="fecha"
              required
              defaultValue={fechaInput}
              className={fieldClass}
            />
          </div>
          <div>
            <label
              htmlFor="monto"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Monto <span className="text-red-600">*</span>
            </label>
            <input
              id="monto"
              name="monto"
              type="text"
              inputMode="decimal"
              required
              defaultValue={montoInput}
              className={fieldClass}
              placeholder="0.00"
            />
          </div>
        </div>

        {canAssignPaymentStatus ? (
          <FacturaPaymentStatusField
            defaultValue={factura.estado_pago}
            className={fieldClass}
          />
        ) : (
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700">
              Estado de pago
            </p>
            <FacturaPaymentStatusBadge status={factura.estado_pago} />
            <p className="mt-1.5 text-xs text-slate-500">
              Solo un administrador puede cambiar este estado.
            </p>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
          <label htmlFor="notas" className="mb-1.5 block text-sm font-medium text-slate-700">
            Descripción para correo
          </label>
          <p className="mb-2 text-xs text-slate-500">
            Texto completo del email al cliente. Puedes agregar, quitar o cambiar
            líneas libremente.
          </p>
          <textarea
            id="notas"
            name="notas"
            rows={14}
            defaultValue={factura.notas ?? ""}
            className={`${fieldClass} min-h-[280px] resize-y bg-white font-mono text-[13px] leading-relaxed`}
          />
        </div>

        {factura.archivo_url ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm">
            <span className="text-slate-600">Archivo actual: </span>
            <ArchiveFileLink href={factura.archivo_url} current />
          </div>
        ) : null}

        <div>
          <label htmlFor="archivo" className="mb-1.5 block text-sm font-medium text-slate-700">
            Reemplazar archivos (opcional)
          </label>
          <FacturaArchiveFilesInput id="archivo" />
          <p className="mt-1.5 text-xs text-slate-500">
            Puedes subir hasta 10 archivos (PDF, XML, ZIP o RAR). Se comprimen
            en un solo ZIP en el sistema y se envían todos por correo.
          </p>
        </div>

        {noticeMessage ? (
          <p
            className={`rounded-lg border px-3.5 py-2.5 text-sm ${
              noticeError
                ? "border-amber-200/90 bg-amber-50/90 text-amber-950"
                : "border-emerald-200/90 bg-emerald-50/90 text-emerald-900"
            }`}
            role={noticeError ? "alert" : "status"}
          >
            {noticeMessage}
          </p>
        ) : null}

        {shownError ? (
          <p
            className="rounded-lg border border-red-200/80 bg-red-50/90 px-3.5 py-2.5 text-sm text-red-800"
            role="alert"
          >
            {shownError}
          </p>
        ) : null}

        <FacturaCorreosAdicionalesField
          clientEmail={clientEmail}
          defaultValue={factura.correos_adicionales ?? ""}
        />

        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3">
          <input
            type="checkbox"
            name="enviar_correo"
            value="1"
            className="mt-1 h-4 w-4 rounded border-slate-300 text-[#227DE8] focus:ring-[#227DE8]/30"
          />
          <span className="text-sm text-slate-700">
            Enviar correo al guardar (cliente + correos adicionales)
          </span>
        </label>

        <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap sm:justify-end">
          {popup && onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-all duration-200 hover:bg-slate-50"
            >
              Cancelar
            </button>
          ) : (
            <Link
              href="/dashboard/facturas"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-all duration-200 hover:bg-slate-50"
            >
              Cancelar
            </Link>
          )}
          <FacturaSubmitButton
            idleLabel="Guardar cambios"
            pendingLabel="Guardando…"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#227DE8] px-4 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#1a6ed4] hover:shadow disabled:cursor-wait disabled:opacity-80"
          />
        </div>
      </form>

      <form action={resendFacturaEmail} className="mt-6 border-t border-slate-200 pt-6">
        <FacturaFormPendingOverlay message="Enviando correo…" />
        <input type="hidden" name="factura_id" value={factura.id} />
        <p className="mb-3 text-sm text-slate-600">
          Reenvía el correo con la factura actual al cliente y a los correos
          adicionales guardados.
        </p>
        <FacturaSubmitButton
          idleLabel="Reenviar correo"
          pendingLabel="Enviando correo…"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-[#227DE8] bg-white px-4 text-sm font-medium text-[#227DE8] shadow-sm transition-all duration-200 hover:bg-[#227DE8]/5 disabled:cursor-wait disabled:opacity-80"
        />
      </form>
    </div>
  );
}
