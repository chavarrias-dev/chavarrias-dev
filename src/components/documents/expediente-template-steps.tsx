"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import {
  clearExpedienteTemplateOpened,
  getExpedienteTemplate,
  markExpedienteTemplateOpened,
  wasExpedienteTemplateOpened,
} from "@/lib/expediente-templates";

type ExpedienteTemplateStepsProps = {
  clientId: string;
  documentType: string;
  displayName: string;
  isPendingUpload: boolean;
  onUploadClick: () => void;
  uploading?: boolean;
  /** Staff preview of the client flow (download + steps). */
  staffPreview?: boolean;
};

type TemplateReminderBannerProps = {
  clientId: string;
  items: Array<{
    documentType: string;
    displayName: string;
    status: string;
    archivoUrl: string | null;
  }>;
};

export function TemplateReminderBanner({
  clientId,
  items,
}: TemplateReminderBannerProps) {
  const [labels, setLabels] = useState<string[]>([]);

  useEffect(() => {
    const next = items
      .filter(
        (row) =>
          row.status === "pendiente" &&
          !row.archivoUrl &&
          getExpedienteTemplate(row.documentType) &&
          wasExpedienteTemplateOpened(clientId, row.documentType),
      )
      .map((row) => row.displayName);
    setLabels(next);
  }, [clientId, items]);

  useEffect(() => {
    function refresh() {
      const next = items
        .filter(
          (row) =>
            row.status === "pendiente" &&
            !row.archivoUrl &&
            getExpedienteTemplate(row.documentType) &&
            wasExpedienteTemplateOpened(clientId, row.documentType),
        )
        .map((row) => row.displayName);
      setLabels(next);
    }
    window.addEventListener("expediente-template-opened", refresh);
    return () =>
      window.removeEventListener("expediente-template-opened", refresh);
  }, [clientId, items]);

  if (labels.length === 0) return null;

  return (
    <div
      className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950"
      role="status"
    >
      {labels.length === 1
        ? `Tienes pendiente por subir: ${labels[0]}`
        : `Tienes pendiente por subir: ${labels.join(", ")}`}
    </div>
  );
}

export function ExpedienteTemplateSteps({
  clientId,
  documentType,
  displayName,
  isPendingUpload,
  onUploadClick,
  uploading = false,
  staffPreview = false,
}: ExpedienteTemplateStepsProps) {
  const template = getExpedienteTemplate(documentType);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (staffPreview) return;
    setOpened(wasExpedienteTemplateOpened(clientId, documentType));
  }, [clientId, documentType, staffPreview]);

  if (!template) {
    return null;
  }

  // Client: only while pending. Staff: always show so they know the process.
  if (!staffPreview && !isPendingUpload) {
    return null;
  }

  function markOpened() {
    if (staffPreview) return;
    markExpedienteTemplateOpened(clientId, documentType);
    setOpened(true);
    window.dispatchEvent(new Event("expediente-template-opened"));
  }

  return (
    <div className="mt-2 max-w-md rounded-xl border border-[#227DE8]/20 bg-[#227DE8]/5 px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1a6ed4]">
        {staffPreview
          ? "Proceso del cliente (vista previa)"
          : "Cómo completar este documento"}
      </p>
      {staffPreview ? (
        <p className="mt-1 text-[11px] leading-snug text-slate-500">
          Así lo ve el cliente: descarga la plantilla, la edita y la vuelve a
          subir aquí.
        </p>
      ) : null}
      <ol className="mt-1.5 space-y-1 text-xs text-slate-600">
        {template.steps.map((step, index) => (
          <li key={step} className="flex gap-2">
            <span className="font-semibold text-[#227DE8]">{index + 1}.</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      {!staffPreview && opened ? (
        <p
          className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900"
          role="status"
        >
          Tienes pendiente por subir: {displayName}
        </p>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <a
          href={template.templateUrl}
          download={template.fileName}
          target="_blank"
          rel="noopener noreferrer"
          onClick={markOpened}
          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#227DE8] bg-white px-2.5 text-xs font-medium text-[#227DE8] transition hover:bg-[#227DE8]/5"
        >
          <Download className="size-3.5" aria-hidden />
          {staffPreview ? "Ver / descargar plantilla" : "Descargar plantilla"}
        </a>
        {!staffPreview ? (
          <button
            type="button"
            onClick={onUploadClick}
            disabled={uploading}
            className="inline-flex h-8 items-center justify-center rounded-lg bg-[#227DE8] px-2.5 text-xs font-medium text-white transition hover:bg-[#1a6ed4] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploading ? "Subiendo…" : "Subir documento"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function clearTemplateOpenedAfterUpload(
  clientId: string,
  documentType: string,
) {
  clearExpedienteTemplateOpened(clientId, documentType);
  window.dispatchEvent(new Event("expediente-template-opened"));
}
