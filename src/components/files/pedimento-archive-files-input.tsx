"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, X } from "lucide-react";
import {
  CRM_ATTACHMENT_HELP_HINT,
  PEDIMENTO_MAX_ARCHIVE_FILES,
  validatePedimentoArchiveFile,
  verifyPedimentoArchiveFileMagic,
} from "@/lib/pedimento-archive";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { uploadCrmAttachmentFromBrowser } from "@/lib/upload-archive-client";

const inputClass =
  "block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-[#227DE8]/10 file:px-4 file:py-2 file:text-sm file:font-medium file:text-[#227DE8] transition-all duration-200 file:transition-colors hover:file:bg-[#227DE8]/20";

const PEDIMENTO_ACCEPT =
  ".pdf,.zip,.rar,application/pdf,application/zip,application/x-zip-compressed,application/vnd.rar,application/x-rar-compressed,application/x-rar";

export type PedimentoExistingFile = {
  id: string;
  archivoUrl: string;
  nombre: string;
};

type UploadedItem = {
  id: string;
  fileName: string;
  publicUrl: string;
  uploading: boolean;
  progress: number;
  error: string | null;
};

type PedimentoArchiveFilesInputProps = {
  id: string;
  existing?: PedimentoExistingFile[];
};

export function PedimentoArchiveFilesInput({
  id,
  existing = [],
}: PedimentoArchiveFilesInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [kept, setKept] = useState(existing);
  const [items, setItems] = useState<UploadedItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const uploadingRef = useRef(false);

  const uploadingCount = items.filter((item) => item.uploading).length;
  const hasItemError = items.some((item) => item.error);
  const blockReasonRef = useRef<string | null>(null);
  blockReasonRef.current =
    uploadingCount > 0
      ? "Espera a que terminen de subirse todos los archivos."
      : hasItemError
        ? "Quita los archivos que no se pudieron subir antes de guardar."
        : null;
  uploadingRef.current = blockReasonRef.current != null;
  const readyCount =
    kept.length + items.filter((item) => item.publicUrl && !item.error && !item.uploading).length;

  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;

    const onSubmit = (event: Event) => {
      if (!uploadingRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      setFormError(blockReasonRef.current);
    };

    form.addEventListener("submit", onSubmit, true);
    return () => form.removeEventListener("submit", onSubmit, true);
  }, []);

  async function uploadOne(file: File) {
    const validated = validatePedimentoArchiveFile(file);
    if (!validated.ok) {
      setFormError(validated.error);
      return false;
    }
    const magic = await verifyPedimentoArchiveFileMagic(file, validated.kind);
    if (!magic.ok) {
      setFormError(magic.error);
      return false;
    }

    const itemId = crypto.randomUUID();
    setItems((prev) => [
      ...prev,
      {
        id: itemId,
        fileName: file.name,
        publicUrl: "",
        uploading: true,
        progress: 0,
        error: null,
      },
    ]);

    try {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setItems((prev) => prev.filter((item) => item.id !== itemId));
        setFormError("Sesión no válida. Vuelve a iniciar sesión.");
        return false;
      }

      const objectPath = `pedimentos/${user.id}/${crypto.randomUUID()}.${validated.kind}`;
      const result = await uploadCrmAttachmentFromBrowser(file, objectPath, (percent) => {
        setItems((prev) =>
          prev.map((item) =>
            item.id === itemId ? { ...item, progress: percent } : item,
          ),
        );
      });

      if (!result.ok) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === itemId
              ? { ...item, uploading: false, error: result.error }
              : item,
          ),
        );
        setFormError(result.error);
        return false;
      }

      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                uploading: false,
                progress: 100,
                publicUrl: result.url,
                error: null,
              }
            : item,
        ),
      );
      return true;
    } catch {
      setItems((prev) => prev.filter((item) => item.id !== itemId));
      setFormError("No se pudo subir el archivo.");
      return false;
    }
  }

  async function onFilesPicked(fileList: FileList | null) {
    if (!fileList?.length) return;
    const files = [...fileList];
    if (inputRef.current) inputRef.current.value = "";

    const occupied =
      kept.length +
      items.filter((item) => item.uploading || (item.publicUrl && !item.error)).length;
    const slotsLeft = PEDIMENTO_MAX_ARCHIVE_FILES - occupied;
    if (slotsLeft <= 0) {
      setFormError(`Máximo ${PEDIMENTO_MAX_ARCHIVE_FILES} archivos por pedimento.`);
      return;
    }

    const batch = files.slice(0, slotsLeft);
    if (files.length > slotsLeft) {
      setFormError(
        `Solo se agregaron ${slotsLeft} archivo(s). Máximo ${PEDIMENTO_MAX_ARCHIVE_FILES}.`,
      );
    } else {
      setFormError(null);
    }

    for (const file of batch) {
      const ok = await uploadOne(file);
      if (!ok) break;
    }
  }

  const readyItems = items.filter((item) => !item.uploading && item.publicUrl && !item.error);

  return (
    <div>
      <input type="hidden" name="archivos_pedimento" value="1" />
      {kept.map((file) => (
        <input key={file.id} type="hidden" name="archivo_conservar_id" value={file.id} />
      ))}
      {readyItems.map((item) => (
        <span key={item.id}>
          <input type="hidden" name="archivo_public_url" value={item.publicUrl} />
          <input type="hidden" name="archivo_nombre" value={item.fileName} />
        </span>
      ))}

      {kept.length > 0 ? (
        <ul className="mb-3 space-y-2">
          {kept.map((file) => (
            <li
              key={file.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5"
            >
              <p className="min-w-0 truncate text-sm font-medium text-slate-800" title={file.nombre}>
                {file.nombre || "Archivo actual"}
              </p>
              <button
                type="button"
                onClick={() => {
                  setKept((current) => current.filter((item) => item.id !== file.id));
                  setFormError(null);
                }}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/80 hover:text-slate-800"
                aria-label={`Quitar ${file.nombre || "archivo"}`}
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <input
        ref={inputRef}
        id={id}
        type="file"
        multiple
        accept={PEDIMENTO_ACCEPT}
        className={inputClass}
        onChange={(event) => {
          void onFilesPicked(event.target.files);
        }}
      />
      <p className="mt-1.5 text-xs text-slate-500">
        Hasta {PEDIMENTO_MAX_ARCHIVE_FILES} archivos por pedimento. {CRM_ATTACHMENT_HELP_HINT}{" "}
        Si va en partes, sube cada PDF, ZIP o RAR por separado.{" "}
        <span className="font-medium text-slate-600">
          ({readyCount}/{PEDIMENTO_MAX_ARCHIVE_FILES})
        </span>
      </p>

      {items.length > 0 ? (
        <ul className="mt-3 space-y-2" aria-live="polite">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">{item.fileName}</p>
                  {item.uploading ? (
                    <p className="mt-0.5 text-xs text-slate-600">Subiendo… {item.progress}%</p>
                  ) : item.error ? (
                    <p className="mt-0.5 text-xs text-red-700">{item.error}</p>
                  ) : (
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-emerald-800">
                      <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                      Listo para guardar
                    </p>
                  )}
                </div>
                {!item.uploading ? (
                  <button
                    type="button"
                    onClick={() => {
                      setItems((prev) => prev.filter((current) => current.id !== item.id));
                      setFormError(null);
                    }}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/80 hover:text-slate-800"
                    aria-label={`Quitar ${item.fileName}`}
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                ) : (
                  <Loader2 className="size-4 shrink-0 animate-spin text-[#227DE8]" aria-hidden />
                )}
              </div>
              {item.uploading ? (
                <div
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={item.progress}
                >
                  <div
                    className="h-full rounded-full bg-[#227DE8] transition-[width] duration-300"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {formError ? (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {formError}
        </p>
      ) : null}
    </div>
  );
}
