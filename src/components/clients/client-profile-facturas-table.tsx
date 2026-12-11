"use client";

import Link from "next/link";
import { useState } from "react";
import { ArchiveFileLink } from "@/components/files/archive-file-link";
import { AgregarComprobantePagoButton } from "@/components/facturas/agregar-comprobante-pago-button";
import { EditFacturaModal } from "@/components/facturas/edit-factura-modal";
import { ComprobanteArchivoLink } from "@/components/facturas/comprobante-archivo-link";
import { DeleteFacturaForm } from "@/components/facturas/delete-factura-form";
import { FacturaPaymentStatusSelect } from "@/components/facturas/factura-payment-status-select";
import { DASHBOARD_TABLE_SCROLL_CLASS } from "@/lib/dashboard-layout";
import type { ComplementoPagoRecord } from "@/lib/complemento-pago";
import { formatShortDate } from "@/lib/format-short-date";

export type ClientProfileFacturaRow = {
  id: string;
  numero_factura: string;
  fecha: string;
  monto: string;
  estado_pago?: string | null;
  complemento_fecha_pago?: string | null;
  complemento_archivo_url?: string | null;
  archivo_url: string | null;
};

type ClientProfileFacturasTableProps = {
  clientId: string;
  facturas: ClientProfileFacturaRow[];
  isStaff: boolean;
  isAdmin?: boolean;
  embedded?: boolean;
  comprobanteRecords?: ComplementoPagoRecord[];
};

const sectionShell =
  "overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm";

export function ClientProfileFacturasTable({
  clientId,
  facturas,
  isStaff,
  isAdmin = false,
  embedded = false,
  comprobanteRecords = [],
}: ClientProfileFacturasTableProps) {
  const [editingFacturaId, setEditingFacturaId] = useState<string | null>(null);
  const actionsColSpan = isStaff ? 7 : 6;
  const comprobanteFacturas = facturas.map((factura) => ({
    id: factura.id,
    numeroFactura: factura.numero_factura,
    fecha: factura.fecha,
    monto: factura.monto,
    clienteId: clientId,
  }));
  const comprobanteButtonClass =
    "inline-flex h-9 items-center justify-center rounded-lg border border-[#227DE8] bg-white px-3 text-sm font-medium text-[#227DE8] hover:bg-[#227DE8]/5";

  return (
    <section className={embedded ? undefined : "mb-10"}>
      {!embedded ? (
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-medium tracking-tight text-slate-900">
            Facturas
          </h2>
          {isStaff ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <AgregarComprobantePagoButton
                assignableFacturas={comprobanteFacturas}
                clients={[]}
                records={comprobanteRecords}
                lockedClienteId={clientId}
                className={comprobanteButtonClass}
              />
              <Link
                href={`/dashboard/facturas/new?cliente_id=${encodeURIComponent(clientId)}`}
                className="text-sm font-medium text-[#227DE8] underline-offset-2 hover:underline"
              >
                + Nueva factura
              </Link>
            </div>
          ) : null}
        </div>
      ) : isStaff ? (
        <div className="mb-4 flex flex-col items-stretch justify-end gap-2 sm:flex-row sm:items-center">
          <AgregarComprobantePagoButton
            assignableFacturas={comprobanteFacturas}
            clients={[]}
            records={comprobanteRecords}
            lockedClienteId={clientId}
            className={comprobanteButtonClass}
          />
          <Link
            href={`/dashboard/facturas/new?cliente_id=${encodeURIComponent(clientId)}`}
            className="text-sm font-medium text-[#227DE8] underline-offset-2 hover:underline"
          >
            + Nueva factura
          </Link>
        </div>
      ) : null}

      <div className={sectionShell}>
        <div className={DASHBOARD_TABLE_SCROLL_CLASS}>
          <table className="w-full min-w-[760px] text-left text-sm sm:min-w-[860px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80">
                <th className="px-4 py-3 font-medium text-slate-700">Número</th>
                <th className="px-4 py-3 font-medium text-slate-700">Fecha</th>
                <th className="px-4 py-3 font-medium text-slate-700">Monto</th>
                <th className="w-px whitespace-nowrap px-4 py-3 font-medium text-slate-700">
                  Estado
                </th>
                <th className="px-4 py-3 font-medium text-slate-700">
                  Comprobante de pago
                </th>
                <th className="px-4 py-3 font-medium text-slate-700">Archivo</th>
                {isStaff ? (
                  <th className="px-4 py-3 font-medium text-slate-700"> </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {facturas.length === 0 ? (
                <tr>
                  <td
                    colSpan={actionsColSpan}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    Este cliente aún no tiene facturas registradas.
                  </td>
                </tr>
              ) : (
                facturas.map((f) => (
                  <tr
                    key={f.id}
                    className="border-b border-slate-100 table-row-interactive last:border-0 hover:bg-slate-50/60"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {f.numero_factura}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatShortDate(f.fecha)}
                    </td>
                    <td className="px-4 py-3 text-slate-800">
                      {Number(f.monto).toLocaleString("es-MX", {
                        style: "currency",
                        currency: "MXN",
                      })}
                    </td>
                    <td className="w-px whitespace-nowrap px-4 py-3">
                      <FacturaPaymentStatusSelect
                        facturaId={f.id}
                        status={f.estado_pago}
                        canEdit={isAdmin}
                      />
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {f.complemento_fecha_pago ? (
                        <div className="flex flex-col items-start gap-1">
                          <span>{formatShortDate(f.complemento_fecha_pago)}</span>
                          {f.complemento_archivo_url ? (
                            <ComprobanteArchivoLink
                              href={f.complemento_archivo_url}
                            />
                          ) : null}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {f.archivo_url ? (
                        <ArchiveFileLink href={f.archivo_url} />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    {isStaff ? (
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingFacturaId(f.id)}
                            className="font-medium text-[#227DE8] underline-offset-2 hover:underline"
                          >
                            Editar
                          </button>
                          <DeleteFacturaForm facturaId={f.id} />
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {isStaff ? (
        <EditFacturaModal
          facturaId={editingFacturaId}
          comprobanteUrl={
            facturas.find((factura) => factura.id === editingFacturaId)
              ?.complemento_archivo_url ?? null
          }
          onClose={() => setEditingFacturaId(null)}
        />
      ) : null}
    </section>
  );
}
