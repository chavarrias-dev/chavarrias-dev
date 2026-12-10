"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, Settings, X } from "lucide-react";
import { DocumentStatusBadge } from "@/components/documents/document-status-badge";
import { ArchiveFileLink } from "@/components/files/archive-file-link";
import {
  documentAcceptsPhotoUpload,
  expedienteFileAcceptAttr,
  expedienteUploadButtonLabel,
  prepareExpedienteUploadFile,
} from "@/lib/expediente-upload";
import { uploadExpedienteFileFromBrowser } from "@/lib/upload-archive-client";
import {
  ConfigureDocumentModal,
  type ConfigureModalDocument,
} from "@/components/documents/configure-document-modal";
import {
  clearTemplateOpenedAfterUpload,
  ExpedienteTemplateSteps,
  TemplateReminderBanner,
} from "@/components/documents/expediente-template-steps";
import {
  documentStoragePath,
  type DocumentStatus,
  type DocumentType,
} from "@/lib/documents-config";
import { documentHasExpedienteTemplate } from "@/lib/expediente-templates";
import { DASHBOARD_TABLE_SCROLL_CLASS } from "@/lib/dashboard-layout";
import {
  quickUploadClientDocument,
  updateDocumentTypeDisplayName,
} from "../../../app/dashboard/clients/[id]/documents/actions";

export type ClientDocumentRowData = {
  id?: string;
  documentType: DocumentType;
  displayName: string;
  archivoUrl: string | null;
  fechaVencimiento: string | null;
  fechaSubida: string | null;
  sinVencimiento: boolean;
  validoManualmente: boolean;
  status: DocumentStatus;
  notas: string | null;
};

type ClientDocumentsSectionProps = {
  clientId: string;
  isStaff: boolean;
  isAdmin?: boolean;
  documents: ClientDocumentRowData[];
  allowClientUpload?: boolean;
  sectionTitle?: string;
  prominent?: boolean;
  embedded?: boolean;
  hideSectionTitle?: boolean;
};

function formatShortDate(value: string | null): string {
  if (!value) return "—";
  const d = value.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return new Date(`${d}T12:00:00`).toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  return new Date(value).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function ClientDocumentsSection({
  clientId,
  isStaff,
  isAdmin = false,
  documents,
  allowClientUpload = false,
  sectionTitle = "Documentos",
  prominent = false,
  embedded = false,
  hideSectionTitle = false,
}: ClientDocumentsSectionProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [configureOpen, setConfigureOpen] = useState(false);
  const [configureDocument, setConfigureDocument] =
    useState<ConfigureModalDocument | null>(null);
  const [pendingUploadType, setPendingUploadType] =
    useState<DocumentType | null>(null);
  const [uploadingType, setUploadingType] = useState<DocumentType | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [labelOverrides, setLabelOverrides] = useState<
    Partial<Record<DocumentType, string>>
  >({});
  const [editingType, setEditingType] = useState<DocumentType | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [, startUploadTransition] = useTransition();
  const [isRenaming, startRenameTransition] = useTransition();

  useEffect(() => {
    if (!successMessage) {
      return;
    }

    const timer = window.setTimeout(() => {
      setSuccessMessage(null);
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [successMessage]);

  useEffect(() => {
    if (!errorMessage) {
      return;
    }

    const timer = window.setTimeout(() => {
      setErrorMessage(null);
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [errorMessage]);

  const openConfigureModal = (row: ClientDocumentRowData) => {
    setConfigureDocument({
      documentType: row.documentType,
      displayName: resolveDisplayName(row),
      archivoUrl: row.archivoUrl,
      fechaVencimiento: row.fechaVencimiento,
      fechaSubida: row.fechaSubida,
      sinVencimiento: row.sinVencimiento,
      validoManualmente: row.validoManualmente,
      notas: row.notas,
    });
    setConfigureOpen(true);
  };

  function resolveDisplayName(row: ClientDocumentRowData): string {
    return labelOverrides[row.documentType]?.trim() || row.displayName;
  }

  function startRename(row: ClientDocumentRowData) {
    setEditingType(row.documentType);
    setEditingValue(resolveDisplayName(row));
    setErrorMessage(null);
  }

  function cancelRename() {
    setEditingType(null);
    setEditingValue("");
  }

  function saveRename(documentType: DocumentType) {
    const nextName = editingValue.trim();
    if (!nextName) {
      setErrorMessage("El nombre visible no puede quedar vacío");
      return;
    }

    startRenameTransition(async () => {
      const formData = new FormData();
      formData.append("documentType", documentType);
      formData.append("displayName", nextName);
      const result = await updateDocumentTypeDisplayName(formData);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setLabelOverrides((current) => ({
        ...current,
        [documentType]: result.displayName,
      }));
      setEditingType(null);
      setEditingValue("");
      setSuccessMessage(
        `Nombre visible actualizado a "${result.displayName}".`,
      );
      router.refresh();
    });
  }

  const handleSubirClick = (documentType: DocumentType) => {
    setPendingUploadType(documentType);
    const input = fileInputRef.current;
    if (input) {
      const isPhotos = documentAcceptsPhotoUpload(documentType);
      input.multiple = isPhotos;
      input.accept = expedienteFileAcceptAttr(documentType);
      input.click();
    }
  };

  const handleQuickFileChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const documentType = pendingUploadType;
    const files = event.target.files ? [...event.target.files] : [];
    event.target.value = "";

    if (!files.length || !documentType) {
      return;
    }

    setUploadingType(documentType);
    setErrorMessage(null);

    startUploadTransition(async () => {
      const prepared = await prepareExpedienteUploadFile(files, documentType);
      if (!prepared.ok) {
        setUploadingType(null);
        setPendingUploadType(null);
        setErrorMessage(prepared.error);
        return;
      }

      const uploaded = await uploadExpedienteFileFromBrowser(
        prepared.file,
        documentStoragePath(clientId, documentType, prepared.kind),
        prepared.kind,
      );
      if (!uploaded.ok) {
        setUploadingType(null);
        setPendingUploadType(null);
        setErrorMessage(uploaded.error);
        return;
      }

      const formData = new FormData();
      formData.append("clientId", clientId);
      formData.append("documentType", documentType);
      formData.append("archivo_public_url", uploaded.url);
      const result = await quickUploadClientDocument(formData);
      setUploadingType(null);
      setPendingUploadType(null);

      if (result.ok) {
        const label =
          labelOverrides[documentType]?.trim() ||
          documents.find((row) => row.documentType === documentType)
            ?.displayName ||
          documentType;
        clearTemplateOpenedAfterUpload(clientId, documentType);
        const isPhotos = documentAcceptsPhotoUpload(documentType);
        setSuccessMessage(
          isPhotos
            ? `Fotos de "${label}" guardadas en el expediente.`
            : `Archivo de "${label}" subido correctamente.`,
        );
        router.refresh();
      } else {
        setErrorMessage(result.error);
      }
    });
  };

  const sectionShell =
    "overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm";

  const pendingCount = documents.filter((row) => row.status === "pendiente").length;
  const showActions = isStaff || allowClientUpload;

  return (
    <section
      className={`font-poppins ${embedded ? "" : "mb-10"} ${prominent ? "scroll-mt-24" : ""}`}
      id={prominent ? "mi-expediente" : undefined}
    >
      {prominent ? (
        <div className="mb-4 rounded-2xl border border-[#227DE8]/25 bg-gradient-to-br from-[#227DE8]/8 via-white to-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-xl font-medium tracking-tight text-slate-900">
                {sectionTitle}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Sube y consulta los documentos requeridos para operar con
                Chavarrias.
              </p>
            </div>
            {pendingCount > 0 ? (
              <span className="inline-flex shrink-0 items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 ring-1 ring-inset ring-amber-200/70">
                {pendingCount} pendiente{pendingCount === 1 ? "" : "s"}
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200/70">
                Al día
              </span>
            )}
          </div>
        </div>
      ) : hideSectionTitle ? null : (
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-medium tracking-tight text-slate-900">
            {sectionTitle}
          </h2>
        </div>
      )}

      {successMessage ? (
        <div
          className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          role="status"
        >
          {successMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          className="animate-error-in mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          role="alert"
        >
          {errorMessage}
        </div>
      ) : null}

      {!isStaff && allowClientUpload ? (
        <TemplateReminderBanner
          clientId={clientId}
          items={documents.map((row) => ({
            documentType: row.documentType,
            displayName: resolveDisplayName(row),
            status: row.status,
            archivoUrl: row.archivoUrl,
          }))}
        />
      ) : null}

      <div className={sectionShell}>
        <div className={DASHBOARD_TABLE_SCROLL_CLASS}>
          <table className="w-full min-w-[720px] text-left text-sm sm:min-w-[920px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80">
                <th className="px-4 py-3 font-medium text-slate-700">
                  Documento
                </th>
                <th className="px-4 py-3 font-medium text-slate-700">
                  Estado
                </th>
                <th className="px-4 py-3 font-medium text-slate-700">
                  Vencimiento
                </th>
                <th className="px-4 py-3 font-medium text-slate-700">
                  Subida
                </th>
                <th className="px-4 py-3 font-medium text-slate-700">Archivo</th>
                {showActions ? (
                  <th className="px-4 py-3 font-medium text-slate-700">
                    Acciones
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {documents.map((row) => {
                const isUploading = uploadingType === row.documentType;
                const displayName = resolveDisplayName(row);
                const isEditing = editingType === row.documentType;

                return (
                  <tr
                    key={row.documentType}
                    className="border-b border-slate-100 table-row-interactive last:border-0 hover:bg-slate-50/60"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {isEditing ? (
                        <div className="flex max-w-md flex-col gap-2 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            value={editingValue}
                            onChange={(event) =>
                              setEditingValue(event.target.value)
                            }
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                saveRename(row.documentType);
                              }
                              if (event.key === "Escape") {
                                event.preventDefault();
                                cancelRename();
                              }
                            }}
                            disabled={isRenaming}
                            maxLength={120}
                            autoFocus
                            aria-label="Nombre visible del documento"
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#227DE8] focus:ring-2 focus:ring-[#227DE8]/20"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => saveRename(row.documentType)}
                              disabled={isRenaming}
                              className="inline-flex size-8 items-center justify-center rounded-lg bg-[#227DE8] text-white transition hover:bg-[#1a6ed4] disabled:opacity-60"
                              aria-label="Guardar nombre"
                            >
                              <Check className="size-3.5" aria-hidden />
                            </button>
                            <button
                              type="button"
                              onClick={cancelRename}
                              disabled={isRenaming}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
                              aria-label="Cancelar"
                            >
                              <X className="size-3.5" aria-hidden />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-start gap-2">
                            <span>{displayName}</span>
                            {isAdmin ? (
                              <button
                                type="button"
                                onClick={() => startRename(row)}
                                className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-[#227DE8]"
                                aria-label={`Editar nombre de ${displayName}`}
                                title="Editar nombre visible"
                              >
                                <Pencil className="size-3.5" aria-hidden />
                              </button>
                            ) : null}
                          </div>
                          {!isStaff &&
                          allowClientUpload &&
                          documentHasExpedienteTemplate(row.documentType) ? (
                            <ExpedienteTemplateSteps
                              clientId={clientId}
                              documentType={row.documentType}
                              displayName={displayName}
                              isPendingUpload={
                                row.status === "pendiente" && !row.archivoUrl
                              }
                              uploading={isUploading}
                              onUploadClick={() =>
                                handleSubirClick(row.documentType)
                              }
                            />
                          ) : null}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <DocumentStatusBadge status={row.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.sinVencimiento
                        ? "Indefinido"
                        : formatShortDate(row.fechaVencimiento)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.archivoUrl
                        ? formatShortDate(row.fechaSubida)
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      {row.archivoUrl ? (
                        <ArchiveFileLink
                          href={row.archivoUrl}
                          photos={documentAcceptsPhotoUpload(row.documentType)}
                        />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    {showActions ? (
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSubirClick(row.documentType)}
                            disabled={isUploading}
                            className="inline-flex h-8 items-center justify-center rounded-lg border border-[#227DE8] bg-white px-2.5 text-xs font-medium text-[#227DE8] transition hover:bg-[#227DE8]/5 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {expedienteUploadButtonLabel(
                              row.documentType,
                              isUploading,
                            )}
                          </button>
                          {isStaff ? (
                            <button
                              type="button"
                              onClick={() => openConfigureModal(row)}
                              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                            >
                              <Settings className="size-3.5 shrink-0" aria-hidden />
                              Configurar
                            </button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showActions ? (
        <>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleQuickFileChange}
          />
          {isStaff ? (
            <ConfigureDocumentModal
              clientId={clientId}
              open={configureOpen}
              document={configureDocument}
              onClose={() => {
                setConfigureOpen(false);
                setConfigureDocument(null);
              }}
              onSuccess={setSuccessMessage}
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}
