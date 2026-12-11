import Link from "next/link";
import { MxDateInput } from "@/components/forms/mx-date-input";
import { FacturasClientEstadoDeCuentaLink } from "@/components/facturas/facturas-client-estado-de-cuenta-link";
import { AgregarComprobantePagoButton } from "@/components/facturas/agregar-comprobante-pago-button";
import { ComplementosPagoSection } from "@/components/facturas/complementos-pago-section";
import { FacturasListTable } from "@/components/facturas/facturas-list-table";
import { fetchClientByIdWithSpreadsheetFallback } from "@/lib/client-google-spreadsheet-db";
import {
  complementoPorFactura,
  fetchComplementosPago,
  mapComplementoFactura,
} from "@/lib/complemento-pago";
import { normalizeFormDateToIso } from "@/lib/mx-date";
import { getUserRole } from "@/lib/supabase/profile-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  DASHBOARD_PAGE_MAIN_CLASS,
  DASHBOARD_PAGE_TITLE_CLASS,
} from "@/lib/dashboard-layout";

type FacturaRow = {
  id: string;
  numero_factura: string;
  fecha: string;
  monto: string;
  cliente_id: string;
  estado_pago: string | null;
  complemento_fecha_pago?: string | null;
  complemento_archivo_url?: string | null;
  archivo_url: string | null;
  notas: string | null;
  correos_adicionales: string | null;
  created_at: string | null;
};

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
    ok?: string;
    aviso?: string;
  }>;
};

export default async function FacturasListPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const numeroFilter = sp.numero?.trim() ?? "";
  const clienteFilter = sp.cliente_id?.trim() ?? "";
  const fechaDesde = normalizeFormDateToIso(sp.fecha_desde) ?? "";
  const fechaHasta = normalizeFormDateToIso(sp.fecha_hasta) ?? "";
  const savedNotice = sp.ok?.trim() ?? "";
  const emailNotice = sp.aviso?.trim() ?? "";

  const hasFilters = Boolean(
    numeroFilter || clienteFilter || fechaDesde || fechaHasta,
  );

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const role = user ? await getUserRole(supabase, user.id) : null;
  const isStaff = role === "admin" || role === "empleado";
  const isAdmin = role === "admin";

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
    .from("facturas")
    .select(
      "id, numero_factura, fecha, monto, cliente_id, estado_pago, archivo_url, notas, correos_adicionales, created_at",
    );

  if (numeroFilter) {
    query = query.ilike("numero_factura", `%${numeroFilter}%`);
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

  let facturas: FacturaRow[] | null = null;
  let error: { message: string } | null = null;

  if (!isStaff && !clienteIdForCliente) {
    facturas = [];
  } else {
    const result = await query
      .order("fecha", { ascending: false })
      .order("numero_factura", { ascending: false });
    facturas = result.data as FacturaRow[] | null;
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

  let estadoDeCuentaClient: {
    id: string;
    fullName: string;
    spreadsheetUrl: string | null;
  } | null = null;

  if (clienteFilterScoped) {
    const { data: clientDetail } =
      await fetchClientByIdWithSpreadsheetFallback<{
        id: string;
        full_name: string;
      }>(
        supabase,
        clienteFilterScoped,
        "id, full_name, google_spreadsheet_url",
        "id, full_name",
      );
    if (
      clientDetail &&
      (isStaff || clientDetail.id === clienteIdForCliente)
    ) {
      estadoDeCuentaClient = {
        id: clientDetail.id,
        fullName: clientDetail.full_name,
        spreadsheetUrl: clientDetail.google_spreadsheet_url,
      };
    }
  }

  const canSeeComplementos = isStaff || Boolean(clienteIdForCliente);
  const complementoScope = isStaff ? clienteFilter || null : clienteIdForCliente;
  const complementoResult = canSeeComplementos
    ? await fetchComplementosPago(supabase, complementoScope)
    : { records: [], error: null };

  const needsAssignableFacturas = Boolean(
    numeroFilter || fechaDesde || fechaHasta,
  );
  let assignableSource = (facturas ?? []) as FacturaRow[];
  if (needsAssignableFacturas && canSeeComplementos) {
    let assignableQuery = supabase
      .from("facturas")
      .select("id, numero_factura, fecha, monto, cliente_id");
    if (complementoScope) {
      assignableQuery = assignableQuery.eq("cliente_id", complementoScope);
    }
    const assignableResult = await assignableQuery;
    if (!assignableResult.error && assignableResult.data) {
      assignableSource = assignableResult.data as FacturaRow[];
    }
  }

  const porFactura = complementoPorFactura(complementoResult.records);
  const rows = ((facturas ?? []) as FacturaRow[]).map((row) => ({
    ...row,
    complemento_fecha_pago: porFactura[row.id]?.fechaPago ?? null,
    complemento_archivo_url: porFactura[row.id]?.archivoUrl ?? null,
  }));
  const assignableFacturas = assignableSource.map((row) =>
    mapComplementoFactura(row),
  );

  return (
    <main className={DASHBOARD_PAGE_MAIN_CLASS}>
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className={DASHBOARD_PAGE_TITLE_CLASS}>Facturas</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Listado de facturas registradas.
          </p>
        </div>
        {isStaff ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <AgregarComprobantePagoButton
              assignableFacturas={assignableFacturas}
              clients={clientsList.map((client) => ({
                id: client.id,
                fullName: client.full_name,
              }))}
              records={complementoResult.records}
              initialClienteId={clienteFilter}
            />
            <Link
              href="/dashboard/facturas/new"
              className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#227DE8] px-4 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#1a6ed4] hover:shadow sm:w-auto"
            >
              Nueva factura
            </Link>
          </div>
        ) : null}
      </div>

      {savedNotice ? (
        <p className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {savedNotice}
        </p>
      ) : null}
      {emailNotice ? (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          {emailNotice}
        </p>
      ) : null}

      <section className="mb-6 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
        <form
          method="get"
          className="flex flex-col gap-4 font-poppins"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="numero"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Número
              </label>
              <input
                id="numero"
                name="numero"
                type="text"
                defaultValue={numeroFilter}
                className={fieldClass}
                placeholder="Buscar número"
              />
            </div>
            {isStaff ? (
              <div>
                <label
                  htmlFor="cliente_id"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Cliente
                </label>
                <select
                  id="cliente_id"
                  name="cliente_id"
                  defaultValue={clienteFilter}
                  className={fieldClass}
                >
                  <option value="">Todos</option>
                  {clientsList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <label
                htmlFor="fecha_desde"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Desde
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
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Hasta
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
          <div className="flex flex-col gap-4 border-t border-slate-100 pt-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="submit"
                className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#227DE8] px-5 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#1a6ed4] hover:shadow sm:w-auto"
              >
                Buscar
              </button>
              <Link
                href="/dashboard/facturas"
                className="inline-flex h-10 items-center justify-center text-center text-sm font-medium text-[#227DE8] underline-offset-2 transition-all duration-200 hover:underline"
              >
                Limpiar
              </Link>
            </div>
            {isStaff || clienteIdForCliente ? (
              <FacturasClientEstadoDeCuentaLink
                clientId={estadoDeCuentaClient?.id ?? clienteFilterScoped ?? null}
                clientName={estadoDeCuentaClient?.fullName ?? null}
                spreadsheetUrl={estadoDeCuentaClient?.spreadsheetUrl ?? null}
                isStaff={isStaff}
              />
            ) : null}
          </div>
        </form>
      </section>

      {error ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          No se pudo cargar la lista: {error.message}
        </p>
      ) : null}

      {canSeeComplementos ? (
        <ComplementosPagoSection
          records={complementoResult.records}
          assignableFacturas={assignableFacturas}
          clients={clientsList.map((client) => ({
            id: client.id,
            fullName: client.full_name,
          }))}
          clientNames={clientNames}
          isStaff={isStaff}
          initialClienteId={clienteFilter}
          loadError={complementoResult.error}
        />
      ) : null}

      <FacturasListTable
        rows={rows}
        clientNames={clientNames}
        isStaff={isStaff}
        isAdmin={isAdmin}
        hasFilters={hasFilters}
        showUnlinkedEmpty={!isStaff && !clienteIdForCliente}
      />
    </main>
  );
}
