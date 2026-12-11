import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CRM_DOCUMENTS_BUCKET,
  storageObjectPathFromPublicUrl,
} from "@/lib/supabase-storage";

export type ComplementoPagoFactura = {
  id: string;
  numeroFactura: string;
  fecha: string;
  monto: string;
  clienteId: string;
};

export type ComplementoPagoRecord = {
  id: string;
  clienteId: string;
  fechaPago: string;
  archivoUrl: string | null;
  facturas: ComplementoPagoFactura[];
};

export type ComplementoEnFactura = {
  fechaPago: string;
  archivoUrl: string | null;
};

type ComplementoRow = {
  id: string;
  cliente_id: string;
  fecha_pago: string;
  archivo_url: string | null;
};

type LinkRow = {
  complemento_id: string;
  factura_id: string;
};

type FacturaRow = {
  id: string;
  numero_factura: string;
  fecha: string;
  monto: string;
  cliente_id: string;
};

export function mapComplementoFactura(row: FacturaRow): ComplementoPagoFactura {
  return {
    id: row.id,
    numeroFactura: row.numero_factura,
    fecha: row.fecha,
    monto: row.monto,
    clienteId: row.cliente_id,
  };
}

function sortFacturas(facturas: ComplementoPagoFactura[]): ComplementoPagoFactura[] {
  return [...facturas].sort((a, b) => {
    const fechaCmp = b.fecha.localeCompare(a.fecha);
    if (fechaCmp !== 0) return fechaCmp;
    return a.numeroFactura.localeCompare(b.numeroFactura, "es", {
      numeric: true,
    });
  });
}

export async function fetchComplementosPago(
  supabase: SupabaseClient,
  clienteId?: string | null,
): Promise<{ records: ComplementoPagoRecord[]; error: string | null }> {
  let query = supabase
    .from("complementos_pago")
    .select("id, cliente_id, fecha_pago, archivo_url")
    .order("fecha_pago", { ascending: false })
    .order("created_at", { ascending: false });

  if (clienteId) {
    query = query.eq("cliente_id", clienteId);
  }

  const { data, error } = await query;
  if (error) return { records: [], error: error.message };

  const complementos = (data ?? []) as ComplementoRow[];
  if (complementos.length === 0) return { records: [], error: null };

  const { data: links, error: linkError } = await supabase
    .from("complemento_pago_facturas")
    .select("complemento_id, factura_id")
    .in(
      "complemento_id",
      complementos.map((row) => row.id),
    );

  if (linkError) return { records: [], error: linkError.message };

  const linkRows = (links ?? []) as LinkRow[];
  const facturaIds = [...new Set(linkRows.map((link) => link.factura_id))];
  const facturaById = new Map<string, ComplementoPagoFactura>();

  if (facturaIds.length > 0) {
    const { data: facturas, error: facturaError } = await supabase
      .from("facturas")
      .select("id, numero_factura, fecha, monto, cliente_id")
      .in("id", facturaIds);

    if (facturaError) return { records: [], error: facturaError.message };

    for (const row of (facturas ?? []) as FacturaRow[]) {
      facturaById.set(row.id, mapComplementoFactura(row));
    }
  }

  const facturasByComplemento = new Map<string, ComplementoPagoFactura[]>();
  for (const link of linkRows) {
    const factura = facturaById.get(link.factura_id);
    if (!factura) continue;
    const list = facturasByComplemento.get(link.complemento_id) ?? [];
    list.push(factura);
    facturasByComplemento.set(link.complemento_id, list);
  }

  return {
    error: null,
    records: complementos.map((row) => ({
      id: row.id,
      clienteId: row.cliente_id,
      fechaPago: row.fecha_pago,
      archivoUrl: row.archivo_url,
      facturas: sortFacturas(facturasByComplemento.get(row.id) ?? []),
    })),
  };
}

export function complementoPorFactura(
  records: ComplementoPagoRecord[],
): Record<string, ComplementoEnFactura> {
  const map: Record<string, ComplementoEnFactura> = {};
  for (const record of records) {
    for (const factura of record.facturas) {
      map[factura.id] = {
        fechaPago: record.fechaPago,
        archivoUrl: record.archivoUrl,
      };
    }
  }
  return map;
}

/** Borra complementos del cliente que ya no tienen facturas. */
export async function removeEmptyComplementosPago(
  supabase: SupabaseClient,
  clienteId: string,
): Promise<void> {
  const { data: rows, error } = await supabase
    .from("complementos_pago")
    .select("id, archivo_url")
    .eq("cliente_id", clienteId);

  if (error || !rows?.length) return;

  const listed = rows as { id: string; archivo_url: string | null }[];
  const ids = listed.map((row) => row.id);
  const { data: links, error: linkError } = await supabase
    .from("complemento_pago_facturas")
    .select("complemento_id")
    .in("complemento_id", ids);

  if (linkError) return;

  const used = new Set(
    ((links ?? []) as { complemento_id: string }[]).map(
      (link) => link.complemento_id,
    ),
  );
  const emptyRows = listed.filter((row) => !used.has(row.id));
  if (emptyRows.length === 0) return;

  const paths = emptyRows
    .map((row) =>
      row.archivo_url ? storageObjectPathFromPublicUrl(row.archivo_url) : null,
    )
    .filter(
      (path): path is string =>
        Boolean(path?.startsWith("comprobantes-pago/")),
    );
  if (paths.length > 0) {
    await supabase.storage.from(CRM_DOCUMENTS_BUCKET).remove(paths);
  }

  await supabase
    .from("complementos_pago")
    .delete()
    .in(
      "id",
      emptyRows.map((row) => row.id),
    );
}
