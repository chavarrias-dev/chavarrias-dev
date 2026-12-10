import "server-only";

import { Resend } from "resend";
import {
  getExpedienteEmailFromAddress,
  getExpedienteEmailFromHeader,
  getExpedienteEmailReplyTo,
} from "@/lib/expediente-smtp";
import { resolveDocumentTypeLabel } from "@/lib/document-type-labels";
import { EXPEDIENTE_RENEWAL_REMINDER_DAYS_BEFORE } from "@/lib/expediente-renewal";

const COMPANY_NAME = "Chavarrias Servicios Aduanales";

export type RenewalReminderDoc = {
  documentType: string;
  displayName?: string;
  fechaVencimiento: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatFechaMx(isoDate: string): string {
  const d = isoDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return isoDate;
  return new Date(`${d}T12:00:00`).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export function isExpedienteRenewalEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function buildExpedienteRenewalEmail(options: {
  recipientName: string;
  docs: RenewalReminderDoc[];
  expedienteUrl?: string;
}): { subject: string; text: string; html: string } {
  const name = options.recipientName.trim() || "Cliente";
  const docs = options.docs;
  const labels = docs.map(
    (doc) =>
      doc.displayName?.trim() ||
      resolveDocumentTypeLabel(doc.documentType) ||
      doc.documentType,
  );

  const subject =
    docs.length === 1
      ? `Recordatorio: actualiza ${labels[0]} — ${COMPANY_NAME}`
      : `Recordatorio: actualiza documentos de tu expediente — ${COMPANY_NAME}`;

  const lines = [
    `Estimado(a) ${name},`,
    "",
    `Te recordamos que ${
      docs.length === 1
        ? "el siguiente documento de tu expediente vence en aproximadamente una semana"
        : "los siguientes documentos de tu expediente vencen en aproximadamente una semana"
    }. Debes volver a subir ${docs.length === 1 ? "una versión actualizada" : "versiones actualizadas"} (estos documentos se renuevan cada 2 meses):`,
    "",
    ...docs.map(
      (doc, index) =>
        `• ${labels[index]} — vence el ${formatFechaMx(doc.fechaVencimiento)}`,
    ),
    "",
    "Por favor ingresa a tu expediente en el CRM de Chavarrias y vuelve a subir el archivo correspondiente.",
  ];

  if (options.expedienteUrl) {
    lines.push("", `Expediente: ${options.expedienteUrl}`);
  }

  lines.push(
    "",
    `Este aviso se envía ${EXPEDIENTE_RENEWAL_REMINDER_DAYS_BEFORE} días antes del vencimiento.`,
    "",
    "Quedamos a tus órdenes.",
    COMPANY_NAME,
  );

  const text = lines.join("\n");
  const htmlList = docs
    .map(
      (doc, index) =>
        `<li style="margin:0 0 8px"><strong>${escapeHtml(labels[index] ?? doc.documentType)}</strong> — vence el ${escapeHtml(formatFechaMx(doc.fechaVencimiento))}</li>`,
    )
    .join("");

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#0f172a;max-width:640px">
      <p style="margin:0 0 12px">Estimado(a) <strong>${escapeHtml(name)}</strong>,</p>
      <p style="margin:0 0 12px">
        Te recordamos que
        ${
          docs.length === 1
            ? "el siguiente documento de tu expediente vence en aproximadamente una semana"
            : "los siguientes documentos de tu expediente vencen en aproximadamente una semana"
        }.
        Debes volver a subir ${
          docs.length === 1 ? "una versión actualizada" : "versiones actualizadas"
        }
        (estos documentos se renuevan cada 2 meses):
      </p>
      <ul style="margin:0 0 16px;padding-left:20px">${htmlList}</ul>
      <p style="margin:0 0 12px">
        Por favor ingresa a tu expediente en el CRM de Chavarrias y vuelve a subir el archivo correspondiente.
      </p>
      ${
        options.expedienteUrl
          ? `<p style="margin:0 0 12px"><a href="${escapeHtml(options.expedienteUrl)}" style="color:#227DE8;font-weight:600">Abrir mi expediente</a></p>`
          : ""
      }
      <p style="margin:0 0 12px;color:#64748b;font-size:12px">
        Este aviso se envía ${EXPEDIENTE_RENEWAL_REMINDER_DAYS_BEFORE} días antes del vencimiento.
      </p>
      <p style="margin:0">Quedamos a tus órdenes.<br/>${escapeHtml(COMPANY_NAME)}</p>
    </div>
  `.trim();

  return { subject, text, html };
}

/**
 * Sends via Resend so From can be javier@… (Gmail SMTP rewrites unauthorized From
 * back to facturacion@ when that mailbox authenticates).
 */
export async function sendExpedienteRenewalReminderEmail(options: {
  toEmail: string;
  recipientName: string;
  docs: RenewalReminderDoc[];
  expedienteUrl?: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY no está configurada");
  }

  const built = buildExpedienteRenewalEmail({
    recipientName: options.recipientName,
    docs: options.docs,
    expedienteUrl: options.expedienteUrl,
  });

  const from = getExpedienteEmailFromHeader();
  const replyTo = getExpedienteEmailReplyTo();
  const resend = new Resend(apiKey);

  const { error } = await resend.emails.send({
    from,
    to: options.toEmail,
    replyTo,
    subject: built.subject,
    text: built.text,
    html: built.html,
  });

  if (error) {
    const message = error.message || "No se pudo enviar el correo";
    if (/domain|verified|from/i.test(message)) {
      throw new Error(
        `${message} Verifica el dominio chavarrias.com.mx en Resend y permite enviar desde ${getExpedienteEmailFromAddress()}.`,
      );
    }
    throw new Error(message);
  }

  console.info("[expediente-renewal-email] sent via Resend", {
    to: options.toEmail,
    from,
    docs: options.docs.map((d) => d.documentType),
  });
}
