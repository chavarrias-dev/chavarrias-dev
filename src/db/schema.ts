import {
  boolean,
  date,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const profileRoleEnum = pgEnum("profile_role", [
  "cliente",
  "empleado",
  "admin",
]);

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  role: profileRoleEnum("role").default("cliente"),
  createdAt: timestamp("created_at").defaultNow(),
  fullName: text("full_name"),
  avatarUrl: text("avatar_url"),
  notifPushEnabled: boolean("notif_push_enabled").notNull().default(true),
  notifDodaAlert: boolean("notif_doda_alert").notNull().default(true),
  notifDocsAlert: boolean("notif_docs_alert").notNull().default(true),
  notifMessagesAlert: boolean("notif_messages_alert").notNull().default(true),
});

export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone"),
  companyName: text("company_name"),
  tipoRazonSocial: text("tipo_razon_social"),
  puesto: text("puesto"),
  rfc: text("rfc"),
  curp: text("curp"),
  codigoPostal: text("codigo_postal"),
  direccion: text("direccion"),
  fechaInicioOperaciones: text("fecha_inicio_operaciones"),
  notes: text("notes"),
  constanciaUrl: text("constancia_url"),
  googleSpreadsheetId: text("google_spreadsheet_id"),
  googleSpreadsheetUrl: text("google_spreadsheet_url"),
  googleSpreadsheetCreatedAt: timestamp("google_spreadsheet_created_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const facturas = pgTable("facturas", {
  id: uuid("id").primaryKey().defaultRandom(),
  numeroFactura: text("numero_factura").notNull(),
  fecha: date("fecha", { mode: "string" }).notNull(),
  monto: numeric("monto", { precision: 14, scale: 2 }).notNull(),
  clienteId: uuid("cliente_id")
    .notNull()
    .references(() => clients.id),
  /** pagada | pendiente | por_pagar — assigned by staff, visible to client */
  estadoPago: text("estado_pago").notNull().default("por_pagar"),
  archivoUrl: text("archivo_url"),
  notas: text("notas"),
  correosAdicionales: text("correos_adicionales"),
  createdAt: timestamp("created_at").defaultNow(),
});

/** Comprobante de pago (foto o PDF) que cubre una o más facturas. */
export const complementosPago = pgTable("complementos_pago", {
  id: uuid("id").primaryKey().defaultRandom(),
  clienteId: uuid("cliente_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  fechaPago: date("fecha_pago", { mode: "string" }).notNull(),
  archivoUrl: text("archivo_url"),
  createdAt: timestamp("created_at").defaultNow(),
});

/** Una factura queda enlazada a un solo comprobante de pago. */
export const complementoPagoFacturas = pgTable("complemento_pago_facturas", {
  facturaId: uuid("factura_id")
    .primaryKey()
    .references(() => facturas.id, { onDelete: "cascade" }),
  complementoId: uuid("complemento_id")
    .notNull()
    .references(() => complementosPago.id, { onDelete: "cascade" }),
});

export const pedimentos = pgTable("pedimentos", {
  id: uuid("id").primaryKey().defaultRandom(),
  numeroPedimento: text("numero_pedimento").notNull(),
  fecha: date("fecha", { mode: "string" }).notNull(),
  fechaCierre: date("fecha_cierre", { mode: "string" }),
  aduana: text("aduana").notNull(),
  clienteId: uuid("cliente_id").references(() => clients.id),
  archivoUrl: text("archivo_url"),
  notas: text("notas"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const pedimentoArchivos = pgTable("pedimento_archivos", {
  id: uuid("id").primaryKey().defaultRandom(),
  pedimentoId: uuid("pedimento_id")
    .notNull()
    .references(() => pedimentos.id, { onDelete: "cascade" }),
  archivoUrl: text("archivo_url").notNull(),
  nombre: text("nombre").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const activityLogs = pgTable("activity_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id),
  userEmail: text("user_email").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  entityName: text("entity_name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const clientDocuments = pgTable("client_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id),
  documentType: text("document_type").notNull(),
  archivoUrl: text("archivo_url"),
  fechaVencimiento: date("fecha_vencimiento", { mode: "string" }),
  fechaSubida: timestamp("fecha_subida").defaultNow(),
  subidoPor: uuid("subido_por").references(() => profiles.id),
  notas: text("notas"),
  status: text("status").notNull().default("pendiente"),
  validoManualmente: boolean("valido_manualmente").default(true),
  sinVencimiento: boolean("sin_vencimiento").default(false),
  /** fecha_vencimiento for which the 1-week renewal reminder email was already sent */
  recordatorioVencimientoPara: date("recordatorio_vencimiento_para", {
    mode: "string",
  }),
});

export const dodaLookupStatusEnum = pgEnum("doda_lookup_status", [
  "pendiente",
  "consultando",
  "verificado",
  "revision_manual",
]);

export const dodas = pgTable("dodas", {
  id: uuid("id").primaryKey().defaultRandom(),
  clienteId: uuid("cliente_id").references(() => clients.id),
  pedimentoId: uuid("pedimento_id").references(() => pedimentos.id),
  numeroIntegracion: text("numero_integracion"),
  archivoUrl: text("archivo_url"),
  qrValidatorUrl: text("qr_validator_url"),
  satStatus: text("sat_status"),
  satDetails: text("sat_details"),
  tipoPedimento: text("tipo_pedimento"),
  pedimento: text("pedimento"),
  remesasPresentadas: text("remesas_presentadas"),
  clavePedimento: text("clave_pedimento"),
  datosVehiculo: text("datos_vehiculo"),
  cantidadMercancia: text("cantidad_mercancia"),
  lookupStatus: dodaLookupStatusEnum("lookup_status")
    .notNull()
    .default("pendiente"),
  lookupError: text("lookup_error"),
  lookedUpAt: timestamp("looked_up_at"),
  lastCheckedAt: timestamp("last_checked_at"),
  checkCount: integer("check_count").notNull().default(0),
  isMonitored: boolean("is_monitored").notNull().default(false),
  isResolved: boolean("is_resolved").notNull().default(false),
  monitoringStoppedReason: text("monitoring_stopped_reason"),
  monitoringStoppedAt: timestamp("monitoring_stopped_at"),
  lastNotifiedSatStatus: text("last_notified_sat_status"),
  notificationSentAt: timestamp("notification_sent_at"),
  notificationError: text("notification_error"),
  notifyType: text("notify_type"),
  notifyWhatsappNumber: text("notify_whatsapp_number"),
  notifyWhatsappGroupId: text("notify_whatsapp_group_id"),
  whatsappPhone: text("whatsapp_phone"),
  source: text("source"),
  createdBy: uuid("created_by").references(() => profiles.id),
  notas: text("notas"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id),
  type: text("type").notNull(),
  relatedId: text("related_id").notNull(),
  message: text("message").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  senderId: uuid("sender_id")
    .notNull()
    .references(() => profiles.id),
  receiverId: uuid("receiver_id")
    .notNull()
    .references(() => profiles.id),
  content: text("content").notNull(),
  read: boolean("read").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id),
  subscription: jsonb("subscription").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const dodaNotificationConfig = pgTable("doda_notification_config", {
  id: uuid("id").primaryKey().defaultRandom(),
  type: text("type").notNull(),
  whatsappNumber: text("whatsapp_number"),
  whatsappGroupId: text("whatsapp_group_id"),
  createdBy: uuid("created_by").references(() => profiles.id),
  createdAt: timestamp("created_at").defaultNow(),
});

export const whatsappGroups = pgTable("whatsapp_groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  groupId: text("group_id").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const facturaEmailSettings = pgTable("factura_email_settings", {
  id: text("id").primaryKey().default("default"),
  bodyTemplate: text("body_template").notNull(),
  signatureUrl: text("signature_url").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
  updatedBy: uuid("updated_by").references(() => profiles.id),
});

/** Editable display names for expediente document slots (keys stay in DOCUMENT_TYPES). */
export const documentTypeLabels = pgTable("document_type_labels", {
  documentType: text("document_type").primaryKey(),
  displayName: text("display_name").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
  updatedBy: uuid("updated_by").references(() => profiles.id),
});

export const whatsappMessages = pgTable("whatsapp_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  waMessageId: text("wa_message_id").unique(),
  fromNumber: text("from_number").notNull(),
  toNumber: text("to_number").notNull(),
  message: text("message").notNull(),
  direction: text("direction").notNull(),
  status: text("status"),
  clientId: uuid("client_id").references(() => clients.id),
  createdAt: timestamp("created_at").defaultNow(),
});