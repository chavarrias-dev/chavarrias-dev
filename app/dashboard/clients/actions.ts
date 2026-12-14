"use server";

import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity-log";
import {
  linkClientSpreadsheetInDb,
  unlinkClientSpreadsheetInDb,
  validateSpreadsheetLinkInput,
} from "@/lib/google-sheets/link-client-spreadsheet-db";
import { readClientCompanyFields } from "@/lib/client-company";
import { getUserRole } from "@/lib/supabase/profile-role";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  CRM_DOCUMENTS_BUCKET,
  storageObjectPathFromPublicUrl,
} from "@/lib/supabase-storage";

function emptyToNull(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length ? t : null;
}

async function requireStaff() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }
  const role = await getUserRole(supabase, user.id);
  if (role !== "admin" && role !== "empleado") {
    redirect("/dashboard");
  }
  return { supabase, user };
}

export async function updateClient(formData: FormData) {
  const { supabase, user } = await requireStaff();

  const rawId = formData.get("client_id");
  if (typeof rawId !== "string" || !rawId.trim()) {
    redirect("/dashboard/clients?error=Identificador%20invalido");
  }
  const clientId = rawId.trim();

  const fullName = formData.get("full_name");
  const email = formData.get("email");

  if (typeof fullName !== "string" || !fullName.trim()) {
    redirect(
      `/dashboard/clients/${clientId}/edit?error=${encodeURIComponent("Nombre requerido")}`,
    );
  }
  if (typeof email !== "string" || !email.trim()) {
    redirect(
      `/dashboard/clients/${clientId}/edit?error=${encodeURIComponent("Correo requerido")}`,
    );
  }

  const companyFields = readClientCompanyFields(formData);
  if (!companyFields.ok) {
    redirect(
      `/dashboard/clients/${clientId}/edit?error=${encodeURIComponent(companyFields.error)}`,
    );
  }

  const { error } = await supabase
    .from("clients")
    .update({
      full_name: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: emptyToNull(formData.get("phone")),
      company_name: companyFields.value.companyName,
      tipo_razon_social: companyFields.value.tipoRazonSocial,
      puesto: companyFields.value.puesto,
      rfc: emptyToNull(formData.get("rfc")),
      notes: emptyToNull(formData.get("notes")),
    })
    .eq("id", clientId);

  if (error) {
    redirect(
      `/dashboard/clients/${clientId}/edit?error=${encodeURIComponent(error.message)}`,
    );
  }

  await logActivity(supabase, {
    userId: user.id,
    userEmail: user.email ?? "",
    action: "editó cliente",
    entityType: "cliente",
    entityId: clientId,
    entityName: fullName.trim(),
  });

  redirect("/dashboard/clients");
}

function redirectClientSheetResult(
  clientId: string,
  kind: "ok" | "error",
  message: string,
): never {
  const param = kind === "ok" ? "google_sheet_ok" : "google_sheet_error";
  redirect(
    `/dashboard/clients/${clientId}?${param}=${encodeURIComponent(message)}`,
  );
}

async function loadClientDisplayName(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  clientId: string,
): Promise<string> {
  const { data } = await admin
    .from("clients")
    .select("full_name")
    .eq("id", clientId)
    .maybeSingle();
  const name = (data as { full_name?: string } | null)?.full_name?.trim();
  return name || clientId;
}

export async function linkClientSpreadsheet(formData: FormData) {
  const { supabase, user } = await requireStaff();
  const admin = createSupabaseAdminClient();

  const rawId = formData.get("client_id");
  const rawUrl = formData.get("spreadsheet_url");
  if (typeof rawId !== "string" || !rawId.trim()) {
    redirect("/dashboard/clients?error=Identificador%20invalido");
  }

  const clientId = rawId.trim();

  if (typeof rawUrl !== "string") {
    redirectClientSheetResult(clientId, "error", "Pega la URL o el ID de la hoja.");
  }

  const parsed = validateSpreadsheetLinkInput(rawUrl);
  if (!parsed.ok) {
    redirectClientSheetResult(clientId, "error", parsed.error);
  }

  const linkResult = await linkClientSpreadsheetInDb(
    admin,
    clientId,
    parsed.spreadsheetId,
  );
  if (!linkResult.ok) {
    redirectClientSheetResult(clientId, "error", linkResult.error);
  }

  const displayName = await loadClientDisplayName(admin, clientId);

  await logActivity(supabase, {
    userId: user.id,
    userEmail: user.email ?? "",
    action: "vinculó estado de cuenta (Google Sheets)",
    entityType: "cliente",
    entityId: clientId,
    entityName: displayName,
  });

  redirectClientSheetResult(
    clientId,
    "ok",
    "Estado de cuenta vinculado correctamente.",
  );
}

export async function unlinkClientSpreadsheet(formData: FormData) {
  const { supabase, user } = await requireStaff();
  const admin = createSupabaseAdminClient();

  const rawId = formData.get("client_id");
  if (typeof rawId !== "string" || !rawId.trim()) {
    redirect("/dashboard/clients?error=Identificador%20invalido");
  }

  const clientId = rawId.trim();

  const unlinkResult = await unlinkClientSpreadsheetInDb(admin, clientId);
  if (!unlinkResult.ok) {
    redirectClientSheetResult(clientId, "error", unlinkResult.error);
  }

  const displayName = await loadClientDisplayName(admin, clientId);

  await logActivity(supabase, {
    userId: user.id,
    userEmail: user.email ?? "",
    action: "desvinculó estado de cuenta (Google Sheets)",
    entityType: "cliente",
    entityId: clientId,
    entityName: displayName,
  });

  redirectClientSheetResult(clientId, "ok", "Estado de cuenta desvinculado.");
}

export async function deleteClient(formData: FormData) {
  const { supabase, user } = await requireStaff();

  const rawId = formData.get("client_id");
  if (typeof rawId !== "string" || !rawId.trim()) {
    redirect("/dashboard/clients?error=Identificador%20invalido");
  }
  const clientId = rawId.trim();

  const admin = createSupabaseAdminClient();

  const { data: clientRow, error: clientFetchErr } = await admin
    .from("clients")
    .select("full_name, constancia_url")
    .eq("id", clientId)
    .maybeSingle();

  if (clientFetchErr || !clientRow) {
    redirect(
      `/dashboard/clients?error=${encodeURIComponent(clientFetchErr?.message ?? "Cliente no encontrado")}`,
    );
  }

  const displayName =
    (clientRow as { full_name?: string }).full_name?.trim() ?? clientId;

  const constanciaUrl =
    (clientRow as { constancia_url?: string | null }).constancia_url ?? null;

  const { data: facturasRows } = await admin
    .from("facturas")
    .select("archivo_url")
    .eq("cliente_id", clientId);

  const { data: pedimentosRows } = await admin
    .from("pedimentos")
    .select("id, archivo_url")
    .eq("cliente_id", clientId);

  const { data: documentsRows } = await admin
    .from("client_documents")
    .select("archivo_url")
    .eq("client_id", clientId);

  const pathsToRemove = new Set<string>();

  for (const row of facturasRows ?? []) {
    const url = (row as { archivo_url?: string | null }).archivo_url;
    if (typeof url === "string" && url.trim()) {
      const p = storageObjectPathFromPublicUrl(url);
      if (p) pathsToRemove.add(p);
    }
  }

  const pedimentoIds: string[] = [];
  for (const row of pedimentosRows ?? []) {
    const typed = row as { id?: string; archivo_url?: string | null };
    if (typed.id) pedimentoIds.push(typed.id);
    const url = typed.archivo_url;
    if (typeof url === "string" && url.trim()) {
      const p = storageObjectPathFromPublicUrl(url);
      if (p) pathsToRemove.add(p);
    }
  }

  if (pedimentoIds.length > 0) {
    const { data: pedimentoArchivos } = await admin
      .from("pedimento_archivos")
      .select("archivo_url")
      .in("pedimento_id", pedimentoIds);
    for (const row of pedimentoArchivos ?? []) {
      const url = (row as { archivo_url?: string | null }).archivo_url;
      if (typeof url === "string" && url.trim()) {
        const p = storageObjectPathFromPublicUrl(url);
        if (p) pathsToRemove.add(p);
      }
    }
  }

  for (const row of documentsRows ?? []) {
    const url = (row as { archivo_url?: string | null }).archivo_url;
    if (typeof url === "string" && url.trim()) {
      const p = storageObjectPathFromPublicUrl(url);
      if (p) pathsToRemove.add(p);
    }
  }

  if (constanciaUrl?.trim()) {
    const fromUrl = storageObjectPathFromPublicUrl(constanciaUrl);
    if (fromUrl) {
      pathsToRemove.add(fromUrl);
    } else {
      pathsToRemove.add(`constancias/${clientId}.pdf`);
    }
  }

  const paths = [...pathsToRemove];
  if (paths.length > 0) {
    await admin.storage.from(CRM_DOCUMENTS_BUCKET).remove(paths);
  }

  const { error: facturasDelErr } = await admin
    .from("facturas")
    .delete()
    .eq("cliente_id", clientId);

  if (facturasDelErr) {
    redirect(
      `/dashboard/clients?error=${encodeURIComponent(facturasDelErr.message)}`,
    );
  }

  const { error: pedimentosDelErr } = await admin
    .from("pedimentos")
    .delete()
    .eq("cliente_id", clientId);

  if (pedimentosDelErr) {
    redirect(
      `/dashboard/clients?error=${encodeURIComponent(pedimentosDelErr.message)}`,
    );
  }

  const { error: documentsDelErr } = await admin
    .from("client_documents")
    .delete()
    .eq("client_id", clientId);

  if (documentsDelErr) {
    redirect(
      `/dashboard/clients?error=${encodeURIComponent(documentsDelErr.message)}`,
    );
  }

  const { error } = await admin.from("clients").delete().eq("id", clientId);

  if (error) {
    redirect(
      `/dashboard/clients?error=${encodeURIComponent(error.message)}`,
    );
  }

  await logActivity(supabase, {
    userId: user.id,
    userEmail: user.email ?? "",
    action: "eliminó cliente",
    entityType: "cliente",
    entityId: clientId,
    entityName: displayName,
  });

  redirect("/dashboard/clients");
}
