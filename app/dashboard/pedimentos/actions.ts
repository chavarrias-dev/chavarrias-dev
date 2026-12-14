"use server";

import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity-log";
import {
  acceptedPedimentoPreuploadedFiles,
  recordPedimentoArchivePath,
  verifyPedimentoPublicArchiveMagic,
} from "@/lib/pedimento-archive";
import {
  applyPedimentoArchivoChanges,
  insertPedimentoArchivos,
  pedimentoStoragePaths,
} from "@/lib/pedimento-files";
import { normalizeFormDateToIso } from "@/lib/mx-date";
import {
  isPedimentoNumberTaken,
  PEDIMENTO_DUPLICATE_ERROR,
} from "@/lib/pedimento-duplicates";
import { parsePedimentoNumber, readPedimentoNumber } from "@/lib/pedimento-number";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CRM_DOCUMENTS_BUCKET } from "@/lib/supabase-storage";

function emptyToNull(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length ? t : null;
}

function readFechaCierre(
  raw: unknown,
  apertura: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (typeof raw !== "string" || !raw.trim()) {
    return { ok: true, value: null };
  }
  const cierre = normalizeFormDateToIso(raw);
  if (!cierre) {
    return { ok: false, error: "Fecha de cierre inválida" };
  }
  if (cierre < apertura) {
    return {
      ok: false,
      error: "La fecha de cierre no puede ser anterior a la de apertura",
    };
  }
  return { ok: true, value: cierre };
}

function readKeptArchivoIds(formData: FormData): string[] {
  return formData
    .getAll("archivo_conservar_id")
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .map((value) => value.trim());
}

export async function savePedimento(formData: FormData) {
  const numero = readPedimentoNumber(formData);
  const fecha = formData.get("fecha");
  const aduana = formData.get("aduana");
  const clienteId = formData.get("cliente_id");

  if (!numero.ok) {
    redirect(
      `/dashboard/pedimentos/new?error=${encodeURIComponent(numero.error)}`,
    );
  }
  const fechaIso = normalizeFormDateToIso(fecha);
  if (!fechaIso) {
    redirect(
      "/dashboard/pedimentos/new?error=Fecha%20de%20apertura%20requerida",
    );
  }
  const fechaCierre = readFechaCierre(formData.get("fecha_cierre"), fechaIso);
  if (!fechaCierre.ok) {
    redirect(
      `/dashboard/pedimentos/new?error=${encodeURIComponent(fechaCierre.error)}`,
    );
  }
  if (typeof aduana !== "string" || !aduana.trim()) {
    redirect("/dashboard/pedimentos/new?error=Aduana%20requerida");
  }
  if (typeof clienteId !== "string" || !clienteId.trim()) {
    redirect("/dashboard/pedimentos/new?error=Cliente%20requerido");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const parts = parsePedimentoNumber(numero.value);
  if (await isPedimentoNumberTaken(supabase, parts)) {
    redirect(
      `/dashboard/pedimentos/new?error=${encodeURIComponent(PEDIMENTO_DUPLICATE_ERROR)}`,
    );
  }

  const uploaded = acceptedPedimentoPreuploadedFiles(
    formData,
    `pedimentos/${user.id}/`,
  );
  if (!uploaded.ok) {
    redirect(
      `/dashboard/pedimentos/new?error=${encodeURIComponent(uploaded.error)}`,
    );
  }
  for (const file of uploaded.files) {
    const remoteMagic = await verifyPedimentoPublicArchiveMagic(file.url);
    if (!remoteMagic.ok) {
      redirect(
        `/dashboard/pedimentos/new?error=${encodeURIComponent(remoteMagic.error)}`,
      );
    }
  }

  const { data: row, error } = await supabase
    .from("pedimentos")
    .insert({
      numero_pedimento: numero.value,
      fecha: fechaIso,
      fecha_cierre: fechaCierre.value,
      aduana: aduana.trim(),
      cliente_id: clienteId.trim(),
      notas: emptyToNull(formData.get("notas")),
      archivo_url: uploaded.files[0]?.url ?? null,
    })
    .select("id")
    .single();

  if (error || !row) {
    redirect(
      `/dashboard/pedimentos/new?error=${encodeURIComponent(error?.message ?? "Error al guardar")}`,
    );
  }

  const insertedFiles = await insertPedimentoArchivos(
    supabase,
    row.id,
    uploaded.files,
  );
  if (!insertedFiles.ok) {
    redirect(
      `/dashboard/pedimentos/${row.id}/edit?error=${encodeURIComponent(insertedFiles.error)}`,
    );
  }

  await logActivity(supabase, {
    userId: user.id,
    userEmail: user.email ?? "",
    action: "creó pedimento",
    entityType: "pedimento",
    entityId: row.id,
    entityName: numero.value,
  });

  redirect("/dashboard/pedimentos");
}

export async function updatePedimento(formData: FormData) {
  const pedimentoId = formData.get("pedimento_id");
  if (typeof pedimentoId !== "string" || !pedimentoId.trim()) {
    redirect("/dashboard/pedimentos?error=Identificador%20invalido");
  }
  const id = pedimentoId.trim();

  const numero = readPedimentoNumber(formData);
  const fecha = formData.get("fecha");
  const aduana = formData.get("aduana");
  const clienteId = formData.get("cliente_id");

  if (!numero.ok) {
    redirect(
      `/dashboard/pedimentos/${id}/edit?error=${encodeURIComponent(numero.error)}`,
    );
  }
  const fechaIso = normalizeFormDateToIso(fecha);
  if (!fechaIso) {
    redirect(
      `/dashboard/pedimentos/${id}/edit?error=${encodeURIComponent("Fecha de apertura requerida")}`,
    );
  }
  const fechaCierre = readFechaCierre(formData.get("fecha_cierre"), fechaIso);
  if (!fechaCierre.ok) {
    redirect(
      `/dashboard/pedimentos/${id}/edit?error=${encodeURIComponent(fechaCierre.error)}`,
    );
  }
  if (typeof aduana !== "string" || !aduana.trim()) {
    redirect(
      `/dashboard/pedimentos/${id}/edit?error=${encodeURIComponent("Aduana requerida")}`,
    );
  }
  if (typeof clienteId !== "string" || !clienteId.trim()) {
    redirect(
      `/dashboard/pedimentos/${id}/edit?error=${encodeURIComponent("Cliente requerido")}`,
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const { data: existing, error: fetchErr } = await supabase
    .from("pedimentos")
    .select("id, archivo_url")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !existing) {
    redirect("/dashboard/pedimentos?error=Pedimento%20no%20encontrado");
  }

  const parts = parsePedimentoNumber(numero.value);
  if (await isPedimentoNumberTaken(supabase, parts, id)) {
    redirect(
      `/dashboard/pedimentos/${id}/edit?error=${encodeURIComponent(PEDIMENTO_DUPLICATE_ERROR)}`,
    );
  }

  const uploaded = acceptedPedimentoPreuploadedFiles(
    formData,
    `pedimentos/${user.id}/`,
  );
  if (!uploaded.ok) {
    redirect(
      `/dashboard/pedimentos/${id}/edit?error=${encodeURIComponent(uploaded.error)}`,
    );
  }

  const legacyUrl =
    (existing as { archivo_url?: string | null }).archivo_url ?? null;
  const managesFiles = formData.get("archivos_pedimento") === "1";
  let archivoUrl = legacyUrl;

  if (managesFiles) {
    const applied = await applyPedimentoArchivoChanges(supabase, id, {
      keepIds: readKeptArchivoIds(formData),
      legacyUrl,
      additions: uploaded.files,
    });
    if (!applied.ok) {
      redirect(
        `/dashboard/pedimentos/${id}/edit?error=${encodeURIComponent(applied.error)}`,
      );
    }
    archivoUrl = applied.archivoUrl;
  }

  const { error: updErr } = await supabase
    .from("pedimentos")
    .update({
      numero_pedimento: numero.value,
      fecha: fechaIso,
      fecha_cierre: fechaCierre.value,
      aduana: aduana.trim(),
      cliente_id: clienteId.trim(),
      notas: emptyToNull(formData.get("notas")),
      archivo_url: archivoUrl,
    })
    .eq("id", id);

  if (updErr) {
    redirect(
      `/dashboard/pedimentos/${id}/edit?error=${encodeURIComponent(updErr.message)}`,
    );
  }

  await logActivity(supabase, {
    userId: user.id,
    userEmail: user.email ?? "",
    action: "editó pedimento",
    entityType: "pedimento",
    entityId: id,
    entityName: numero.value,
  });

  redirect("/dashboard/pedimentos");
}

export async function deletePedimento(formData: FormData) {
  const raw = formData.get("pedimento_id");
  if (typeof raw !== "string" || !raw.trim()) {
    redirect("/dashboard/pedimentos?error=Identificador%20invalido");
  }
  const id = raw.trim();

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const { data: row, error: fetchErr } = await supabase
    .from("pedimentos")
    .select("id, archivo_url, numero_pedimento")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !row) {
    redirect("/dashboard/pedimentos?error=Pedimento%20no%20encontrado");
  }

  const numeroLabel =
    (row as { numero_pedimento?: string }).numero_pedimento?.trim() ?? id;

  const paths = new Set(
    await pedimentoStoragePaths(supabase, id, row.archivo_url ?? null),
  );
  for (const kind of ["pdf", "zip", "rar"] as const) {
    paths.add(recordPedimentoArchivePath(user.id, id, kind));
  }
  if (paths.size > 0) {
    await supabase.storage.from(CRM_DOCUMENTS_BUCKET).remove([...paths]);
  }

  const { error: delErr } = await supabase.from("pedimentos").delete().eq("id", id);

  if (delErr) {
    redirect(
      `/dashboard/pedimentos?error=${encodeURIComponent(delErr.message)}`,
    );
  }

  await logActivity(supabase, {
    userId: user.id,
    userEmail: user.email ?? "",
    action: "eliminó pedimento",
    entityType: "pedimento",
    entityId: id,
    entityName: numeroLabel,
  });

  redirect("/dashboard/pedimentos");
}
