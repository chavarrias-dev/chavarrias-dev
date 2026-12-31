import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  sendDodaReconocimientoWhatsAppNotification,
  sendDodaResolvedExternalNotifications,
} from "@/lib/doda-external-notifications";
import {
  isDodaReconocimientoSatStatus,
  isDodaResolvedSatStatus,
  MONITORING_STOPPED_REASON,
} from "@/lib/doda-monitoring-constants";
import { buildSatValidatorUrlFromIntegrationNumber } from "@/lib/doda-sat-details";
import { processDodaSatRecheck } from "@/lib/doda-sat-recheck";
import {
  DODA_RECORD_SELECT,
  type DodaLookupStatus,
  type DodaRecord,
} from "@/lib/doda-types";
import {
  notifyStaffDodaMonitoringComplete,
  notifyStaffDodaReconocimiento,
} from "@/lib/notifications";
import { sendPushNotification } from "@/lib/web-push";

export type PerformDodaRecheckOutcome =
  | {
      ok: true;
      doda: DodaRecord;
      previousStatus: string | null;
      resolved: boolean;
      lookupStatus: DodaLookupStatus;
      lookupError: string | null;
    }
  | { ok: false; status: number; error: string };

/** Re-scrape SAT validator — sin sharp/pdfjs (bundle liviano en Vercel). */
export async function performDodaRecheck(
  supabase: SupabaseClient,
  dodaId: string,
): Promise<PerformDodaRecheckOutcome> {
  const { data: doda, error: fetchError } = await supabase
    .from("dodas")
    .select(DODA_RECORD_SELECT)
    .eq("id", dodaId)
    .maybeSingle();

  if (fetchError) {
    return { ok: false, status: 500, error: fetchError.message };
  }

  if (!doda) {
    return { ok: false, status: 404, error: "DODA no encontrado" };
  }

  const validatorUrl =
    doda.qr_validator_url?.trim() ||
    (doda.numero_integracion?.trim()
      ? buildSatValidatorUrlFromIntegrationNumber(doda.numero_integracion)
      : null);

  if (!validatorUrl) {
    return {
      ok: false,
      status: 400,
      error: "Este DODA no tiene URL del validador SAT.",
    };
  }

  try {
    const previousStatus = doda.sat_status;
    const recheck = await processDodaSatRecheck(validatorUrl);
    const checkedAt = recheck.lookedUpAt;
    const nextCheckCount = (doda.check_count ?? 0) + 1;
    const verified = recheck.lookupStatus === "verificado";
    const resolved =
      verified && isDodaResolvedSatStatus(recheck.satStatus);
    const reconocimiento =
      verified && isDodaReconocimientoSatStatus(recheck.satStatus);
    const monitoringDone = resolved || reconocimiento;

    const { data: updated, error: updateError } = await supabase
      .from("dodas")
      .update({
        qr_validator_url: recheck.validatorUrl ?? validatorUrl,
        last_checked_at: checkedAt,
        looked_up_at: checkedAt,
        check_count: nextCheckCount,
        ...(verified && recheck.satStatus
          ? {
              sat_status: recheck.satStatus,
              sat_details: recheck.satDetails
                ? JSON.stringify(recheck.satDetails)
                : null,
              tipo_pedimento: recheck.pedimentoInfo?.tipoPedimento ?? null,
              pedimento: recheck.pedimentoInfo?.pedimento ?? null,
              remesas_presentadas:
                recheck.pedimentoInfo?.remesasPresentadas ?? null,
              clave_pedimento: recheck.pedimentoInfo?.clavePedimento ?? null,
              datos_vehiculo: recheck.pedimentoInfo?.datosVehiculo ?? null,
              cantidad_mercancia:
                recheck.pedimentoInfo?.cantidadMercancia ?? null,
              numero_integracion:
                recheck.numeroIntegracion ?? doda.numero_integracion,
              lookup_status: "verificado",
              lookup_error: null,
            }
          : {
              lookup_error: recheck.lookupError,
            }),
        ...(monitoringDone
          ? {
              is_monitored: false,
              is_resolved: true,
              monitoring_stopped_reason: resolved
                ? MONITORING_STOPPED_REASON.liberadoSat
                : MONITORING_STOPPED_REASON.reconocimientoSat,
              monitoring_stopped_at: checkedAt,
            }
          : {}),
      })
      .eq("id", dodaId)
      .select(DODA_RECORD_SELECT)
      .single();

    if (updateError || !updated) {
      return {
        ok: false,
        status: 500,
        error: updateError?.message ?? "No se pudo actualizar el DODA",
      };
    }

    const integrationNumber =
      recheck.numeroIntegracion ??
      doda.numero_integracion ??
      dodaId.slice(0, 8);

    if (resolved && recheck.satStatus) {
      await notifyStaffDodaMonitoringComplete(supabase, {
        dodaId,
        numeroIntegracion: recheck.numeroIntegracion ?? doda.numero_integracion,
        satStatus: recheck.satStatus,
      });

      if (doda.created_by) {
        try {
          await sendPushNotification(
            doda.created_by,
            "🟢 DODA LIBERADO",
            `El número ${integrationNumber} ha sido desaduanado`,
            "/dashboard/dodas",
            "notif_doda_alert",
          );
        } catch (pushError) {
          console.error("[doda-recheck] push notification failed", dodaId, pushError);
        }
      }

      try {
        const external = await sendDodaResolvedExternalNotifications(supabase, {
          dodaId,
          clienteId: doda.cliente_id,
          createdBy: doda.created_by,
          integrationNumber,
          previousStatus,
          newStatus: recheck.satStatus!,
          changedAt: checkedAt,
        });

        await supabase
          .from("dodas")
          .update({
            notification_sent_at: external.notification_sent_at,
            notification_error: external.notification_error,
          })
          .eq("id", dodaId);
      } catch (externalError) {
        console.error("[doda-recheck] external notifications failed", dodaId, externalError);
      }
    } else if (reconocimiento && recheck.satStatus) {
      await notifyStaffDodaReconocimiento(supabase, {
        dodaId,
        numeroIntegracion: recheck.numeroIntegracion ?? doda.numero_integracion,
      });

      if (doda.created_by) {
        try {
          await sendPushNotification(
            doda.created_by,
            "🔴 DODA en RECONOCIMIENTO ADUANERO",
            `El número ${integrationNumber} cayó en reconocimiento aduanero`,
            "/dashboard/dodas",
            "notif_doda_alert",
          );
        } catch (pushError) {
          console.error(
            "[doda-recheck] reconocimiento push failed",
            dodaId,
            pushError,
          );
        }
      }

      try {
        const wa = await sendDodaReconocimientoWhatsAppNotification(
          supabase,
          dodaId,
        );
        if (wa.notification_error) {
          await supabase
            .from("dodas")
            .update({ notification_error: wa.notification_error })
            .eq("id", dodaId);
        }
      } catch (waError) {
        console.error(
          "[doda-recheck] reconocimiento whatsapp failed",
          dodaId,
          waError,
        );
      }
    }

    const { data: refreshed } = await supabase
      .from("dodas")
      .select(DODA_RECORD_SELECT)
      .eq("id", dodaId)
      .maybeSingle();

    return {
      ok: true,
      doda: (refreshed ?? updated) as DodaRecord,
      previousStatus,
      resolved: monitoringDone,
      lookupStatus: recheck.lookupStatus,
      lookupError: recheck.lookupError,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Error al consultar SAT";
    console.error("[doda-recheck] performDodaRecheck threw", { dodaId, error });
    return { ok: false, status: 500, error: message };
  }
}
