import type { DocumentType } from "@/lib/documents-config";

/** Documents that must be renewed every 2 months after upload. */
export const EXPEDIENTE_BI_MONTHLY_RENEWAL_TYPES = [
  "Constancia de Situación Fiscal",
  "Opinión de Obligaciones Fiscales",
] as const satisfies readonly DocumentType[];

export type ExpedienteBiMonthlyRenewalType =
  (typeof EXPEDIENTE_BI_MONTHLY_RENEWAL_TYPES)[number];

/** Send reminder this many days before fecha_vencimiento. */
export const EXPEDIENTE_RENEWAL_REMINDER_DAYS_BEFORE = 7;

export function isExpedienteBiMonthlyRenewalType(
  documentType: string,
): documentType is ExpedienteBiMonthlyRenewalType {
  return (EXPEDIENTE_BI_MONTHLY_RENEWAL_TYPES as readonly string[]).includes(
    documentType,
  );
}

function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addMonthsToDate(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

/** Expiration date = upload date + 2 months (YYYY-MM-DD). */
export function biMonthlyRenewalExpirationFrom(uploadDate: Date): string {
  return toDateString(addMonthsToDate(uploadDate, 2));
}

export function expirationForExpedienteUpload(
  documentType: string,
  uploadDate: Date = new Date(),
): {
  fechaVencimiento: string | null;
  sinVencimiento: boolean;
  validoManualmente: boolean;
} | null {
  if (!isExpedienteBiMonthlyRenewalType(documentType)) {
    return null;
  }
  return {
    fechaVencimiento: biMonthlyRenewalExpirationFrom(uploadDate),
    sinVencimiento: false,
    validoManualmente: true,
  };
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function parseDateString(value: string): Date {
  const d = value.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return startOfDay(new Date(`${d}T12:00:00`));
  }
  return startOfDay(new Date(value));
}

export function daysUntilDate(
  fecha: string,
  referenceDate: Date = new Date(),
): number {
  const today = startOfDay(referenceDate);
  const target = parseDateString(fecha);
  return Math.ceil(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
}

/** True when we should send the week-before reminder for this expiry. */
export function shouldSendRenewalReminder(options: {
  fechaVencimiento: string | null | undefined;
  recordatorioVencimientoPara: string | null | undefined;
  referenceDate?: Date;
}): boolean {
  const fecha = options.fechaVencimiento?.trim();
  if (!fecha) return false;

  const alreadySentFor =
    options.recordatorioVencimientoPara?.trim().slice(0, 10) ?? "";
  if (alreadySentFor === fecha.slice(0, 10)) {
    return false;
  }

  const days = daysUntilDate(fecha, options.referenceDate ?? new Date());
  return days >= 1 && days <= EXPEDIENTE_RENEWAL_REMINDER_DAYS_BEFORE;
}
