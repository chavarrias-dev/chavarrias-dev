"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FacturaPaymentStatusBadge } from "@/components/facturas/factura-payment-status-badge";
import { updateFacturaPaymentStatus } from "../../../app/dashboard/facturas/actions";
import {
  FACTURA_PAYMENT_STATUSES,
  FACTURA_PAYMENT_STATUS_BADGE_CLASS,
  FACTURA_PAYMENT_STATUS_LABELS,
  normalizeFacturaPaymentStatus,
  type FacturaPaymentStatus,
} from "@/lib/factura-payment-status";

type FacturaPaymentStatusSelectProps = {
  facturaId: string;
  status: string | null | undefined;
  canEdit: boolean;
};

export function FacturaPaymentStatusSelect({
  facturaId,
  status,
  canEdit,
}: FacturaPaymentStatusSelectProps) {
  const router = useRouter();
  const [value, setValue] = useState<FacturaPaymentStatus>(
    normalizeFacturaPaymentStatus(status),
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setValue(normalizeFacturaPaymentStatus(status));
  }, [status]);

  if (!canEdit) {
    return <FacturaPaymentStatusBadge status={value} />;
  }

  function onChange(next: string) {
    const normalized = normalizeFacturaPaymentStatus(next);
    const previous = value;
    setValue(normalized);
    setError(null);

    startTransition(async () => {
      const result = await updateFacturaPaymentStatus(facturaId, normalized);
      if (!result.ok) {
        setValue(previous);
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="min-w-[8.5rem]">
      <select
        value={value}
        disabled={isPending}
        onChange={(event) => onChange(event.target.value)}
        aria-label="Estado de pago"
        className={`h-8 w-full cursor-pointer rounded-full border-0 px-2.5 text-xs font-semibold outline-none transition focus:ring-2 focus:ring-[#227DE8]/30 disabled:cursor-wait disabled:opacity-70 ${FACTURA_PAYMENT_STATUS_BADGE_CLASS[value]}`}
      >
        {FACTURA_PAYMENT_STATUSES.map((statusOption) => (
          <option key={statusOption} value={statusOption}>
            {FACTURA_PAYMENT_STATUS_LABELS[statusOption]}
          </option>
        ))}
      </select>
      {error ? (
        <p className="mt-1 text-[10px] leading-tight text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
