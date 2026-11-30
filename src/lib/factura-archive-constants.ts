export const FACTURA_MAX_ARCHIVE_FILES = 10;

export const FACTURA_ARCHIVE_EXTENSIONS = [
  ".pdf",
  ".xml",
  ".zip",
  ".rar",
] as const;

export type FacturaArchiveKind = "pdf" | "xml" | "zip" | "rar";

export const FACTURA_ARCHIVE_KINDS: readonly FacturaArchiveKind[] = [
  "pdf",
  "xml",
  "zip",
  "rar",
];

export const FACTURA_ARCHIVE_FILE_ERROR =
  "Solo se permiten archivos PDF, XML, ZIP o RAR";

export const FACTURA_ARCHIVE_FILES_HINT = `Hasta ${FACTURA_MAX_ARCHIVE_FILES} archivos (PDF, XML, ZIP o RAR). Se guardan comprimidos en un solo ZIP y se envían todos por correo.`;

export const FACTURA_XML_MAX_BYTES = 5 * 1024 * 1024;
