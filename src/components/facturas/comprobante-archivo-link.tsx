import { isComprobantePhotoUrl } from "@/lib/comprobante-pago-file";

type ComprobanteArchivoLinkProps = {
  href: string;
  current?: boolean;
};

export function ComprobanteArchivoLink({
  href,
  current = false,
}: ComprobanteArchivoLinkProps) {
  const photo = isComprobantePhotoUrl(href);
  const label = photo
    ? current
      ? "Ver foto actual"
      : "Ver foto"
    : current
      ? "Ver PDF actual"
      : "Ver PDF";

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 font-medium text-[#227DE8] underline-offset-2 hover:underline"
    >
      <span aria-hidden>{photo ? "📷" : "📄"}</span>
      {label}
    </a>
  );
}
