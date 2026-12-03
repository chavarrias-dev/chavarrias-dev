import "server-only";

import JSZip from "jszip";
import { Resend } from "resend";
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

/** From debe ser @chavarrias.com.mx (dominio verificado en Resend). No puede ser Gmail. */
const VERIFIED_FACTURA_FROM =
  "Chavarrias Servicios Aduanales <facturacion@chavarrias.com.mx>";

const FACTURA_EMAIL_REPLY_TO =
  process.env.FACTURA_EMAIL_REPLY_TO?.trim() ||
  "facturacion@chavarrias.com.mx";

function facturaFromAddress(): string {
  const configured = process.env.RESEND_FROM_EMAIL?.trim();
  if (!configured) return VERIFIED_FACTURA_FROM;

  const address = configured.match(/<([^>]+)>/)?.[1] ?? configured;
  const domain = address.split("@")[1]?.trim().toLowerCase() ?? "";
  if (domain === "chavarrias.com.mx") {
    return configured.includes("<")
      ? configured
      : `Chavarrias Servicios Aduanales <${configured}>`;
  }

  console.warn(
    "[factura-email] RESEND_FROM_EMAIL no usa chavarrias.com.mx; se usa el remitente verificado",
    { configuredDomain: domain || null },
  );
  return VERIFIED_FACTURA_FROM;
}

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

  if (isFacturaSmtpConfigured()) {
    try {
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
      return;
    } catch (smtpError) {
      const message =
        smtpError instanceof Error ? smtpError.message : String(smtpError);
      console.error("[factura-email] SMTP failed, trying Resend fallback", message);
      if (!/Invalid login|BadCredentials|535|Username and Password|App Password/i.test(message)) {
        throw smtpError;
      }
    }
  }

  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const from = facturaFromAddress();
  console.info("[factura-email] config", {
    resendApiKeyLoaded: apiKey.length > 0,
    from,
    to: input.to,
  });
  if (!apiKey) {
    throw new Error(
      "Google SMTP rechazó la contraseña. Usa una App Password en FACTURA_SMTP_PASS (o configura RESEND_API_KEY).",
    );
  }

  const resend = new Resend(apiKey);
  const { data, error } = await resend.emails.send({
    from,
    to: input.to,
    replyTo: FACTURA_EMAIL_REPLY_TO,
    subject,
    html,
    ...(attachments.length > 0 ? { attachments } : {}),
  });

  if (error) {
    console.error("[factura-email] resend.emails.send error", error);
    throw new Error(error.message);
  }

  console.info("[factura-email] sent", { id: data?.id ?? null });
}
