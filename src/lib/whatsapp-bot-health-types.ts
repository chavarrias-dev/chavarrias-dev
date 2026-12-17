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
};
