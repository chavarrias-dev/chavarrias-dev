import { ArchiveFileLink } from "@/components/files/archive-file-link";
import type { PedimentoArchivoItem } from "@/lib/pedimento-files";

type PedimentoArchivoLinksProps = {
  archivos?: PedimentoArchivoItem[] | null;
  archivoUrl?: string | null;
};

export function PedimentoArchivoLinks({
  archivos,
  archivoUrl,
}: PedimentoArchivoLinksProps) {
  const files =
    archivos && archivos.length > 0
      ? archivos
      : archivoUrl
        ? [{ id: "legacy", archivo_url: archivoUrl, nombre: "" }]
        : [];

  if (files.length === 0) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <div className="flex max-w-[240px] flex-col items-start gap-1">
      {files.map((file) => (
        <ArchiveFileLink
          key={file.id}
          href={file.archivo_url}
          label={file.nombre.trim() || undefined}
          className="inline-flex min-w-0 max-w-full items-center gap-1.5 font-medium text-[#227DE8] underline-offset-2 hover:underline"
        />
      ))}
    </div>
  );
}
