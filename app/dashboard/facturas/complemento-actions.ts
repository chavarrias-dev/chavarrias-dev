"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logActivity } from "@/lib/activity-log";
import { removeEmptyComplementosPago } from "@/lib/complemento-pago";
import {
  COMPROBANTE_PAGO_MAX_FACTURAS,
  isComprobanteArchivoUrl,
} from "@/lib/comprobante-pago-file";
import { normalizeFormDateToIso } from "@/lib/mx-date";
import { getUserRole } from "@/lib/supabase/profile-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  CRM_DOCUMENTS_BUCKET,
  storageObjectPathFromPublicUrl,
} from "@/lib/supabase-storage";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ComplementoPagoActionResult =
  | { ok: true }
  | { ok: false; error: string };

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

async function requireStaff() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false as const, error: "No autenticado" };
  }

  const role = await getUserRole(supabase, user.id);
  if (role !== "admin" && role !== "empleado") {
    return {
      ok: false as const,
      error: "Solo el personal puede registrar comprobantes de pago",
    };
  }

  return { ok: true as const, supabase, user };
}

function revalidateComplementoPaths(clienteId: string) {
  revalidatePath("/dashboard/facturas");
  revalidatePath(`/dashboard/clients/${clienteId}`);
}

async function removeStoredComprobante(
  supabase: SupabaseClient,
  url: string | null | undefined,
) {
  if (!url) return;
  const path = storageObjectPathFromPublicUrl(url);
  if (!path?.startsWith("comprobantes-pago/")) return;
  await supabase.storage.from(CRM_DOCUMENTS_BUCKET).remove([path]);
}

export async function saveComplementoPago(input: {
  complementoId: string;
  clienteId: string;
  fechaPago: string;
  facturaIds: string[];
  archivoUrl: string;
}): Promise<ComplementoPagoActionResult> {
  const auth = await requireStaff();
  if (!auth.ok) return auth;

  const clienteId = input.clienteId?.trim() ?? "";
  if (!isUuid(clienteId)) {
    return { ok: false, error: "Elige el cliente del comprobante" };
  }

  const fechaPago = normalizeFormDateToIso(input.fechaPago);
  if (!fechaPago) {
    return { ok: false, error: "Indica la fecha de pago" };
  }

  const facturaIds = [
    ...new Set(
      (input.facturaIds ?? [])
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => isUuid(id)),
    ),
  ];
  if (facturaIds.length === 0) {
    return { ok: false, error: "Elige al menos una factura" };
  }
  if (facturaIds.length > COMPROBANTE_PAGO_MAX_FACTURAS) {
    return {
      ok: false,
      error: `Un comprobante cubre como máximo ${COMPROBANTE_PAGO_MAX_FACTURAS} facturas`,
    };
  }

  const complementoId = input.complementoId?.trim() ?? "";
  if (!isUuid(complementoId)) {
    return { ok: false, error: "Comprobante inválido" };
  }

  const archivoUrl = input.archivoUrl?.trim() ?? "";
  if (!isComprobanteArchivoUrl(archivoUrl, complementoId)) {
    return { ok: false, error: "Sube el comprobante en foto o PDF" };
  }

  const { supabase, user } = auth;

  const { data: facturaRows, error: facturaError } = await supabase
    .from("facturas")
    .select("id, numero_factura, cliente_id")
    .in("id", facturaIds);

  if (facturaError) return { ok: false, error: facturaError.message };

  const facturas = (facturaRows ?? []) as {
    id: string;
    numero_factura: string;
    cliente_id: string;
  }[];
  if (facturas.length !== facturaIds.length) {
    return { ok: false, error: "Alguna factura ya no existe" };
  }
  if (facturas.some((factura) => factura.cliente_id !== clienteId)) {
    return {
      ok: false,
      error: "Todas las facturas deben ser del mismo cliente",
    };
  }

  const { data: existing, error: existingError } = await supabase
    .from("complementos_pago")
    .select("id, cliente_id, archivo_url")
    .eq("id", complementoId)
    .maybeSingle();

  if (existingError) return { ok: false, error: existingError.message };

  const current = existing as {
    id: string;
    cliente_id: string;
    archivo_url: string | null;
  } | null;

  if (current && current.cliente_id !== clienteId) {
    return {
      ok: false,
      error: "No se puede cambiar el cliente del comprobante",
    };
  }

  if (current) {
    const { error: updateError } = await supabase
      .from("complementos_pago")
      .update({ fecha_pago: fechaPago, archivo_url: archivoUrl })
      .eq("id", complementoId);

    if (updateError) return { ok: false, error: updateError.message };
  } else {
    const { error: insertError } = await supabase
      .from("complementos_pago")
      .insert({
        id: complementoId,
        cliente_id: clienteId,
        fecha_pago: fechaPago,
        archivo_url: archivoUrl,
      });

    if (insertError) {
      return { ok: false, error: insertError.message };
    }
  }

  const savedId = complementoId;

  const { error: linkError } = await supabase
    .from("complemento_pago_facturas")
    .upsert(
      facturaIds.map((facturaId) => ({
        complemento_id: savedId,
        factura_id: facturaId,
      })),
      { onConflict: "factura_id" },
    );

  if (linkError) return { ok: false, error: linkError.message };

  const { error: trimError } = await supabase
    .from("complemento_pago_facturas")
    .delete()
    .eq("complemento_id", savedId)
    .not("factura_id", "in", `(${facturaIds.join(",")})`);

  if (trimError) return { ok: false, error: trimError.message };

  if (current?.archivo_url && current.archivo_url !== archivoUrl) {
    await removeStoredComprobante(supabase, current.archivo_url);
  }

  await removeEmptyComplementosPago(supabase, clienteId);

  const numeros = facturas
    .map((factura) => factura.numero_factura.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true }))
    .join(", ");

  await logActivity(supabase, {
    userId: user.id,
    userEmail: user.email ?? "",
    action: current
      ? "actualizó comprobante de pago"
      : "registró comprobante de pago",
    entityType: "complemento_pago",
    entityId: savedId,
    entityName: `${fechaPago} · ${numeros || savedId}`,
  });

  revalidateComplementoPaths(clienteId);
  return { ok: true };
}

export async function deleteComplementoPago(
  complementoId: string,
): Promise<ComplementoPagoActionResult> {
  const auth = await requireStaff();
  if (!auth.ok) return auth;

  const id = complementoId?.trim() ?? "";
  if (!isUuid(id)) return { ok: false, error: "Comprobante inválido" };

  const { supabase, user } = auth;
  const { data: existing, error: existingError } = await supabase
    .from("complementos_pago")
    .select("id, cliente_id, fecha_pago, archivo_url")
    .eq("id", id)
    .maybeSingle();

  if (existingError) return { ok: false, error: existingError.message };
  if (!existing) return { ok: false, error: "Comprobante no encontrado" };

  const row = existing as {
    id: string;
    cliente_id: string;
    fecha_pago: string;
    archivo_url: string | null;
  };

  const { error: deleteError } = await supabase
    .from("complementos_pago")
    .delete()
    .eq("id", id);

  if (deleteError) return { ok: false, error: deleteError.message };

  await removeStoredComprobante(supabase, row.archivo_url);

  await logActivity(supabase, {
    userId: user.id,
    userEmail: user.email ?? "",
    action: "eliminó comprobante de pago",
    entityType: "complemento_pago",
    entityId: id,
    entityName: row.fecha_pago,
  });

  revalidateComplementoPaths(row.cliente_id);
  return { ok: true };
}
