"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownAZ, ArrowUpAZ } from "lucide-react";
import { DeleteClientForm } from "@/components/clients/delete-client-form";
import { DASHBOARD_TABLE_SCROLL_CLASS } from "@/lib/dashboard-layout";

export type ClientsListRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  company_name: string | null;
  tipo_razon_social: string | null;
  puesto: string | null;
  rfc: string | null;
  created_at: string | null;
};

type SortOrder = "desc" | "asc";

const SORT_STORAGE_KEY = "clients-list-sort-order";

type ClientsListTableProps = {
  rows: ClientsListRow[];
  isStaff: boolean;
  isAdmin: boolean;
};

function stopRowNavigate(event: MouseEvent | KeyboardEvent) {
  event.stopPropagation();
}

function compareClients(
  a: ClientsListRow,
  b: ClientsListRow,
  order: SortOrder,
): number {
  const dateA = a.created_at ? Date.parse(a.created_at) : 0;
  const dateB = b.created_at ? Date.parse(b.created_at) : 0;
  if (dateA !== dateB) {
    return order === "desc" ? dateB - dateA : dateA - dateB;
  }
  const nameCmp = a.full_name.localeCompare(b.full_name, "es", {
    sensitivity: "base",
  });
  return order === "desc" ? -nameCmp : nameCmp;
}

export function ClientsListTable({
  rows,
  isStaff,
  isAdmin,
}: ClientsListTableProps) {
  const router = useRouter();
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

  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => compareClients(a, b, sortOrder)),
    [rows, sortOrder],
  );
  const isNewestFirst = sortOrder === "desc";

  function goToProfile(clientId: string) {
    router.push(`/dashboard/clients/${clientId}`);
  }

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
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80">
              <th className="px-4 py-3 font-medium text-slate-700">Nombre</th>
              <th className="px-4 py-3 font-medium text-slate-700">Correo</th>
              <th className="px-4 py-3 font-medium text-slate-700">Teléfono</th>
              <th className="px-4 py-3 font-medium text-slate-700">Empresa</th>
              <th className="px-4 py-3 font-medium text-slate-700">RFC</th>
              <th className="px-4 py-3 font-medium text-slate-700">Alta</th>
              {isStaff ? (
                <th className="px-4 py-3 font-medium text-slate-700">
                  Acciones
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {sortedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={isStaff ? 7 : 6}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  Aún no hay clientes.{" "}
                  {isAdmin ? (
                    <Link
                      href="/dashboard/users/new"
                      className="font-medium text-[#227DE8] underline-offset-2 hover:underline"
                    >
                      Crear usuario cliente
                    </Link>
                  ) : (
                    "Contacta a un administrador para registrar clientes."
                  )}
                </td>
              </tr>
            ) : (
              sortedRows.map((c) => (
                <tr
                  key={c.id}
                  role="link"
                  tabIndex={0}
                  onClick={() => goToProfile(c.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      goToProfile(c.id);
                    }
                  }}
                  className="cursor-pointer border-b border-slate-100 transition-colors duration-200 last:border-0 hover:bg-slate-50/60"
                  aria-label={`Ver perfil de ${c.full_name}`}
                >
                  <td className="px-4 py-3 font-medium text-[#227DE8]">
                    {c.full_name}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{c.email}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {c.phone ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{c.company_name ?? "—"}</div>
                    {c.tipo_razon_social || c.puesto ? (
                      <div className="mt-0.5 text-xs text-slate-500">
                        {[c.tipo_razon_social, c.puesto]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {c.rfc ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {c.created_at
                      ? new Date(c.created_at).toLocaleDateString("es-MX", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "—"}
                  </td>
                  {isStaff ? (
                    <td
                      className="px-4 py-3"
                      onClick={stopRowNavigate}
                      onKeyDown={stopRowNavigate}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/dashboard/clients/${c.id}`}
                          className="font-medium text-[#227DE8] underline-offset-2 transition-colors duration-200 hover:underline"
                        >
                          Ver perfil
                        </Link>
                        <Link
                          href={`/dashboard/clients/${c.id}/edit`}
                          className="font-medium text-[#227DE8] underline-offset-2 transition-colors duration-200 hover:underline"
                        >
                          Editar
                        </Link>
                        <DeleteClientForm clientId={c.id} />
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
  );
}
