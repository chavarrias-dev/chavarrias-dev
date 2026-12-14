import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PEDIMENTO_MAX_ARCHIVE_FILES,
  verifyPedimentoPublicArchiveMagic,
} from "@/lib/pedimento-archive";
import {
  CRM_DOCUMENTS_BUCKET,
  storageObjectPathFromPublicUrl,
} from "@/lib/supabase-storage";

export const PEDIMENTO_ARCHIVOS_MIGRATION_ERROR =
  "Falta aplicar la migración de archivos del pedimento (0028_pedimento_archivos.sql).";

export const PEDIMENTO_LEGACY_ARCHIVO_ID = "legacy";

export type PedimentoArchivoItem = {
  id: string;
  archivo_url: string;
  nombre: string;
};

type StoredArchivo = PedimentoArchivoItem & {
  created_at?: string | null;
};

function isMissingPedimentoArchivosTable(error: {
  code?: string;
  message?: string;
}): boolean {
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const message = error.message ?? "";
  return /pedimento_archivos/i.test(message) && /does not exist|schema cache|could not find/i.test(message);
}

export async function fetchPedimentoArchivosMap(
  supabase: SupabaseClient,
  pedimentoIds: string[],
): Promise<Record<string, PedimentoArchivoItem[]>> {
  const ids = [...new Set(pedimentoIds.filter(Boolean))];
  if (ids.length === 0) return {};

  const { data, error } = await supabase
    .from("pedimento_archivos")
    .select("id, pedimento_id, archivo_url, nombre, created_at")
    .in("pedimento_id", ids)
    .order("created_at", { ascending: true });

  if (error || !data) return {};

  const map: Record<string, PedimentoArchivoItem[]> = {};
  for (const row of data as Array<StoredArchivo & { pedimento_id: string }>) {
    const list = map[row.pedimento_id] ?? [];
    list.push({
      id: row.id,
      archivo_url: row.archivo_url,
      nombre: row.nombre,
    });
    map[row.pedimento_id] = list;
  }
  return map;
}

function storagePaths(urls: string[]): string[] {
  return urls
    .map((url) => storageObjectPathFromPublicUrl(url))
    .filter((path): path is string => Boolean(path));
}

export async function applyPedimentoArchivoChanges(
  supabase: SupabaseClient,
  pedimentoId: string,
  input: {
    keepIds: string[];
    legacyUrl: string | null;
    additions: { url: string; nombre: string }[];
  },
): Promise<{ ok: true; archivoUrl: string | null } | { ok: false; error: string }> {
  const loaded = await supabase
    .from("pedimento_archivos")
    .select("id, archivo_url, nombre, created_at")
    .eq("pedimento_id", pedimentoId)
    .order("created_at", { ascending: true });

  if (loaded.error) {
    if (isMissingPedimentoArchivosTable(loaded.error)) {
      return { ok: false, error: PEDIMENTO_ARCHIVOS_MIGRATION_ERROR };
    }
    return { ok: false, error: loaded.error.message };
  }

  const current = (loaded.data ?? []) as StoredArchivo[];
  const keep = new Set(
    input.keepIds.filter((id) => id !== PEDIMENTO_LEGACY_ARCHIVO_ID),
  );
  const kept = current.filter((row) => keep.has(row.id));
  const removed = current.filter((row) => !keep.has(row.id));
  const alreadyHasLegacy = input.legacyUrl
    ? current.some((row) => row.archivo_url === input.legacyUrl)
    : false;
  const keepLegacy =
    Boolean(input.legacyUrl) &&
    input.keepIds.includes(PEDIMENTO_LEGACY_ARCHIVO_ID) &&
    !alreadyHasLegacy;

  const total = kept.length + (keepLegacy ? 1 : 0) + input.additions.length;
  if (total > PEDIMENTO_MAX_ARCHIVE_FILES) {
    return {
      ok: false,
      error: `Un pedimento admite como máximo ${PEDIMENTO_MAX_ARCHIVE_FILES} archivos`,
    };
  }

  for (const file of input.additions) {
    const magic = await verifyPedimentoPublicArchiveMagic(file.url);
    if (!magic.ok) return magic;
  }

  if (removed.length > 0) {
    const paths = storagePaths(removed.map((row) => row.archivo_url));
    if (paths.length > 0) {
      await supabase.storage.from(CRM_DOCUMENTS_BUCKET).remove(paths);
    }
    const { error: deleteError } = await supabase
      .from("pedimento_archivos")
      .delete()
      .in(
        "id",
        removed.map((row) => row.id),
      );
    if (deleteError) return { ok: false, error: deleteError.message };
  }

  if (
    !keepLegacy &&
    input.legacyUrl &&
    current.length === 0 &&
    !input.keepIds.includes(PEDIMENTO_LEGACY_ARCHIVO_ID)
  ) {
    const path = storageObjectPathFromPublicUrl(input.legacyUrl);
    if (path) {
      await supabase.storage.from(CRM_DOCUMENTS_BUCKET).remove([path]);
    }
  }

  const toInsert = [
    ...(keepLegacy && input.legacyUrl
      ? [{ url: input.legacyUrl, nombre: "Archivo actual" }]
      : []),
    ...input.additions,
  ];

  if (toInsert.length > 0) {
    const { error: insertError } = await supabase.from("pedimento_archivos").insert(
      toInsert.map((file) => ({
        pedimento_id: pedimentoId,
        archivo_url: file.url,
        nombre: file.nombre,
      })),
    );
    if (insertError) {
      if (isMissingPedimentoArchivosTable(insertError)) {
        return { ok: false, error: PEDIMENTO_ARCHIVOS_MIGRATION_ERROR };
      }
      return { ok: false, error: insertError.message };
    }
  }

  const orderedUrls = [
    ...kept.map((row) => row.archivo_url),
    ...toInsert.map((file) => file.url),
  ];

  return { ok: true, archivoUrl: orderedUrls[0] ?? null };
}

export async function insertPedimentoArchivos(
  supabase: SupabaseClient,
  pedimentoId: string,
  files: { url: string; nombre: string }[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (files.length === 0) return { ok: true };
  if (files.length > PEDIMENTO_MAX_ARCHIVE_FILES) {
    return {
      ok: false,
      error: `Un pedimento admite como máximo ${PEDIMENTO_MAX_ARCHIVE_FILES} archivos`,
    };
  }

  const { error } = await supabase.from("pedimento_archivos").insert(
    files.map((file) => ({
      pedimento_id: pedimentoId,
      archivo_url: file.url,
      nombre: file.nombre,
    })),
  );
  if (error) {
    if (isMissingPedimentoArchivosTable(error)) {
      return { ok: false, error: PEDIMENTO_ARCHIVOS_MIGRATION_ERROR };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function pedimentoStoragePaths(
  supabase: SupabaseClient,
  pedimentoId: string,
  legacyUrl: string | null,
): Promise<string[]> {
  const paths = new Set<string>();
  if (legacyUrl) {
    const legacy = storageObjectPathFromPublicUrl(legacyUrl);
    if (legacy) paths.add(legacy);
  }

  const { data } = await supabase
    .from("pedimento_archivos")
    .select("archivo_url")
    .eq("pedimento_id", pedimentoId);

  for (const row of (data ?? []) as { archivo_url?: string | null }[]) {
    if (typeof row.archivo_url !== "string") continue;
    const path = storageObjectPathFromPublicUrl(row.archivo_url);
    if (path) paths.add(path);
  }

  return [...paths];
}
