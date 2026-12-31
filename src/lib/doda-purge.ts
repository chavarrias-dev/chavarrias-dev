import "server-only";

import { DODA_UTC_OFFSET } from "@/components/dodas/doda-display-utils";
import { getMonthKeyInDodaTimezone } from "@/lib/google-sheets/estado-de-cuenta-month";
import {
  CRM_DOCUMENTS_BUCKET,
  storageObjectPathFromPublicUrl,
} from "@/lib/supabase-storage";
import type { createSupabaseAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

const SELECT_PAGE = 500;
const STORAGE_REMOVE_CHUNK = 100;
const DELETE_ID_CHUNK = 200;

/**
 * Instant of the first day of the current calendar month in America/Matamoros,
 * as ISO (UTC). DODAs with created_at before this are "meses pasados".
 */
export function getPreviousMonthsCutoffIso(now: Date = new Date()): string {
  const monthKey = getMonthKeyInDodaTimezone(now);
  return new Date(`${monthKey}-01T00:00:00${DODA_UTC_OFFSET}`).toISOString();
}

/** Label for confirm UI, e.g. "marzo 2026". */
export function getCurrentMonthLabelEs(now: Date = new Date()): string {
  const monthKey = getMonthKeyInDodaTimezone(now);
  const noon = new Date(`${monthKey}-01T12:00:00Z`);
  return new Intl.DateTimeFormat("es-MX", {
    month: "long",
    year: "numeric",
  }).format(noon);
}

export type DodaPurgePreview = {
  count: number;
  cutoffIso: string;
  currentMonthLabel: string;
};

export async function previewDodaPreviousMonthsPurge(
  admin: AdminClient,
  now: Date = new Date(),
): Promise<DodaPurgePreview> {
  const cutoffIso = getPreviousMonthsCutoffIso(now);
  const { count, error } = await admin
    .from("dodas")
    .select("id", { count: "exact", head: true })
    .lt("created_at", cutoffIso);

  if (error) {
    throw new Error(error.message);
  }

  return {
    count: count ?? 0,
    cutoffIso,
    currentMonthLabel: getCurrentMonthLabelEs(now),
  };
}

export type DodaPurgeResult = {
  deleted: number;
  filesRemoved: number;
  notificationsRemoved: number;
  cutoffIso: string;
  currentMonthLabel: string;
};

type DodaPurgeRow = {
  id: string;
  archivo_url: string | null;
};

async function fetchAllPreviousMonthRows(
  admin: AdminClient,
  cutoffIso: string,
): Promise<DodaPurgeRow[]> {
  const rows: DodaPurgeRow[] = [];
  let from = 0;

  for (;;) {
    const to = from + SELECT_PAGE - 1;
    const { data, error } = await admin
      .from("dodas")
      .select("id, archivo_url")
      .lt("created_at", cutoffIso)
      .order("created_at", { ascending: true })
      .range(from, to);

    if (error) {
      throw new Error(error.message);
    }

    const batch = (data ?? []) as DodaPurgeRow[];
    rows.push(...batch);
    if (batch.length < SELECT_PAGE) break;
    from += SELECT_PAGE;
  }

  return rows;
}

async function removeStoragePaths(
  admin: AdminClient,
  paths: string[],
): Promise<number> {
  let removed = 0;
  for (let i = 0; i < paths.length; i += STORAGE_REMOVE_CHUNK) {
    const chunk = paths.slice(i, i + STORAGE_REMOVE_CHUNK);
    const { error } = await admin.storage
      .from(CRM_DOCUMENTS_BUCKET)
      .remove(chunk);
    if (!error) {
      removed += chunk.length;
    } else {
      console.error("[doda-purge] storage remove", error.message);
    }
  }
  return removed;
}

async function removeNotificationsForDodas(
  admin: AdminClient,
  ids: string[],
): Promise<number> {
  let removed = 0;
  for (let i = 0; i < ids.length; i += DELETE_ID_CHUNK) {
    const chunk = ids.slice(i, i + DELETE_ID_CHUNK);
    const { data, error } = await admin
      .from("notifications")
      .delete()
      .in("related_id", chunk)
      .select("id");

    if (error) {
      console.error("[doda-purge] notifications", error.message);
      continue;
    }
    removed += data?.length ?? 0;
  }
  return removed;
}

async function deleteDodaRows(
  admin: AdminClient,
  ids: string[],
): Promise<number> {
  let deleted = 0;
  for (let i = 0; i < ids.length; i += DELETE_ID_CHUNK) {
    const chunk = ids.slice(i, i + DELETE_ID_CHUNK);
    const { data, error } = await admin
      .from("dodas")
      .delete()
      .in("id", chunk)
      .select("id");

    if (error) {
      throw new Error(error.message);
    }
    deleted += data?.length ?? 0;
  }
  return deleted;
}

/**
 * Permanently deletes all DODAs created before the current month
 * (America/Matamoros), including Storage files and related notifications.
 */
export async function purgeDodaPreviousMonths(
  admin: AdminClient,
  now: Date = new Date(),
): Promise<DodaPurgeResult> {
  const cutoffIso = getPreviousMonthsCutoffIso(now);
  const currentMonthLabel = getCurrentMonthLabelEs(now);
  const rows = await fetchAllPreviousMonthRows(admin, cutoffIso);

  if (rows.length === 0) {
    return {
      deleted: 0,
      filesRemoved: 0,
      notificationsRemoved: 0,
      cutoffIso,
      currentMonthLabel,
    };
  }

  const ids = rows.map((row) => row.id);
  const paths = [
    ...new Set(
      rows
        .map((row) =>
          row.archivo_url
            ? storageObjectPathFromPublicUrl(row.archivo_url)
            : null,
        )
        .filter((path): path is string => Boolean(path)),
    ),
  ];

  const filesRemoved = paths.length
    ? await removeStoragePaths(admin, paths)
    : 0;
  const notificationsRemoved = await removeNotificationsForDodas(admin, ids);
  const deleted = await deleteDodaRows(admin, ids);

  return {
    deleted,
    filesRemoved,
    notificationsRemoved,
    cutoffIso,
    currentMonthLabel,
  };
}

/** Cleanup helpers for a single DODA hard-delete. */
export async function cleanupDodaArtifacts(
  admin: AdminClient,
  input: { id: string; archivoUrl: string | null },
): Promise<void> {
  const path = input.archivoUrl
    ? storageObjectPathFromPublicUrl(input.archivoUrl)
    : null;
  if (path) {
    const { error } = await admin.storage
      .from(CRM_DOCUMENTS_BUCKET)
      .remove([path]);
    if (error) {
      console.error("[doda-purge] single storage remove", error.message);
    }
  }

  const { error: notifError } = await admin
    .from("notifications")
    .delete()
    .eq("related_id", input.id);
  if (notifError) {
    console.error("[doda-purge] single notifications", notifError.message);
  }
}
