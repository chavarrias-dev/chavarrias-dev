import Link from "next/link";
import { MxDateInput } from "@/components/forms/mx-date-input";
import {
  PedimentosListTable,
  type PedimentosListRow,
} from "@/components/pedimentos/pedimentos-list-table";
import { fetchPedimentoArchivosMap } from "@/lib/pedimento-files";
import { formatPedimentoNumber } from "@/lib/pedimento-number";
import { getUserRole } from "@/lib/supabase/profile-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  DASHBOARD_PAGE_MAIN_CLASS,
  DASHBOARD_PAGE_TITLE_CLASS,
} from "@/lib/dashboard-layout";
import { normalizeFormDateToIso } from "@/lib/mx-date";

type ClientOption = {
  id: string;
  full_name: string;
};

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 shadow-none outline-none transition-all duration-200 placeholder:text-slate-400 focus:border-[#227DE8] focus:ring-2 focus:ring-[#227DE8]/20";

type PageProps = {
  searchParams: Promise<{
    numero?: string;
    cliente_id?: string;
    fecha_desde?: string;
    fecha_hasta?: string;
  }>;
};

export default async function PedimentosListPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const numeroFilter = sp.numero?.trim() ?? "";
  const clienteFilter = sp.cliente_id?.trim() ?? "";
  const fechaDesde = normalizeFormDateToIso(sp.fecha_desde) ?? "";
  const fechaHasta = normalizeFormDateToIso(sp.fecha_hasta) ?? "";

  const hasFilters = Boolean(
    numeroFilter || clienteFilter || fechaDesde || fechaHasta,
  );

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const role = user ? await getUserRole(supabase, user.id) : null;
  const isStaff = role === "admin" || role === "empleado";

  let clienteIdForCliente: string | null = null;
  if (!isStaff && user?.email) {
    const { data: match } = await supabase
      .from("clients")
      .select("id")
      .eq("email", user.email.trim())
      .maybeSingle();
    clienteIdForCliente = (match as { id: string } | null)?.id ?? null;
  }

  const clienteFilterScoped = isStaff
    ? clienteFilter
    : clienteIdForCliente;

  let query = supabase
    .from("pedimentos")
    .select(
      "id, numero_pedimento, fecha, fecha_cierre, aduana, cliente_id, archivo_url, notas, created_at",
    );

  if (numeroFilter) {
    const compact = numeroFilter.replace(/\s+/g, "");
    const pattern = /^\d{14,16}$/.test(compact)
      ? formatPedimentoNumber(compact)
      : numeroFilter;
    query = query.ilike("numero_pedimento", `%${pattern}%`);
  }
  if (clienteFilterScoped) {
    query = query.eq("cliente_id", clienteFilterScoped);
  }
  if (fechaDesde) {
    query = query.gte("fecha", fechaDesde);
  }
  if (fechaHasta) {
    query = query.lte("fecha", fechaHasta);
  }

  let pedimentos: PedimentosListRow[] | null = null;
  let error: { message: string } | null = null;

  if (!isStaff && !clienteIdForCliente) {
    pedimentos = [];
  } else {
    const result = await query
      .order("fecha", { ascending: false })
      .order("numero_pedimento", { ascending: false });
    pedimentos = result.data as PedimentosListRow[] | null;
    error = result.error;
  }

  const { data: clientRows } = await supabase
    .from("clients")
    .select("id, full_name")
    .order("full_name", { ascending: true });

  let clientsList = (clientRows ?? []) as ClientOption[];
  if (!isStaff && clienteIdForCliente) {
    clientsList = clientsList.filter((c) => c.id === clienteIdForCliente);
  }

  const clientNames = Object.fromEntries(
    clientsList.map((c) => [c.id, c.full_name]),
  );

  const baseRows = (pedimentos ?? []) as PedimentosListRow[];
  const archivosPorPedimento = await fetchPedimentoArchivosMap(
    supabase,
    baseRows.map((row) => row.id),
  );
  const rows = baseRows.map((row) => ({
    ...row,
    archivos: archivosPorPedimento[row.id] ?? [],
  }));

  return (
    <main className={DASHBOARD_PAGE_MAIN_CLASS}>
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className={DASHBOARD_PAGE_TITLE_CLASS}>Pedimentos</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Listado de pedimentos registrados.
          </p>
        </div>
        {isStaff ? (
          <Link
            href="/dashboard/pedimentos/new"
            className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#227DE8] px-4 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#1a6ed4] hover:shadow sm:w-auto"
          >
            Nuevo pedimento
          </Link>
        ) : null}
      </div>

      <section className="mb-6 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="mb-4 text-sm font-medium text-slate-700">Filtros</h2>
        <form method="GET" action="/dashboard/pedimentos" className="space-y-4">
          <div
            className={`grid grid-cols-1 gap-4 ${isStaff ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3"}`}
          >
            <div>
              <label
                htmlFor="numero"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                Número de pedimento
              </label>
              <input
                id="numero"
                name="numero"
                type="text"
                defaultValue={numeroFilter}
                placeholder="Buscar…"
                className={fieldClass}
              />
            </div>
            <div className={!isStaff ? "hidden" : undefined}>
              <label
                htmlFor="cliente_id"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                Cliente
              </label>
              <select
                id="cliente_id"
                name="cliente_id"
                defaultValue={clienteFilter}
                className={fieldClass}
              >
                <option value="">Todos los clientes</option>
                {clientsList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="fecha_desde"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                Fecha desde
              </label>
              <MxDateInput
                id="fecha_desde"
                name="fecha_desde"
                defaultValue={fechaDesde}
                className={fieldClass}
                showHint={false}
              />
            </div>
            <div>
              <label
                htmlFor="fecha_hasta"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                Fecha hasta
              </label>
              <MxDateInput
                id="fecha_hasta"
                name="fecha_hasta"
                defaultValue={fechaHasta}
                className={fieldClass}
                showHint={false}
              />
            </div>
          </div>
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#227DE8] px-5 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#1a6ed4] hover:shadow"
            >
              Buscar
            </button>
            <Link
              href="/dashboard/pedimentos"
              className="inline-flex h-10 items-center justify-center text-center text-sm font-medium text-[#227DE8] underline-offset-2 transition-all duration-200 hover:underline sm:justify-end"
            >
              Limpiar
            </Link>
          </div>
        </form>
      </section>

      {error ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          No se pudo cargar la lista: {error.message}
        </p>
      ) : null}

      <PedimentosListTable
        rows={rows}
        clientNames={clientNames}
        isStaff={isStaff}
        hasFilters={hasFilters}
        showUnlinkedEmpty={!isStaff && !clienteIdForCliente}
      />
    </main>
  );
}
