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
  /** Visible From header (e.g. javier@…). Auth still uses FACTURA_SMTP_USER. */
  from?: string;
  attachments?: FacturaSmtpAttachment[];
};

function getFacturaSmtpUser(): string {
  return (
    process.env.FACTURA_SMTP_USER?.trim() ||
    DEFAULT_FROM_ADDRESS
  );
}

function getFacturaSmtpPass(): string {
  let pass = process.env.FACTURA_SMTP_PASS?.trim() || "";
  if (
    (pass.startsWith('"') && pass.endsWith('"')) ||
    (pass.startsWith("'") && pass.endsWith("'"))
  ) {
    pass = pass.slice(1, -1);
  }
  return pass;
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

  const host = process.env.FACTURA_SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.FACTURA_SMTP_PORT?.trim() || "465");
  const secure = port === 465;
  const normalizedPass = pass.replace(/\s+/g, "");

  console.info("[factura-smtp] connecting", {
    host,
    port,
    user,
    passLen: normalizedPass.length,
  });

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user,
      pass: normalizedPass,
    },
  });

  const fromHeader = input.from?.trim() || getFacturaSmtpFromHeader();

  try {
    await transporter.sendMail({
      from: fromHeader,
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
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/Invalid login|BadCredentials|535/i.test(message)) {
      throw new Error(
        "Google rechazó el login SMTP. En la cuenta facturacion@chavarrias.com.mx activa verificación en 2 pasos y crea una App Password (https://myaccount.google.com/apppasswords). Pon esa clave de 16 caracteres en FACTURA_SMTP_PASS (no uses la contraseña normal).",
      );
    }
    throw error;
  }
}
