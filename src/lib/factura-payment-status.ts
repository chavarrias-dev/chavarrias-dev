export const FACTURA_PAYMENT_STATUSES = [
  "pagada",
  "pendiente",
  "por_pagar",
] as const;

export type FacturaPaymentStatus = (typeof FACTURA_PAYMENT_STATUSES)[number];

export const DEFAULT_FACTURA_PAYMENT_STATUS: FacturaPaymentStatus = "por_pagar";

export const FACTURA_PAYMENT_STATUS_LABELS: Record<
  FacturaPaymentStatus,
  string
> = {
  pagada: "Pagada",
  pendiente: "Pendiente",
  por_pagar: "Por pagar",
};

/** Tailwind classes for status badges. */
export const FACTURA_PAYMENT_STATUS_BADGE_CLASS: Record<
  FacturaPaymentStatus,
  string
> = {
  pagada:
    "bg-emerald-100 text-emerald-800 ring-1 ring-inset ring-emerald-200/80",
  pendiente: "bg-red-100 text-red-800 ring-1 ring-inset ring-red-200/80",
  por_pagar: "bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-200/80",
};

export function isFacturaPaymentStatus(
  value: string | null | undefined,
): value is FacturaPaymentStatus {
  return (
    typeof value === "string" &&
    (FACTURA_PAYMENT_STATUSES as readonly string[]).includes(value)
  );
}

export function normalizeFacturaPaymentStatus(
  value: unknown,
  fallback: FacturaPaymentStatus = DEFAULT_FACTURA_PAYMENT_STATUS,
): FacturaPaymentStatus {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().toLowerCase().replace(/\s+/g, "_");
  if (isFacturaPaymentStatus(trimmed)) return trimmed;
  return fallback;
}
