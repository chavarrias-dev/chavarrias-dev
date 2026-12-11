"use client";

import { useState } from "react";
import { ComprobantePreviewModal } from "@/components/facturas/comprobante-preview";
import { isComprobantePhotoUrl } from "@/lib/comprobante-pago-file";

type ComprobanteArchivoLinkProps = {
  href: string;
  current?: boolean;
};

export function ComprobanteArchivoLink({
  href,
  current = false,
}: ComprobanteArchivoLinkProps) {
  const [open, setOpen] = useState(false);
  const photo = isComprobantePhotoUrl(href);
  const label = photo
    ? current
      ? "Ver foto actual"
      : "Ver foto"
    : current
      ? "Ver PDF actual"
      : "Ver PDF";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 font-medium text-[#227DE8] underline-offset-2 hover:underline"
      >
        <span aria-hidden>{photo ? "📷" : "📄"}</span>
        {label}
      </button>
      <ComprobantePreviewModal
        url={href}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
