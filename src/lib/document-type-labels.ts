import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DOCUMENT_TYPES,
  type DocumentType,
} from "@/lib/documents-config";

export type DocumentTypeLabelsMap = Record<DocumentType, string>;

type DocumentTypeLabelRow = {
  document_type: string;
  display_name: string;
};

export function defaultDocumentTypeLabels(): DocumentTypeLabelsMap {
  return Object.fromEntries(
    DOCUMENT_TYPES.map((type) => [type, type]),
  ) as DocumentTypeLabelsMap;
}

export function isDocumentTypeLabelsTableMissing(error: {
  code?: string;
  message?: string;
}): boolean {
  const message = error.message?.toLowerCase() ?? "";
  return (
    error.code === "PGRST205" ||
    message.includes("document_type_labels") ||
    message.includes("schema cache")
  );
}

export function resolveDocumentTypeLabel(
  documentType: string,
  labels?: Partial<Record<string, string>> | null,
): string {
  const override = labels?.[documentType]?.trim();
  if (override) return override;
  return documentType;
}

export async function getDocumentTypeLabels(
  supabase: SupabaseClient,
): Promise<DocumentTypeLabelsMap> {
  const labels = defaultDocumentTypeLabels();

  const { data, error } = await supabase
    .from("document_type_labels")
    .select("document_type, display_name");

  if (error) {
    if (isDocumentTypeLabelsTableMissing(error)) {
      return labels;
    }
    console.error("document_type_labels load failed:", error.message);
    return labels;
  }

  for (const row of (data ?? []) as DocumentTypeLabelRow[]) {
    if (!DOCUMENT_TYPES.includes(row.document_type as DocumentType)) {
      continue;
    }
    const name = row.display_name?.trim();
    if (name) {
      labels[row.document_type as DocumentType] = name;
    }
  }

  return labels;
}
