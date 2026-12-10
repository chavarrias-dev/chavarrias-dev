import "server-only";

/** Visible From for expediente renewal notices (sent via Resend, not facturación SMTP). */
const DEFAULT_FROM_ADDRESS = "javier@chavarrias.com.mx";
const DEFAULT_FROM_NAME = "Chavarrias Servicios Aduanales";

export function getExpedienteEmailFromAddress(): string {
  return (
    process.env.EXPEDIENTE_EMAIL_FROM?.trim() ||
    process.env.EXPEDIENTE_SMTP_USER?.trim() ||
    DEFAULT_FROM_ADDRESS
  );
}

export function getExpedienteEmailFromHeader(): string {
  return `${DEFAULT_FROM_NAME} <${getExpedienteEmailFromAddress()}>`;
}

export function getExpedienteEmailReplyTo(): string {
  return (
    process.env.EXPEDIENTE_EMAIL_REPLY_TO?.trim() ||
    getExpedienteEmailFromAddress()
  );
}
