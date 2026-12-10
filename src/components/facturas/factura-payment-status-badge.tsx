import {
  FACTURA_PAYMENT_STATUS_BADGE_CLASS,
  FACTURA_PAYMENT_STATUS_LABELS,
  normalizeFacturaPaymentStatus,
  type FacturaPaymentStatus,
} from "@/lib/factura-payment-status";

type FacturaPaymentStatusBadgeProps = {
  status: string | null | undefined;
  className?: string;
};

export function FacturaPaymentStatusBadge({
  status,
  className = "",
}: FacturaPaymentStatusBadgeProps) {
  const normalized: FacturaPaymentStatus = normalizeFacturaPaymentStatus(status);

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${FACTURA_PAYMENT_STATUS_BADGE_CLASS[normalized]} ${className}`}
    >
      {FACTURA_PAYMENT_STATUS_LABELS[normalized]}
    </span>
  );
}
