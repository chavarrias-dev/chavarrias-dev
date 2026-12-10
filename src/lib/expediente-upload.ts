import JSZip from "jszip";
import {
  ARCHIVE_FILE_ERROR,
  ARCHIVE_PDF_MAX_BYTES,
  ARCHIVE_ZIP_MAX_BYTES,
  validateArchiveFile,
} from "@/lib/archive-file";
import type {
  DocumentStorageExtension,
  DocumentType,
} from "@/lib/documents-config";
import {
  documentHasExpedienteTemplate,
  getExpedienteTemplate,
  expedienteTemplateAcceptAttr,
} from "@/lib/expediente-templates";

/** Tipos de expediente donde el cliente puede subir fotos (se guardan en ZIP). */
export const PHOTO_DOCUMENT_TYPES = [
  "Fotografías de Oficinas",
  "FOTOGRAFÍAS DEL EXTERIOR",
] as const satisfies readonly DocumentType[];

export type ExpedienteUploadKind = DocumentStorageExtension;

const IMAGE_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".heif",
] as const;

const OFFICE_MAX_BYTES = 25 * 1024 * 1024;

export function documentAcceptsPhotoUpload(documentType: string): boolean {
  return (PHOTO_DOCUMENT_TYPES as readonly string[]).includes(documentType);
}

export function isImageUploadFile(file: File): boolean {
  const name = file.name.toLowerCase();
  if (IMAGE_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return true;
  }
  const type = file.type.toLowerCase();
  return type.startsWith("image/");
}

function safeZipEntryName(name: string, index: number): string {
  const base =
    name
      .split(/[/\\]/)
      .pop()
      ?.trim()
      .replace(/[^\w.\- ()áéíóúñÁÉÍÓÚÑ]+/gi, "_") || `foto-${index + 1}.jpg`;
  return base.length > 0 ? base : `foto-${index + 1}.jpg`;
}

async function zipImageFiles(files: File[]): Promise<File> {
  const zip = new JSZip();
  let totalBytes = 0;

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i]!;
    totalBytes += file.size;
    if (totalBytes > ARCHIVE_ZIP_MAX_BYTES) {
      throw new Error(
        `Las fotos superan el límite de ${ARCHIVE_ZIP_MAX_BYTES / (1024 * 1024)} MB`,
      );
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    zip.file(safeZipEntryName(file.name, i), bytes);
  }

  const zipBytes = await zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  const copy = new Uint8Array(zipBytes);
  return new File([copy], "fotografias-expediente.zip", {
    type: "application/zip",
  });
}

export function expedientePhotoAcceptAttr(): string {
  return "image/*,image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif,.zip,application/zip";
}

export function contentTypeForExpedienteKind(kind: ExpedienteUploadKind): string {
  switch (kind) {
    case "zip":
      return "application/zip";
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "pdf":
    default:
      return "application/pdf";
  }
}

function detectTemplateKind(file: File): ExpedienteUploadKind | null {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  if (
    name.endsWith(".docx") ||
    type.includes("wordprocessingml") ||
    type === "application/msword"
  ) {
    return "docx";
  }
  if (
    name.endsWith(".xlsx") ||
    type.includes("spreadsheetml") ||
    type === "application/vnd.ms-excel"
  ) {
    return "xlsx";
  }
  return null;
}

export function expedienteUploadHint(documentType: string): string {
  if (documentAcceptsPhotoUpload(documentType)) {
    return "Sube una o varias fotos (JPG, PNG, HEIC…). Se guardan en el expediente como ZIP.";
  }
  const template = getExpedienteTemplate(documentType);
  if (template?.kind === "docx") {
    return "Sube el Word (.docx) ya completado a partir de la plantilla.";
  }
  if (template?.kind === "xlsx") {
    return "Sube el Excel (.xlsx) ya completado a partir de la plantilla.";
  }
  return "PDF (25 MB) o ZIP (100 MB). Si no ves tu archivo, elige «Todos los archivos».";
}

export function expedienteUploadButtonLabel(
  documentType: string,
  loading = false,
): string {
  if (loading) return "Subiendo…";
  if (documentAcceptsPhotoUpload(documentType)) return "Subir fotos";
  if (documentHasExpedienteTemplate(documentType)) return "Subir documento";
  return "Subir archivo";
}

export function expedienteFileAcceptAttr(documentType: string): string {
  if (documentAcceptsPhotoUpload(documentType)) {
    return expedientePhotoAcceptAttr();
  }
  const template = getExpedienteTemplate(documentType);
  if (template) {
    return expedienteTemplateAcceptAttr(template.kind);
  }
  return ".pdf,.zip,application/pdf,application/zip";
}

export async function prepareExpedienteUploadFile(
  files: File[],
  documentType: string,
): Promise<
  | { ok: true; file: File; kind: ExpedienteUploadKind }
  | { ok: false; error: string }
> {
  if (files.length === 0) {
    return { ok: false, error: "No se seleccionó ningún archivo" };
  }

  const template = getExpedienteTemplate(documentType);

  if (template) {
    if (files.length > 1) {
      return {
        ok: false,
        error: `Selecciona un solo archivo ${template.kind.toUpperCase()}`,
      };
    }
    const single = files[0]!;
    const kind = detectTemplateKind(single);
    if (kind !== template.kind) {
      return {
        ok: false,
        error:
          template.kind === "docx"
            ? "Debes subir el archivo Word (.docx) completado."
            : "Debes subir el archivo Excel (.xlsx) completado.",
      };
    }
    if (single.size > OFFICE_MAX_BYTES) {
      return {
        ok: false,
        error: `El archivo supera el límite de ${OFFICE_MAX_BYTES / (1024 * 1024)} MB`,
      };
    }
    return { ok: true, file: single, kind };
  }

  if (files.length === 1) {
    const single = files[0]!;

    if (documentAcceptsPhotoUpload(documentType)) {
      if (isImageUploadFile(single)) {
        if (single.size > ARCHIVE_ZIP_MAX_BYTES) {
          return {
            ok: false,
            error: `La foto supera el límite de ${ARCHIVE_ZIP_MAX_BYTES / (1024 * 1024)} MB`,
          };
        }
        try {
          const zipped = await zipImageFiles([single]);
          return { ok: true, file: zipped, kind: "zip" };
        } catch (error) {
          return {
            ok: false,
            error:
              error instanceof Error ? error.message : "No se pudo comprimir",
          };
        }
      }

      const validated = validateArchiveFile(single);
      if (validated.ok && validated.kind === "zip") {
        return { ok: true, file: single, kind: "zip" };
      }

      return {
        ok: false,
        error:
          "En este documento solo se aceptan fotos (JPG, PNG, HEIC…) o un ZIP con imágenes.",
      };
    }

    const validated = validateArchiveFile(single);
    if (validated.ok) {
      return { ok: true, file: single, kind: validated.kind };
    }

    return { ok: false, error: validated.error ?? ARCHIVE_FILE_ERROR };
  }

  if (!documentAcceptsPhotoUpload(documentType)) {
    return { ok: false, error: "Selecciona un solo archivo PDF o ZIP" };
  }

  for (const file of files) {
    if (!isImageUploadFile(file)) {
      return {
        ok: false,
        error: "En fotografías solo se permiten imágenes cuando eliges varias.",
      };
    }
  }

  try {
    const zipped = await zipImageFiles(files);
    return { ok: true, file: zipped, kind: "zip" };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "No se pudo comprimir",
    };
  }
}

export function isExpedienteStoredObjectPath(objectPath: string): boolean {
  const lower = objectPath.toLowerCase();
  return (
    lower.endsWith(".pdf") ||
    lower.endsWith(".zip") ||
    lower.endsWith(".docx") ||
    lower.endsWith(".xlsx")
  );
}

export function expedienteSiblingExtensions(
  keep: ExpedienteUploadKind,
): ExpedienteUploadKind[] {
  return (["pdf", "zip", "docx", "xlsx"] as const).filter((ext) => ext !== keep);
}

export { ARCHIVE_PDF_MAX_BYTES };
