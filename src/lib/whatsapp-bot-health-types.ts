export type WhatsappBotHealthCheck = {
  id: string;
  label: string;
  status: "ok" | "warn" | "error";
  detail: string;
};

export type WhatsappBotRecentError = {
  id: string;
  numeroIntegracion: string | null;
  error: string;
  at: string | null;
};

export type WhatsappBotHealthReport = {
  checkedAt: string;
  overall: "ok" | "warn" | "error";
  checks: WhatsappBotHealthCheck[];
  recentErrors: WhatsappBotRecentError[];
  monitoredCount: number;
  /** Si el CRM puede avisar a n8n (N8N_WHATSAPP_WEBHOOK_URL). */
  n8nConfigured: boolean;
  evolutionInstance: string | null;
  evolutionState: string | null;
  evolutionConnected: boolean;
};
