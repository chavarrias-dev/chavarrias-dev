"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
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
    <div className="inline-flex max-w-full flex-col items-start align-middle">
      <div className="relative inline-flex max-w-full">
        <select
          value={value}
          disabled={isPending}
          onChange={(event) => onChange(event.target.value)}
          aria-label="Estado de pago"
          className={`h-8 w-auto max-w-full cursor-pointer appearance-none rounded-full border-0 bg-none py-0 pl-3 pr-7 text-left text-xs font-semibold outline-none transition focus:ring-2 focus:ring-[#227DE8]/30 disabled:cursor-wait disabled:opacity-70 ${FACTURA_PAYMENT_STATUS_BADGE_CLASS[value]}`}
        >
          {FACTURA_PAYMENT_STATUSES.map((statusOption) => (
            <option key={statusOption} value={statusOption}>
              {FACTURA_PAYMENT_STATUS_LABELS[statusOption]}
            </option>
          ))}
        </select>
        <ChevronDown
          className={`pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 ${
            value === "pagada"
              ? "text-emerald-800"
              : value === "pendiente"
                ? "text-red-800"
                : "text-amber-900"
          }`}
          aria-hidden
        />
      </div>
      {error ? (
        <p className="mt-1 text-[10px] leading-tight text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
