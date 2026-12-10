import type { DocumentType } from "@/lib/documents-config";

export type ExpedienteTemplateKind = "docx" | "xlsx";

export type ExpedienteTemplateConfig = {
  documentType: DocumentType;
  templateUrl: string;
  fileName: string;
  kind: ExpedienteTemplateKind;
  steps: [string, string, string];
};

const STORAGE_PREFIX = "expediente-template-opened:";

export const EXPEDIENTE_TEMPLATES: readonly ExpedienteTemplateConfig[] = [
  {
    documentType: "Carta Encomienda",
    templateUrl:
      "https://chsdpusnekhqbzqjlpbb.supabase.co/storage/v1/object/public/crm-documents/Carta%20PATENTE%201754%20MORAL%20.docx",
    fileName: "Carta PATENTE 1754 MORAL.docx",
    kind: "docx",
    steps: [
      "Descarga la plantilla de Carta Encomienda",
      "Complétala o edítala en tu computadora",
      "Súbela de nuevo en este mismo documento",
    ],
  },
  {
    documentType: "T-MEC",
    templateUrl:
      "https://chsdpusnekhqbzqjlpbb.supabase.co/storage/v1/object/public/crm-documents/USMCA%20Certification%20of%20Origin%20-%20EMPTY.xlsx",
    fileName: "USMCA Certification of Origin - EMPTY.xlsx",
    kind: "xlsx",
    steps: [
      "Descarga el formato T-MEC (USMCA)",
      "Llénalo o edítalo en Excel",
      "Súbelo de nuevo en este mismo documento",
    ],
  },
] as const;

export function getExpedienteTemplate(
  documentType: string,
): ExpedienteTemplateConfig | null {
  return (
    EXPEDIENTE_TEMPLATES.find((item) => item.documentType === documentType) ??
    null
  );
}

export function documentHasExpedienteTemplate(documentType: string): boolean {
  return getExpedienteTemplate(documentType) != null;
}

export function expedienteTemplateAcceptAttr(
  kind: ExpedienteTemplateKind,
): string {
  if (kind === "docx") {
    return ".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword";
  }
  return ".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel";
}

function storageKey(clientId: string, documentType: string): string {
  return `${STORAGE_PREFIX}${clientId}:${documentType}`;
}

export function markExpedienteTemplateOpened(
  clientId: string,
  documentType: string,
): void {
  try {
    localStorage.setItem(storageKey(clientId, documentType), "1");
  } catch {
    // ignore
  }
}

export function wasExpedienteTemplateOpened(
  clientId: string,
  documentType: string,
): boolean {
  try {
    return localStorage.getItem(storageKey(clientId, documentType)) === "1";
  } catch {
    return false;
  }
}

export function clearExpedienteTemplateOpened(
  clientId: string,
  documentType: string,
): void {
  try {
    localStorage.removeItem(storageKey(clientId, documentType));
  } catch {
    // ignore
  }
}
