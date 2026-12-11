import { storageObjectPathFromPublicUrl } from "@/lib/supabase-storage";

export const COMPROBANTE_PAGO_MAX_FACTURAS = 3;
export const COMPROBANTE_PAGO_MAX_BYTES = 25 * 1024 * 1024;

export const COMPROBANTE_PAGO_ACCEPT =
  "application/pdf,.pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";

const EXTENSIONS = new Set([
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "heic",
  "heif",
]);

export function comprobanteExtensionFromName(name: string): string | null {
  const ext = name.toLowerCase().split(".").pop()?.trim() ?? "";
  if (!EXTENSIONS.has(ext)) return null;
  return ext === "jpeg" ? "jpg" : ext;
}

export function comprobanteExtensionFromFile(file: {
  name: string;
  type: string;
}): string | null {
  const fromName = comprobanteExtensionFromName(file.name);
  if (fromName) return fromName;
  switch (file.type.toLowerCase()) {
    case "application/pdf":
      return "pdf";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/heic":
      return "heic";
    case "image/heif":
      return "heif";
    default:
      return null;
  }
}

export function comprobanteContentType(ext: string): string {
  switch (ext) {
    case "pdf":
      return "application/pdf";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "heic":
      return "image/heic";
    case "heif":
      return "image/heif";
    default:
      return "image/jpeg";
  }
}

export function comprobanteStoragePath(
  userId: string,
  comprobanteId: string,
  ext: string,
): string {
  return `comprobantes-pago/${userId}/${comprobanteId}.${ext}`;
}

export function isComprobanteArchivoUrl(
  url: string,
  comprobanteId: string,
): boolean {
  const path = storageObjectPathFromPublicUrl(url);
  if (!path?.startsWith("comprobantes-pago/")) return false;
  const fileName = path.split("/").pop() ?? "";
  const dot = fileName.lastIndexOf(".");
  if (dot <= 0) return false;
  const stem = fileName.slice(0, dot);
  const ext = fileName.slice(dot + 1).toLowerCase();
  const normalized = ext === "jpeg" ? "jpg" : ext;
  return stem === comprobanteId && EXTENSIONS.has(normalized);
}

export function isComprobantePhotoUrl(url: string): boolean {
  const path = url.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  return !path.endsWith(".pdf");
}
