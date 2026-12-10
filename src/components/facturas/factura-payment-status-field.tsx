import {
  DEFAULT_FACTURA_PAYMENT_STATUS,
  FACTURA_PAYMENT_STATUSES,
  FACTURA_PAYMENT_STATUS_LABELS,
  type FacturaPaymentStatus,
} from "@/lib/factura-payment-status";

type FacturaPaymentStatusFieldProps = {
  id?: string;
  name?: string;
  defaultValue?: FacturaPaymentStatus | string | null;
  className?: string;
  required?: boolean;
};

export function FacturaPaymentStatusField({
  id = "estado_pago",
  name = "estado_pago",
  defaultValue = DEFAULT_FACTURA_PAYMENT_STATUS,
  className,
  required = true,
}: FacturaPaymentStatusFieldProps) {
  const selected =
    typeof defaultValue === "string" && defaultValue.trim()
      ? defaultValue.trim()
      : DEFAULT_FACTURA_PAYMENT_STATUS;

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-sm font-medium text-slate-700"
      >
        Estado de pago {required ? <span className="text-red-600">*</span> : null}
      </label>
      <select
        id={id}
        name={name}
        required={required}
        defaultValue={selected}
        className={
          className ??
          "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 shadow-none outline-none transition-all duration-200 focus:border-[#227DE8] focus:ring-2 focus:ring-[#227DE8]/20"
        }
      >
        {FACTURA_PAYMENT_STATUSES.map((status) => (
          <option key={status} value={status}>
            {FACTURA_PAYMENT_STATUS_LABELS[status]}
          </option>
        ))}
      </select>
      <p className="mt-1.5 text-xs text-slate-500">
        Pagada (verde), pendiente (rojo) o por pagar (amarillo). El cliente lo
        verá en su listado de facturas.
      </p>
    </div>
  );
}
