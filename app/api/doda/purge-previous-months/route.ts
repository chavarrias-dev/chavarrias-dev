import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logActivity } from "@/lib/activity-log";
import {
  previewDodaPreviousMonthsPurge,
  purgeDodaPreviousMonths,
} from "@/lib/doda-purge";
import { getUserRole } from "@/lib/supabase/profile-role";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

function jsonError(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

async function requireAdmin(): Promise<
  | { ok: true; supabase: SupabaseClient; user: User }
  | { ok: false; response: NextResponse }
> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, response: jsonError("No autorizado", 401) };
  }

  const role = await getUserRole(supabase, user.id);
  if (role !== "admin") {
    return {
      ok: false,
      response: jsonError(
        "Solo administradores pueden borrar DODAs de meses pasados",
        403,
      ),
    };
  }

  return { ok: true, supabase, user };
}

/** Preview: cuántos DODAs de meses pasados se borrarían. */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const admin = createSupabaseAdminClient();
    const preview = await previewDodaPreviousMonthsPurge(admin);
    return NextResponse.json({ ok: true, ...preview });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "No se pudo calcular el borrado";
    console.error("[api/doda/purge-previous-months GET]", error);
    return jsonError(message, 500);
  }
}

/** Borra por completo DODAs creados antes del mes actual (archivos + registros). */
export async function POST() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const admin = createSupabaseAdminClient();
    const result = await purgeDodaPreviousMonths(admin);

    await logActivity(auth.supabase, {
      userId: auth.user.id,
      userEmail: auth.user.email ?? "",
      action: `eliminó ${result.deleted} DODA(s) de meses anteriores a ${result.currentMonthLabel}`,
      entityType: "doda",
      entityId: `purge-previous-months:${result.cutoffIso}`,
      entityName: `DODAs meses pasados (${result.deleted})`,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "No se pudieron borrar los DODAs de meses pasados";
    console.error("[api/doda/purge-previous-months POST]", error);
    return jsonError(message, 500);
  }
}
