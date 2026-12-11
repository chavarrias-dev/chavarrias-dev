"use client";

import { X } from "lucide-react";
import { ModalShell } from "@/components/ui/modal-shell";
import { isComprobantePhotoUrl } from "@/lib/comprobante-pago-file";

function isHeicUrl(url: string): boolean {
  const path = url.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  return path.endsWith(".heic") || path.endsWith(".heif");
}

export function ComprobantePreview({
  url,
  compact = false,
}: {
  url: string;
  compact?: boolean;
}) {
  const photo = isComprobantePhotoUrl(url);
  const heic = isHeicUrl(url);
  const frameClass = compact
    ? "h-72 w-full rounded-lg border border-slate-200 bg-white"
    : "h-[min(70vh,760px)] w-full rounded-lg border border-slate-200 bg-white";
  const imageClass = compact
    ? "mx-auto max-h-72 w-auto max-w-full rounded-lg border border-slate-200 bg-slate-50 object-contain"
    : "mx-auto max-h-[min(70vh,760px)] w-auto max-w-full rounded-lg border border-slate-200 bg-slate-50 object-contain";

  return (
    <div className="flex min-h-0 flex-col gap-3">
      {heic ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-600">
          Este formato de foto no se puede ver aquí. Descárgala para abrirla.
        </p>
      ) : photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Comprobante de pago" className={imageClass} />
      ) : (
        <iframe src={url} title="Comprobante de pago" className={frameClass} />
      )}
      <div className="flex flex-wrap gap-3">
        <a
          href={url}
          download
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-[#227DE8] px-4 text-sm font-medium text-white shadow-sm hover:bg-[#1a6ed4]"
        >
          Descargar
        </a>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Abrir en otra pestaña
        </a>
      </div>
    </div>
  );
}

type ComprobantePreviewModalProps = {
  url: string | null;
  open: boolean;
  onClose: () => void;
};

export function ComprobantePreviewModal({
  url,
  open,
  onClose,
}: ComprobantePreviewModalProps) {
  return (
    <ModalShell
      open={open && Boolean(url)}
      onClose={onClose}
      overlayClassName="bg-slate-900/50 backdrop-blur-[1px]"
      panelClassName="font-poppins flex max-h-[min(94vh,920px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <h2 className="text-lg font-medium text-slate-900">Comprobante de pago</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          aria-label="Cerrar"
        >
          <X className="size-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {url ? <ComprobantePreview url={url} /> : null}
      </div>
    </ModalShell>
  );
}

