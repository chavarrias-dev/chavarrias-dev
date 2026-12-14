import { isZipUrl } from "@/lib/archive-file";
import {
  pedimentoArchiveDownloadNameFromUrl,
  pedimentoArchiveKindFromFilename,
} from "@/lib/pedimento-archive";

type ArchiveFileLinkProps = {
  href: string;
  current?: boolean;
  /** When true, labels the ZIP as photos from the expediente. */
  photos?: boolean;
  /** Nombre original del archivo, cuando hay varias partes. */
  label?: string;
  className?: string;
};

function linkLabel(
  href: string,
  current: boolean,
  photos: boolean,
): { label: string; emoji: string; download?: string } {
  const path = href.split("?")[0]?.split("#")[0] ?? href;
  const pedimentoKind = pedimentoArchiveKindFromFilename(path);

  if (pedimentoKind === "rar") {
    return {
      label: current ? "Descargar RAR actual" : "Descargar RAR",
      emoji: "📦",
      download: pedimentoArchiveDownloadNameFromUrl(href),
    };
  }
  if (pedimentoKind === "zip" || isZipUrl(href)) {
    if (photos) {
      return {
        label: current ? "Descargar fotos actuales" : "Ver fotos",
        emoji: "📷",
        download: pedimentoArchiveDownloadNameFromUrl(href),
      };
    }
    return {
      label: current ? "Descargar ZIP actual" : "Descargar ZIP",
      emoji: "🗜️",
      download: pedimentoArchiveDownloadNameFromUrl(href),
    };
  }
  if (path.toLowerCase().endsWith(".docx") || path.toLowerCase().endsWith(".doc")) {
    return {
      label: current ? "Descargar Word actual" : "Ver Word",
      emoji: "📝",
      download: pedimentoArchiveDownloadNameFromUrl(href),
    };
  }
  if (path.toLowerCase().endsWith(".xlsx") || path.toLowerCase().endsWith(".xls")) {
    return {
      label: current ? "Descargar Excel actual" : "Ver Excel",
      emoji: "📊",
      download: pedimentoArchiveDownloadNameFromUrl(href),
    };
  }
  return {
    label: current ? "Ver PDF actual" : "Ver PDF",
    emoji: "📄",
  };
}

export function ArchiveFileLink({
  href,
  current = false,
  photos = false,
  label,
  className = "inline-flex items-center gap-1.5 font-medium text-[#227DE8] underline-offset-2 hover:underline",
}: ArchiveFileLinkProps) {
  const meta = linkLabel(href, current, photos);
  const text = label?.trim() || meta.label;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      download={meta.download}
      title={text}
    >
      <span aria-hidden>{meta.emoji}</span>
      <span className={label ? "truncate" : undefined}>{text}</span>
    </a>
  );
}
