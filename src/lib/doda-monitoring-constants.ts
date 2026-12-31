/** SAT status that ends automated monitoring (liberado). */
export const DODA_RESOLVED_SAT_STATUS = "DESADUANAMIENTO LIBRE";

/** SAT status that ends monitoring after notifying (reconocimiento). */
export const DODA_RECONOCIMIENTO_SAT_STATUS = "RECONOCIMIENTO ADUANERO";

export const MAX_DODAS_PER_CRON_RUN = 5;

export const MONITORING_STOPPED_REASON = {
  liberadoSat: "liberado_sat",
  reconocimientoSat: "reconocimiento_sat",
  canceladoManual: "cancelado_manual",
} as const;

export type MonitoringStoppedReason =
  (typeof MONITORING_STOPPED_REASON)[keyof typeof MONITORING_STOPPED_REASON];

/** Client auto-check + cron alignment (~every 20s). */
export const DODA_CRON_INTERVAL_MS = 20 * 1000;

/** Backoff before auto-retrying after a SAT connection/timeout error (2 min). */
export const DODA_CONNECTION_ERROR_BACKOFF_MS = 2 * 60 * 1000;

const SAT_CONNECTION_ERROR_MESSAGE_PATTERN =
  /ERR_CONNECTION_TIMED_OUT|ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_NAME_NOT_RESOLVED|ERR_ADDRESS_UNREACHABLE|ERR_INTERNET_DISCONNECTED|ERR_EMPTY_RESPONSE|ERR_NETWORK_CHANGED|TIMED_OUT|Sin conexión con el SAT|SAT con fallas|SAT tardó en responder|Esperando 2 min|No se pudo conectar al (?:validador del )?SAT|El portal del SAT está (?:caído|presentando fallas)|Tiempo de espera agotado/i;

/** True when a stored lookup_error indicates a SAT connection or timeout failure. */
export function isSatConnectionErrorMessage(
  message: string | null | undefined,
): boolean {
  if (!message?.trim()) {
    return false;
  }
  return SAT_CONNECTION_ERROR_MESSAGE_PATTERN.test(message);
}

/** Lowercase + strip accents for SAT status matching. */
export function foldSatStatusText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function isDodaResolvedSatStatus(status: string | null | undefined): boolean {
  if (!status?.trim()) {
    return false;
  }
  return foldSatStatusText(status).includes(
    foldSatStatusText(DODA_RESOLVED_SAT_STATUS),
  );
}

export function isDodaReconocimientoSatStatus(
  status: string | null | undefined,
): boolean {
  if (!status?.trim()) {
    return false;
  }
  return foldSatStatusText(status).includes(
    foldSatStatusText(DODA_RECONOCIMIENTO_SAT_STATUS),
  );
}

/** True when SAT status should leave the monitoring queue. */
export function isDodaTerminalSatStatus(
  status: string | null | undefined,
): boolean {
  return (
    isDodaResolvedSatStatus(status) || isDodaReconocimientoSatStatus(status)
  );
}

/** Maps free-form SAT text to a canonical status when recognized. */
export function canonicalizeDodaSatStatus(
  raw: string | null | undefined,
): string | null {
  if (!raw?.trim()) {
    return null;
  }
  const folded = foldSatStatusText(raw);
  if (folded.includes(foldSatStatusText(DODA_RESOLVED_SAT_STATUS))) {
    return DODA_RESOLVED_SAT_STATUS;
  }
  if (folded.includes(foldSatStatusText(DODA_RECONOCIMIENTO_SAT_STATUS))) {
    return DODA_RECONOCIMIENTO_SAT_STATUS;
  }
  const starred = raw.match(/\*\*\*(.+?)\*\*\*/);
  if (starred?.[1]?.trim()) {
    const inner = starred[1].trim();
    const innerFolded = foldSatStatusText(inner);
    if (innerFolded.includes(foldSatStatusText(DODA_RESOLVED_SAT_STATUS))) {
      return DODA_RESOLVED_SAT_STATUS;
    }
    if (
      innerFolded.includes(foldSatStatusText(DODA_RECONOCIMIENTO_SAT_STATUS))
    ) {
      return DODA_RECONOCIMIENTO_SAT_STATUS;
    }
    return inner;
  }
  return raw.trim();
}

export function satStatusesEqual(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const ca = canonicalizeDodaSatStatus(a);
  const cb = canonicalizeDodaSatStatus(b);
  if (!ca && !cb) {
    return true;
  }
  if (!ca || !cb) {
    return false;
  }
  return foldSatStatusText(ca) === foldSatStatusText(cb);
}
