"use client";

import {
  contentTypeForArchive,
  validateArchiveFile,
} from "@/lib/archive-file";
import {
  contentTypeForFacturaArchive,
  validateFacturaArchiveFile,
  verifyFacturaArchiveFileMagic,
} from "@/lib/factura-archive";
import {
  contentTypeForExpedienteKind,
  type ExpedienteUploadKind,
} from "@/lib/expediente-upload";
import {
  contentTypeForPedimentoArchive,
  validatePedimentoArchiveFile,
  verifyPedimentoArchiveFileMagic,
} from "@/lib/pedimento-archive";
import {
  COMPROBANTE_PAGO_MAX_BYTES,
  comprobanteContentType,
  comprobanteExtensionFromFile,
  comprobanteStoragePath,
} from "@/lib/comprobante-pago-file";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { CRM_DOCUMENTS_BUCKET } from "@/lib/supabase-storage";

export type UploadProgressCallback = (percent: number) => void;

function storageObjectUploadUrl(objectPath: string): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/$/, "");
  const encoded = objectPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${base}/storage/v1/object/${CRM_DOCUMENTS_BUCKET}/${encoded}`;
}

async function uploadFileWithProgress(
  file: File,
  objectPath: string,
  contentType: string,
  onProgress?: UploadProgressCallback,
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error("Sesión no válida. Vuelve a iniciar sesión.");
  }

  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const url = storageObjectUploadUrl(objectPath);

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (event) => {
      if (!onProgress) return;
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      } else if (event.loaded > 0) {
        onProgress(Math.min(95, Math.round(event.loaded / 50000)));
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
        return;
      }
      let message = `Error al subir el archivo (HTTP ${xhr.status})`;
      try {
        const body = JSON.parse(xhr.responseText) as {
          message?: string;
          error?: string;
        };
        const remote = body.message || body.error || "";
        if (/exceeded the maximum allowed size/i.test(remote)) {
          message =
            "El archivo supera el límite de Storage (suele ser 50 MB). En Supabase: Project Settings → Storage → Global file size limit, súbelo a 100 MB o más, y vuelve a intentar.";
        } else if (remote) {
          message = `Error al subir el archivo: ${remote}`;
        }
      } catch {
        /* ignore */
      }
      reject(new Error(message));
    });

    xhr.addEventListener("error", () => {
      reject(new Error("Error de red al subir el archivo"));
    });

    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${session.access_token}`);
    xhr.setRequestHeader("apikey", anonKey);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.setRequestHeader("x-upsert", "true");
    xhr.send(file);
  });
}

export async function uploadArchiveFromBrowser(
  file: File,
  objectPath: string,
  onProgress?: UploadProgressCallback,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const validated = validateArchiveFile(file);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }
  const { kind } = validated;

  try {
    onProgress?.(0);
    await uploadFileWithProgress(
      file,
      objectPath,
      contentTypeForArchive(kind),
      onProgress,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error al subir el archivo";
    return { ok: false, error: message };
  }

  const supabase = createSupabaseBrowserClient();
  const { data } = supabase.storage
    .from(CRM_DOCUMENTS_BUCKET)
    .getPublicUrl(objectPath);

  return { ok: true, url: data.publicUrl };
}

/** Expediente: PDF/ZIP or office templates (DOCX/XLSX) already validated by prepareExpedienteUploadFile. */
export async function uploadExpedienteFileFromBrowser(
  file: File,
  objectPath: string,
  kind: ExpedienteUploadKind,
  onProgress?: UploadProgressCallback,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    onProgress?.(0);
    await uploadFileWithProgress(
      file,
      objectPath,
      contentTypeForExpedienteKind(kind),
      onProgress,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error al subir el archivo";
    return { ok: false, error: message };
  }

  const supabase = createSupabaseBrowserClient();
  const { data } = supabase.storage
    .from(CRM_DOCUMENTS_BUCKET)
    .getPublicUrl(objectPath);

  return { ok: true, url: data.publicUrl };
}

export async function uploadCrmAttachmentFromBrowser(
  file: File,
  objectPath: string,
  onProgress?: UploadProgressCallback,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const validated = validatePedimentoArchiveFile(file);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }
  const magic = await verifyPedimentoArchiveFileMagic(file, validated.kind);
  if (!magic.ok) {
    return { ok: false, error: magic.error };
  }

  try {
    onProgress?.(0);
    await uploadFileWithProgress(
      file,
      objectPath,
      contentTypeForPedimentoArchive(validated.kind),
      onProgress,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error al subir el archivo";
    return { ok: false, error: message };
  }

  const supabase = createSupabaseBrowserClient();
  const { data } = supabase.storage
    .from(CRM_DOCUMENTS_BUCKET)
    .getPublicUrl(objectPath);

  return { ok: true, url: data.publicUrl };
}

/** Comprobante de pago: una foto o un PDF. */
export async function uploadComprobantePagoFromBrowser(
  file: File,
  comprobanteId: string,
  onProgress?: UploadProgressCallback,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const ext = comprobanteExtensionFromFile(file);
  if (!ext) {
    return { ok: false, error: "El comprobante debe ser una foto o un PDF" };
  }
  if (file.size > COMPROBANTE_PAGO_MAX_BYTES) {
    return { ok: false, error: "El comprobante supera el límite de 25 MB" };
  }

  const supabase = createSupabaseBrowserClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const userId = session?.user.id;
  if (!userId) {
    return { ok: false, error: "Sesión no válida. Vuelve a iniciar sesión." };
  }

  const objectPath = comprobanteStoragePath(userId, comprobanteId, ext);

  try {
    onProgress?.(0);
    await uploadFileWithProgress(
      file,
      objectPath,
      comprobanteContentType(ext),
      onProgress,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error al subir el archivo";
    return { ok: false, error: message };
  }

  const { data } = supabase.storage
    .from(CRM_DOCUMENTS_BUCKET)
    .getPublicUrl(objectPath);

  return { ok: true, url: data.publicUrl };
}

/** Facturas: PDF, XML, ZIP o RAR. */
export async function uploadFacturaAttachmentFromBrowser(
  file: File,
  objectPath: string,
  onProgress?: UploadProgressCallback,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const validated = validateFacturaArchiveFile(file);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }
  const magic = await verifyFacturaArchiveFileMagic(file, validated.kind);
  if (!magic.ok) {
    return { ok: false, error: magic.error };
  }

  try {
    onProgress?.(0);
    await uploadFileWithProgress(
      file,
      objectPath,
      contentTypeForFacturaArchive(validated.kind),
      onProgress,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error al subir el archivo";
    return { ok: false, error: message };
  }

  const supabase = createSupabaseBrowserClient();
  const { data } = supabase.storage
    .from(CRM_DOCUMENTS_BUCKET)
    .getPublicUrl(objectPath);

  return { ok: true, url: data.publicUrl };
}

/** @deprecated use uploadCrmAttachmentFromBrowser */
export const uploadPedimentoArchiveFromBrowser = uploadCrmAttachmentFromBrowser;
