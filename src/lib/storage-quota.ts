/**
 * Límite de almacenamiento del bucket CRM (GB).
 * Ajusta con NEXT_PUBLIC_STORAGE_LIMIT_GB si el cupo en Supabase cambia.
 */
export function getStorageLimitGb(): number {
  const raw = process.env.NEXT_PUBLIC_STORAGE_LIMIT_GB?.trim();
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return 100;
}

export function getStorageLimitMb(): number {
  return getStorageLimitGb() * 1024;
}

export function formatStorageMb(mb: number): string {
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  if (mb >= 1) {
    return `${mb.toFixed(2)} MB`;
  }
  return `${(mb * 1024).toFixed(0)} KB`;
}

export function formatStorageLimitLabel(limitMb: number): string {
  if (limitMb >= 1024 && limitMb % 1024 === 0) {
    return `${limitMb / 1024} GB`;
  }
  return formatStorageMb(limitMb);
}
