import Link from "next/link";

export type ChavarriasBotConnectionStatus =
  | "connected"
  | "disconnected"
  | "unavailable";

type ChavarriasBotStatusCardProps = {
  status: ChavarriasBotConnectionStatus;
};

function statusCopy(status: ChavarriasBotConnectionStatus): {
  label: string;
  detail: string;
  badgeClass: string;
  dotClass: string;
} {
  if (status === "connected") {
    return {
      label: "Conectado",
      detail:
        "El Chavarrias bot está vinculado y puede enviar avisos por WhatsApp.",
      badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
      dotClass: "bg-emerald-500",
    };
  }
  if (status === "disconnected") {
    return {
      label: "Desconectado",
      detail:
        "Hay que volver a vincular WhatsApp. En Configuración puedes escanear el código QR.",
      badgeClass: "bg-amber-50 text-amber-950 border-amber-200",
      dotClass: "bg-amber-500",
    };
  }
  return {
    label: "Sin revisar",
    detail:
      "No se pudo comprobar la conexión ahora. Revisa el estado en Configuración.",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-400",
  };
}

export function ChavarriasBotStatusCard({
  status,
}: ChavarriasBotStatusCardProps) {
  const copy = statusCopy(status);
  const settingsHref =
    status === "disconnected"
      ? "/dashboard/settings?tab=grupos-whatsapp"
      : "/dashboard/settings?tab=notificaciones";

  return (
    <div className="card-hover-lift animate-card-in card-stagger-2 flex flex-col rounded-2xl border border-slate-200 bg-white p-4 font-poppins shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-medium tracking-tight text-slate-900">
            Chavarrias bot
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">Conexión de WhatsApp</p>
        </div>
        <svg
          className="h-7 w-7 shrink-0 text-[#227DE8]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
          aria-hidden
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8.625 9.75a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375m-13.5 3.01c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.076-4.076a1.526 1.526 0 0 1 1.037-.443 48.423 48.423 0 0 0 5.432-.49c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z"
          />
        </svg>
      </div>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <span
          className={`inline-flex w-fit items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold ${copy.badgeClass}`}
        >
          <span className={`size-2 rounded-full ${copy.dotClass}`} aria-hidden />
          {copy.label}
        </span>
        <p className="text-sm leading-relaxed text-slate-600">{copy.detail}</p>
      </div>

      <Link
        href={settingsHref}
        className="mt-4 inline-flex text-xs font-medium text-[#227DE8] transition hover:text-[#1a6ed4]"
      >
        {status === "disconnected" ? "Vincular WhatsApp" : "Ver en Configuración"}
      </Link>
    </div>
  );
}
