"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownAZ, ArrowUpAZ, Pencil } from "lucide-react";
import { ArchiveFileLink } from "@/components/files/archive-file-link";
import { ComprobanteArchivoLink } from "@/components/facturas/comprobante-archivo-link";
import { EditFacturaModal } from "@/components/facturas/edit-factura-modal";
import { DeleteFacturaForm } from "@/components/facturas/delete-factura-form";
import { FacturaPaymentStatusSelect } from "@/components/facturas/factura-payment-status-select";
import { DASHBOARD_TABLE_SCROLL_CLASS } from "@/lib/dashboard-layout";

export type FacturasListRow = {
  id: string;
  numero_factura: string;
  fecha: string;
  monto: string;
  cliente_id: string;
  estado_pago?: string | null;
  complemento_fecha_pago?: string | null;
  complemento_archivo_url?: string | null;
  archivo_url: string | null;
  created_at: string | null;
};

type SortOrder = "desc" | "asc";

const SORT_STORAGE_KEY = "facturas-list-sort-order";

type FacturasListTableProps = {
  rows: FacturasListRow[];
  clientNames: Record<string, string>;
  isStaff: boolean;
  isAdmin?: boolean;
  hasFilters: boolean;
  showUnlinkedEmpty?: boolean;
};

function facturaMonthKey(fecha: string | null | undefined): string {
  if (!fecha) return "sin-fecha";
  const d = fecha.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(0, 7) : "sin-fecha";
}

function formatFacturaMonthHeading(monthKey: string): string {
  if (monthKey === "sin-fecha") return "Sin fecha";
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return monthKey;
  const label = new Date(year, month - 1, 1).toLocaleDateString("es-MX", {
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function compareFacturas(a: FacturasListRow, b: FacturasListRow, order: SortOrder): number {
  const fechaA = a.fecha?.slice(0, 10) ?? "";
  const fechaB = b.fecha?.slice(0, 10) ?? "";
  const fechaCmp = fechaA.localeCompare(fechaB);
  if (fechaCmp !== 0) {
    return order === "desc" ? -fechaCmp : fechaCmp;
  }
  const numCmp = a.numero_factura.localeCompare(b.numero_factura, "es", {
    numeric: true,
  });
  return order === "desc" ? -numCmp : numCmp;
}

function groupFacturasByMonth(
  rows: FacturasListRow[],
  order: SortOrder,
): { monthKey: string; items: FacturasListRow[] }[] {
  const sorted = [...rows].sort((a, b) => compareFacturas(a, b, order));
  const map = new Map<string, FacturasListRow[]>();
  for (const row of sorted) {
    const key = facturaMonthKey(row.fecha);
    const list = map.get(key);
    if (list) {
      list.push(row);
    } else {
      map.set(key, [row]);
    }
  }

  return [...map.entries()]
    .sort(([a], [b]) => {
      if (a === "sin-fecha") return 1;
      if (b === "sin-fecha") return -1;
      return order === "desc" ? b.localeCompare(a) : a.localeCompare(b);
    })
    .map(([monthKey, items]) => ({ monthKey, items }));
}

function FacturaArchivoLink({ href }: { href: string }) {
  const path = href.split("?")[0]?.split("#")[0] ?? href;
  const isZip = path.toLowerCase().endsWith(".zip");
  if (!isZip && !path.toLowerCase().endsWith(".pdf")) {
    return <ArchiveFileLink href={href} />;
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 font-medium text-[#227DE8] underline-offset-2 hover:underline"
    >
      <span aria-hidden>{isZip ? "🗜️" : "📄"}</span>
      {isZip ? "Ver ZIP" : "Ver PDF"}
    </a>
  );
}

export function FacturasListTable({
  rows,
  clientNames,
  isStaff,
  isAdmin = false,
  hasFilters,
  showUnlinkedEmpty = false,
}: FacturasListTableProps) {
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [editingFacturaId, setEditingFacturaId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(SORT_STORAGE_KEY);
      if (stored === "asc" || stored === "desc") {
        setSortOrder(stored);
      }
    } catch {
      // ignore
    }
  }, []);

  function toggleSortOrder() {
    setSortOrder((current) => {
      const next: SortOrder = current === "desc" ? "asc" : "desc";
      try {
        localStorage.setItem(SORT_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }

  const rowGroups = useMemo(
    () => groupFacturasByMonth(rows, sortOrder),
    [rows, sortOrder],
  );
  const colSpan = isStaff ? 9 : 8;
  const isNewestFirst = sortOrder === "desc";

  return (
    <div className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="text-xs text-slate-500">
          {isNewestFirst
            ? "Orden: más recientes primero"
            : "Orden: más antiguas primero"}
        </p>
        <button
          type="button"
          onClick={toggleSortOrder}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          aria-label={
            isNewestFirst
              ? "Cambiar a más antiguas primero"
              : "Cambiar a más recientes primero"
          }
        >
          {isNewestFirst ? (
            <ArrowDownAZ className="size-4 text-[#227DE8]" aria-hidden />
          ) : (
            <ArrowUpAZ className="size-4 text-[#227DE8]" aria-hidden />
          )}
          {isNewestFirst ? "Más antiguas primero" : "Más recientes primero"}
        </button>
      </div>

      <div className={DASHBOARD_TABLE_SCROLL_CLASS}>
        <table className="w-full min-w-[820px] text-left text-sm sm:min-w-[980px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80">
              <th className="px-4 py-3 font-medium text-slate-700">Número</th>
              <th className="px-4 py-3 font-medium text-slate-700">Fecha</th>
              <th className="px-4 py-3 font-medium text-slate-700">Cliente</th>
              <th className="px-4 py-3 font-medium text-slate-700">Monto</th>
              <th className="w-px whitespace-nowrap px-4 py-3 font-medium text-slate-700">
                Estado
              </th>
              <th className="px-4 py-3 font-medium text-slate-700">
                Comprobante de pago
              </th>
              <th className="px-4 py-3 font-medium text-slate-700">Archivo</th>
              <th className="px-4 py-3 font-medium text-slate-700">Alta</th>
              {isStaff ? (
                <th className="px-4 py-3 font-medium text-slate-700"> </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={colSpan}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  {hasFilters ? (
                    <>
                      No hay resultados con estos filtros.{" "}
                      <Link
                        href="/dashboard/facturas"
                        className="font-medium text-[#227DE8] underline-offset-2 hover:underline"
                      >
                        Limpiar filtros
                      </Link>
                    </>
                  ) : showUnlinkedEmpty ? (
                    "Tu cuenta no está vinculada a un cliente en el sistema."
                  ) : (
                    <>
                      Aún no hay facturas.{" "}
                      {isStaff ? (
                        <Link
                          href="/dashboard/facturas/new"
                          className="font-medium text-[#227DE8] underline-offset-2 hover:underline"
                        >
                          Registrar la primera
                        </Link>
                      ) : null}
                    </>
                  )}
                </td>
              </tr>
            ) : (
              rowGroups.flatMap(({ monthKey, items }) => [
                <tr
                  key={`month-${monthKey}`}
                  className="border-b border-slate-200 bg-slate-50/90"
                >
                  <td
                    colSpan={colSpan}
                    className="px-4 py-2.5 text-xs font-semibold tracking-wide text-slate-600"
                  >
                    {formatFacturaMonthHeading(monthKey)}
                  </td>
                </tr>,
                ...items.map((f) => (
                  <tr
                    key={f.id}
                    className="border-b border-slate-100 transition-colors duration-200 last:border-0 hover:bg-slate-50/60"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {f.numero_factura}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {f.fecha
                        ? new Date(f.fecha + "T12:00:00").toLocaleDateString(
                            "es-MX",
                            {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            },
                          )
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {clientNames[f.cliente_id] ?? "—"}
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
                          <span>
                            {new Date(
                              f.complemento_fecha_pago.slice(0, 10) + "T12:00:00",
                            ).toLocaleDateString("es-MX", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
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
                        <FacturaArchivoLink href={f.archivo_url} />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {f.created_at
                        ? new Date(f.created_at).toLocaleDateString("es-MX", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : "—"}
                    </td>
                    {isStaff ? (
                      <td className="px-3 py-2.5 sm:px-4 sm:py-3">
                        <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingFacturaId(f.id)}
                            aria-label="Editar"
                            className="inline-flex size-8 items-center justify-center rounded-md border border-[#227DE8]/30 text-[#227DE8] transition-colors duration-200 hover:bg-[#227DE8]/5 sm:size-auto sm:border-0 sm:bg-transparent sm:font-medium sm:underline-offset-2 sm:hover:underline"
                          >
                            <Pencil className="size-3.5 sm:hidden" aria-hidden />
                            <span className="hidden sm:inline">Editar</span>
                          </button>
                          <DeleteFacturaForm facturaId={f.id} compact />
                        </div>
                      </td>
                    ) : null}
                  </tr>
                )),
              ])
            )}
          </tbody>
        </table>
      </div>
      {isStaff ? (
        <EditFacturaModal
          facturaId={editingFacturaId}
          comprobanteUrl={
            rows.find((row) => row.id === editingFacturaId)
              ?.complemento_archivo_url ?? null
          }
          onClose={() => setEditingFacturaId(null)}
        />
      ) : null}
    </div>
  );
}
