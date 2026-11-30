import {
  FACTURA_ARCHIVE_EXTENSIONS,
  FACTURA_ARCHIVE_FILE_ERROR,
  FACTURA_MAX_ARCHIVE_FILES,
  FACTURA_XML_MAX_BYTES,
  type FacturaArchiveKind,
} from "@/lib/factura-archive-constants";
import {
  contentTypeForPedimentoArchive,
  maxPedimentoArchiveBytesForKind,
  pedimentoArchiveKindFromFilename,
  pedimentoArchiveMaxSizeLabel,
  pedimentoArchiveMimeAllowed,
  validatePedimentoArchiveFile,
  verifyPedimentoArchiveFileMagic,
  verifyPedimentoArchiveMagicBytes,
  fetchPedimentoArchiveMagicPrefixFromUrl,
  readPedimentoArchiveMagicPrefix,
  type PedimentoArchiveKind,
} from "@/lib/pedimento-archive";
import {
  CRM_DOCUMENTS_BUCKET,
  storageObjectPathFromPublicUrl,
} from "@/lib/supabase-storage";
import type { SupabaseClient } from "@supabase/supabase-js";

export { FACTURA_MAX_ARCHIVE_FILES } from "@/lib/factura-archive-constants";
export type { FacturaArchiveKind } from "@/lib/factura-archive-constants";

export type FacturaArchiveEntry = {
  name: string;
  bytes: Uint8Array;
};

const XML_MIME_TYPES = new Set([
  "application/xml",
  "text/xml",
  "application/xhtml+xml",
  "application/octet-stream",
  "binary/octet-stream",
  "",
]);

export function facturaArchiveKindFromFilename(
  filename: string,
): FacturaArchiveKind | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".xml")) return "xml";
  return pedimentoArchiveKindFromFilename(filename);
}

export function facturaArchiveKindFromFile(
  file: Pick<File, "name" | "type">,
): FacturaArchiveKind | null {
  const byName = facturaArchiveKindFromFilename(file.name);
  if (byName) return byName;

  const type = file.type.toLowerCase().trim();
  if (type === "application/xml" || type === "text/xml") {
    return "xml";
  }
  return pedimentoArchiveKindFromFilename(file.name);
}

export function contentTypeForFacturaArchive(kind: FacturaArchiveKind): string {
  if (kind === "xml") return "application/xml";
  return contentTypeForPedimentoArchive(kind);
}

export function validateFacturaArchiveFile(
  file: Pick<File, "name" | "type" | "size">,
): { ok: true; kind: FacturaArchiveKind } | { ok: false; error: string } {
  const kind = facturaArchiveKindFromFile(file);
  if (!kind) {
    return { ok: false, error: FACTURA_ARCHIVE_FILE_ERROR };
  }

  if (kind === "xml") {
    const type = file.type.toLowerCase().trim();
    if (type && !XML_MIME_TYPES.has(type)) {
      return { ok: false, error: FACTURA_ARCHIVE_FILE_ERROR };
    }
    if (file.size > FACTURA_XML_MAX_BYTES) {
      return {
        ok: false,
        error: `El XML supera el límite de ${FACTURA_XML_MAX_BYTES / (1024 * 1024)} MB`,
      };
    }
    return { ok: true, kind };
  }

  const pedimento = validatePedimentoArchiveFile(file);
  if (!pedimento.ok) {
    return {
      ok: false,
      error:
        pedimento.error === "Solo se permiten archivos PDF, ZIP o RAR"
          ? FACTURA_ARCHIVE_FILE_ERROR
          : pedimento.error,
    };
  }
  if (!pedimentoArchiveMimeAllowed(file, pedimento.kind)) {
    return { ok: false, error: FACTURA_ARCHIVE_FILE_ERROR };
  }
  const max = maxPedimentoArchiveBytesForKind(pedimento.kind);
  if (file.size > max) {
    return {
      ok: false,
      error: `El ${pedimento.kind.toUpperCase()} supera el límite de ${pedimentoArchiveMaxSizeLabel(pedimento.kind)}`,
    };
  }
  return { ok: true, kind: pedimento.kind };
}

function verifyXmlMagicBytes(
  bytes: Uint8Array,
): { ok: true } | { ok: false; error: string } {
  if (bytes.length === 0) {
    return { ok: false, error: "El XML está vacío" };
  }

  let offset = 0;
  // UTF-8 BOM
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
  ) {
    offset = 3;
  }

  while (offset < bytes.length) {
    const c = bytes[offset]!;
    if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) {
      offset += 1;
      continue;
    }
    break;
  }

  if (offset >= bytes.length || bytes[offset] !== 0x3c /* < */) {
    return { ok: false, error: "El archivo no es un XML válido" };
  }

  const sampleLen = Math.min(bytes.length - offset, 1024);
  const sample = new TextDecoder("utf-8", { fatal: false }).decode(
    bytes.subarray(offset, offset + sampleLen),
  );
  if (!/xml|cfdi|comprobante/i.test(sample)) {
    return { ok: false, error: "El archivo no parece un XML de factura" };
  }

  return { ok: true };
}

export async function verifyFacturaArchiveFileMagic(
  file: File,
  kind: FacturaArchiveKind,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (kind === "xml") {
    const prefix = await readPedimentoArchiveMagicPrefix(file, 1024);
    return verifyXmlMagicBytes(prefix);
  }
  return verifyPedimentoArchiveFileMagic(file, kind as PedimentoArchiveKind);
}

export async function verifyFacturaPublicArchiveMagic(
  publicUrl: string,
): Promise<
  { ok: true; kind: FacturaArchiveKind } | { ok: false; error: string }
> {
  const kind = facturaArchiveKindFromFilename(publicUrl);
  if (!kind) {
    return { ok: false, error: FACTURA_ARCHIVE_FILE_ERROR };
  }

  try {
    if (kind === "xml") {
      const res = await fetch(publicUrl, {
        headers: { Range: "bytes=0-1023" },
        cache: "no-store",
      });
      if (!res.ok && res.status !== 206) {
        return { ok: false, error: "No se pudo verificar el archivo subido" };
      }
      const prefix = new Uint8Array(await res.arrayBuffer()).subarray(0, 1024);
      const magic = verifyXmlMagicBytes(prefix);
      if (!magic.ok) return magic;
      return { ok: true, kind };
    }

    const prefix = await fetchPedimentoArchiveMagicPrefixFromUrl(publicUrl);
    const magic = verifyPedimentoArchiveMagicBytes(
      prefix,
      kind as PedimentoArchiveKind,
    );
    if (!magic.ok) return magic;
    return { ok: true, kind };
  } catch {
    return { ok: false, error: "No se pudo verificar el archivo subido" };
  }
}

function uniqueEntryName(name: string, used: Set<string>): string {
  const base =
    name
      .split(/[/\\]/)
      .pop()
      ?.trim()
      .replace(/[^\w.\- ()áéíóúñÁÉÍÓÚÑ]+/gi, "_")
      .slice(0, 180) || "archivo";
  let candidate = base;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    const dot = base.lastIndexOf(".");
    if (dot > 0) {
      candidate = `${base.slice(0, dot)} (${n})${base.slice(dot)}`;
    } else {
      candidate = `${base} (${n})`;
    }
    n += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export function acceptedFacturaPreuploadedUrls(
  formData: FormData,
  prefix: string,
): { ok: true; urls: string[] } | { ok: false; error: string } {
  const rawList = formData.getAll("archivo_public_url");
  const urls: string[] = [];
  for (const raw of rawList) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const objectPath = storageObjectPathFromPublicUrl(trimmed);
    const validExt = FACTURA_ARCHIVE_EXTENSIONS.some((ext) =>
      objectPath?.toLowerCase().endsWith(ext),
    );
    if (!objectPath || !objectPath.startsWith(prefix) || !validExt) {
      return { ok: false, error: "Uno de los archivos subidos no es válido" };
    }
    urls.push(trimmed);
  }
  if (urls.length > FACTURA_MAX_ARCHIVE_FILES) {
    return {
      ok: false,
      error: `Máximo ${FACTURA_MAX_ARCHIVE_FILES} archivos por factura`,
    };
  }
  return { ok: true, urls };
}

async function readArchiveEntryFromFile(
  file: File,
): Promise<
  { ok: true; entry: FacturaArchiveEntry } | { ok: false; error: string }
> {
  const validated = validateFacturaArchiveFile(file);
  if (!validated.ok) return validated;
  const magic = await verifyFacturaArchiveFileMagic(file, validated.kind);
  if (!magic.ok) return magic;
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { ok: true, entry: { name: file.name, bytes } };
}

async function readArchiveEntryFromPublicUrl(
  supabase: SupabaseClient,
  publicUrl: string,
): Promise<
  { ok: true; entry: FacturaArchiveEntry; path: string } | { ok: false; error: string }
> {
  const remoteMagic = await verifyFacturaPublicArchiveMagic(publicUrl);
  if (!remoteMagic.ok) return remoteMagic;

  const path = storageObjectPathFromPublicUrl(publicUrl);
  if (!path) {
    return { ok: false, error: "URL de archivo inválida" };
  }

  const { data, error } = await supabase.storage
    .from(CRM_DOCUMENTS_BUCKET)
    .download(path);
  if (error || !data) {
    return { ok: false, error: "No se pudo leer un archivo subido" };
  }

  const bytes = new Uint8Array(await data.arrayBuffer());
  const segment = path.split("/").pop() ?? "archivo";
  const kind = facturaArchiveKindFromFilename(segment);
  const name =
    kind && segment.toLowerCase().endsWith(`.${kind}`)
      ? segment
      : `${segment}.${remoteMagic.kind}`;

  return { ok: true, entry: { name, bytes }, path };
}

export async function collectFacturaArchiveEntries(input: {
  supabase: SupabaseClient;
  formData: FormData;
  storagePrefix: string;
}): Promise<
  | {
      ok: true;
      entries: FacturaArchiveEntry[];
      stagingPaths: string[];
    }
  | { ok: false; error: string }
> {
  const uploaded = acceptedFacturaPreuploadedUrls(
    input.formData,
    input.storagePrefix,
  );
  if (!uploaded.ok) return uploaded;

  const directFiles = input.formData
    .getAll("archivo")
    .filter(
      (item): item is File => item instanceof File && item.size > 0,
    );

  const totalCount = uploaded.urls.length + directFiles.length;
  if (totalCount > FACTURA_MAX_ARCHIVE_FILES) {
    return {
      ok: false,
      error: `Máximo ${FACTURA_MAX_ARCHIVE_FILES} archivos por factura`,
    };
  }

  const usedNames = new Set<string>();
  const entries: FacturaArchiveEntry[] = [];
  const stagingPaths: string[] = [];

  for (const url of uploaded.urls) {
    const result = await readArchiveEntryFromPublicUrl(input.supabase, url);
    if (!result.ok) return result;
    stagingPaths.push(result.path);
    entries.push({
      name: uniqueEntryName(result.entry.name, usedNames),
      bytes: result.entry.bytes,
    });
  }

  for (const file of directFiles) {
    const result = await readArchiveEntryFromFile(file);
    if (!result.ok) return result;
    entries.push({
      name: uniqueEntryName(result.entry.name, usedNames),
      bytes: result.entry.bytes,
    });
  }

  return { ok: true, entries, stagingPaths };
}

export function firstPdfEntry(
  entries: FacturaArchiveEntry[],
): FacturaArchiveEntry | null {
  for (const entry of entries) {
    if (entry.name.toLowerCase().endsWith(".pdf")) {
      return entry;
    }
  }
  return null;
}
