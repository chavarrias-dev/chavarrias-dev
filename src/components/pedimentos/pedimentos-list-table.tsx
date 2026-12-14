"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownAZ, ArrowUpAZ } from "lucide-react";
import { PedimentoArchivoLinks } from "@/components/pedimentos/pedimento-archivo-links";
import type { PedimentoArchivoItem } from "@/lib/pedimento-files";
import { DeletePedimentoForm } from "@/components/pedimentos/delete-pedimento-form";
import { DASHBOARD_TABLE_SCROLL_CLASS } from "@/lib/dashboard-layout";
import { formatPedimentoNumber } from "@/lib/pedimento-number";

export type PedimentosListRow = {
  id: string;
  numero_pedimento: string;
  fecha: string;
  fecha_cierre: string | null;
  aduana: string;
  cliente_id: string | null;
  archivo_url: string | null;
  archivos?: PedimentoArchivoItem[];
  notas: string | null;
  created_at: string | null;
};

type SortOrder = "desc" | "asc";

const SORT_STORAGE_KEY = "pedimentos-list-sort-order";

type PedimentosListTableProps = {
  rows: PedimentosListRow[];
  clientNames: Record<string, string>;
  isStaff: boolean;
  hasFilters: boolean;
  showUnlinkedEmpty?: boolean;
};

function pedimentoMonthKey(fecha: string | null | undefined): string {
  if (!fecha) return "sin-fecha";
  const d = fecha.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(0, 7) : "sin-fecha";
}

function formatPedimentoMonthHeading(monthKey: string): string {
  if (monthKey === "sin-fecha") return "Sin fecha de apertura";
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return monthKey;
  const label = new Date(year, month - 1, 1).toLocaleDateString("es-MX", {
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function comparePedimentos(
  a: PedimentosListRow,
  b: PedimentosListRow,
  order: SortOrder,
): number {
  const fechaA = a.fecha?.slice(0, 10) ?? "";
  const fechaB = b.fecha?.slice(0, 10) ?? "";
  const fechaCmp = fechaA.localeCompare(fechaB);
  if (fechaCmp !== 0) {
    return order === "desc" ? -fechaCmp : fechaCmp;
  }
  const numCmp = a.numero_pedimento.localeCompare(b.numero_pedimento, "es", {
    numeric: true,
  });
  return order === "desc" ? -numCmp : numCmp;
}

function groupPedimentosByAperturaMonth(
  rows: PedimentosListRow[],
  order: SortOrder,
): { monthKey: string; items: PedimentosListRow[] }[] {
  const sorted = [...rows].sort((a, b) => comparePedimentos(a, b, order));
  const map = new Map<string, PedimentosListRow[]>();
  for (const row of sorted) {
    const key = pedimentoMonthKey(row.fecha);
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

export function PedimentosListTable({
  rows,
  clientNames,
  isStaff,
  hasFilters,
  showUnlinkedEmpty = false,
}: PedimentosListTableProps) {
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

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
    () => groupPedimentosByAperturaMonth(rows, sortOrder),
    [rows, sortOrder],
  );
  const colSpan = isStaff ? 8 : 7;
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
        <table className="w-full min-w-[1040px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80">
              <th className="px-4 py-3 font-medium text-slate-700">Número</th>
              <th className="px-4 py-3 font-medium text-slate-700">Apertura</th>
              <th className="px-4 py-3 font-medium text-slate-700">Cierre</th>
              <th className="px-4 py-3 font-medium text-slate-700">Aduana</th>
              <th className="px-4 py-3 font-medium text-slate-700">Cliente</th>
              <th className="px-4 py-3 font-medium text-slate-700">Archivos</th>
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
                        href="/dashboard/pedimentos"
                        className="font-medium text-[#227DE8] underline-offset-2 hover:underline"
                      >
                        Limpiar filtros
                      </Link>
                    </>
                  ) : showUnlinkedEmpty ? (
                    "Tu cuenta no está vinculada a un cliente en el sistema."
                  ) : (
                    <>
                      Aún no hay pedimentos.{" "}
                      {isStaff ? (
                        <Link
                          href="/dashboard/pedimentos/new"
                          className="font-medium text-[#227DE8] underline-offset-2 hover:underline"
                        >
                          Registrar el primero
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
                    {formatPedimentoMonthHeading(monthKey)}
                  </td>
                </tr>,
                ...items.map((p) => (
                  <tr
                    key={p.id}
                    className="border-b border-slate-100 transition-colors duration-200 last:border-0 hover:bg-slate-50/60"
                  >
                    <td className="px-4 py-3 font-medium tracking-wide text-slate-900">
                      {formatPedimentoNumber(p.numero_pedimento)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.fecha
                        ? new Date(p.fecha + "T12:00:00").toLocaleDateString(
                            "es-MX",
                            {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            },
                          )
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.fecha_cierre
                        ? new Date(
                            p.fecha_cierre + "T12:00:00",
                          ).toLocaleDateString("es-MX", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.aduana}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {p.cliente_id
                        ? (clientNames[p.cliente_id] ?? "—")
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <PedimentoArchivoLinks
                        archivos={p.archivos}
                        archivoUrl={p.archivo_url}
                      />
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {p.created_at
                        ? new Date(p.created_at).toLocaleDateString("es-MX", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : "—"}
                    </td>
                    {isStaff ? (
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/dashboard/pedimentos/${p.id}/edit`}
                            className="font-medium text-[#227DE8] underline-offset-2 transition-colors duration-200 hover:underline"
                          >
                            Editar
                          </Link>
                          <DeletePedimentoForm pedimentoId={p.id} />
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
    </div>
  );
}
