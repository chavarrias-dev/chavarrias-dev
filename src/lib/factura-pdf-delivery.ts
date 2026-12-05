import "server-only";

import JSZip from "jszip";
import {
  getFacturaSmtpFromHeader,
  isFacturaSmtpConfigured,
  sendFacturaSmtpEmail,
} from "@/lib/factura-smtp";

export type ZipArchiveEntry = {
  name: string;
  bytes: Uint8Array;
};

export async function zipArchiveEntries(
  entries: ZipArchiveEntry[],
): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const entry of entries) {
    zip.file(entry.name, entry.bytes);
  }
  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
  });
}

export async function zipPdfBytes(
  pdfBytes: Uint8Array,
  innerFileName: string,
): Promise<Uint8Array> {
  return zipArchiveEntries([{ name: innerFileName, bytes: pdfBytes }]);
}

export function facturaZipFileName(numeroFactura: string): string {
  const safe = numeroFactura
    .replace(/[^\w.\- ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const base = safe || "factura";
  return base.toLowerCase().endsWith(".zip") ? base : `${base}.zip`;
}

export function facturaPdfFileName(numeroFactura: string): string {
  const safe = numeroFactura.replace(/[^\w.\- ]+/g, " ").replace(/\s+/g, " ").trim();
  const base = safe || "factura";
  return base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`;
}

const FACTURA_EMAIL_REPLY_TO =
  process.env.FACTURA_EMAIL_REPLY_TO?.trim() ||
  "facturacion@chavarrias.com.mx";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatFacturaFecha(fechaIso: string): string {
  const [year, month, day] = fechaIso.split("-");
  if (!year || !month || !day) return fechaIso;
  return `${day}/${month}/${year}`;
}

function formatFacturaMonto(monto: string): string {
  const value = Number(monto);
  if (!Number.isFinite(value)) return monto;
  return value.toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
  });
}

export async function sendFacturaEmail(input: {
  to: string;
  clientName: string;
  numeroFactura: string;
  fecha: string;
  monto: string;
  pdfBytes?: Uint8Array | null;
  pdfFileName?: string;
}): Promise<void> {
  const clientName = input.clientName.trim() || "cliente";
  const numero = input.numeroFactura.trim();
  const fecha = formatFacturaFecha(input.fecha);
  const monto = formatFacturaMonto(input.monto);
  const html = `<p>Estimado ${escapeHtml(clientName)}, le enviamos adjunta su factura ${escapeHtml(numero)} con fecha ${escapeHtml(fecha)} por un monto de ${escapeHtml(monto)}. Cualquier duda estamos a sus órdenes. Chavarrias Servicios Aduanales</p>`;
  const subject = `Factura ${numero} - Chavarrias Servicios Aduanales`;
  const attachments =
    input.pdfBytes && input.pdfFileName
      ? [
          {
            filename: input.pdfFileName,
            content: Buffer.from(input.pdfBytes),
          },
        ]
      : [];

  if (!isFacturaSmtpConfigured()) {
    throw new Error(
      "Falta FACTURA_SMTP_USER / FACTURA_SMTP_PASS. Sin SMTP de Google el correo no aparece en Enviados.",
    );
  }

  console.info("[factura-email] sending via SMTP", {
    from: getFacturaSmtpFromHeader(),
    to: input.to,
  });
  await sendFacturaSmtpEmail({
    to: [input.to],
    replyTo: FACTURA_EMAIL_REPLY_TO,
    subject,
    text: html.replace(/<[^>]+>/g, " "),
    html,
    attachments,
  });
}
