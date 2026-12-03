import "server-only";

import nodemailer from "nodemailer";

const DEFAULT_FROM_ADDRESS = "facturacion@chavarrias.com.mx";
const DEFAULT_FROM_NAME = "Chavarrias Servicios Aduanales";

export type FacturaSmtpAttachment = {
  filename: string;
  content: Buffer;
};

export type SendFacturaSmtpEmailInput = {
  to: string[];
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  attachments?: FacturaSmtpAttachment[];
};

function getFacturaSmtpUser(): string {
  return (
    process.env.FACTURA_SMTP_USER?.trim() ||
    DEFAULT_FROM_ADDRESS
  );
}

function getFacturaSmtpPass(): string {
  return process.env.FACTURA_SMTP_PASS?.trim() || "";
}

export function isFacturaSmtpConfigured(): boolean {
  return Boolean(getFacturaSmtpUser() && getFacturaSmtpPass());
}

export function getFacturaSmtpFromHeader(): string {
  const user = getFacturaSmtpUser();
  return `${DEFAULT_FROM_NAME} <${user}>`;
}

/**
 * Envía por SMTP de Google (smtp.gmail.com) con la cuenta de facturación.
 * Así el mensaje queda en la carpeta Enviados del buzón.
 */
export async function sendFacturaSmtpEmail(
  input: SendFacturaSmtpEmailInput,
): Promise<void> {
  const user = getFacturaSmtpUser();
  const pass = getFacturaSmtpPass();
  if (!user || !pass) {
    throw new Error(
      "SMTP de facturación no configurado (FACTURA_SMTP_USER / FACTURA_SMTP_PASS)",
    );
  }

  const to = input.to.map((email) => email.trim()).filter(Boolean);
  if (to.length === 0) {
    throw new Error("El cliente no tiene correo electrónico");
  }

  const transporter = nodemailer.createTransport({
    host: process.env.FACTURA_SMTP_HOST?.trim() || "smtp.gmail.com",
    port: Number(process.env.FACTURA_SMTP_PORT?.trim() || "465"),
    secure: true,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: getFacturaSmtpFromHeader(),
    to,
    replyTo: input.replyTo,
    subject: input.subject,
    text: input.text,
    html: input.html,
    attachments: input.attachments?.map((file) => ({
      filename: file.filename,
      content: file.content,
    })),
  });
}
