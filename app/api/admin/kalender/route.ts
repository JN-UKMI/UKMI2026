import { NextRequest } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { logAdminActivity } from "@/lib/admin-log";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  canManageKalenderItem,
  isPuasaSunnahType,
  isSuperAdmin,
  resolveTargetBidangForWrite,
} from "@/lib/admin-roles";
import {
  KalenderEventCreateSchema,
  KalenderEventUpdateSchema,
  KalenderEventDeleteSchema,
} from "@/lib/schemas";
import {
  apiOk,
  apiForbidden,
  apiBadRequest,
  apiNotFound,
  apiServerError,
} from "@/lib/api-response";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/kalender - List all kalender events from Supabase
 */
export async function GET() {
  const authResult = await requireAdminPermission("kalender");
  if (!authResult.ok) return authResult.response;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return apiOk("Supabase belum terhubung.", []);
  }

  try {
    const { data, error } = await supabase
      .from("kalender_events")
      .select("*")
      .order("date", { ascending: true });

    if (error) {
      console.error("[admin/kalender GET]", error.message);
      return apiServerError("Gagal mengambil data kalender.");
    }

    return apiOk("Data kalender berhasil diambil.", data || []);
  } catch (err: any) {
    console.error("[admin/kalender GET]", err?.message);
    return apiServerError("Terjadi kesalahan internal.");
  }
}

/**
 * POST /api/admin/kalender - Add new event to Kalender UKMI
 */
export async function POST(req: NextRequest) {
  const authResult = await requireAdminPermission("kalender");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return apiServerError("Supabase database belum dikonfigurasi.");
  }

  try {
    const body = await req.json();
    const parsed = KalenderEventCreateSchema.safeParse(body);

    if (!parsed.success) {
      return apiBadRequest(
        parsed.error.issues?.[0]?.message || "Format agenda tidak valid."
      );
    }

    if (!isSuperAdmin(admin.roles) && isPuasaSunnahType(parsed.data.type)) {
      return apiForbidden(
        "Akses ditolak: Hanya Super Admin yang dapat menambahkan agenda Puasa Sunnah."
      );
    }

    const bidangCheck = resolveTargetBidangForWrite(
      admin.roles,
      parsed.data.bidang
    );
    if (!bidangCheck.ok) {
      return apiForbidden(bidangCheck.message);
    }

    const { data, error } = await supabase
      .from("kalender_events")
      .insert({
        title: parsed.data.title.trim(),
        date: parsed.data.date,
        time: parsed.data.time?.trim() || null,
        location: parsed.data.location?.trim() || null,
        type: parsed.data.type,
        bidang: bidangCheck.bidang,
        description: parsed.data.description?.trim() || null,
      })
      .select()
      .single();

    if (error) {
      console.error("[admin/kalender POST]", error.message);
      return apiServerError("Gagal menambahkan agenda.");
    }

    await logAdminActivity({
      admin_email: admin.email || "unknown",
      admin_name: admin.name || null,
      action: "create_kalender",
      target_type: "kalender_event",
      target_id: data?.id || null,
      target_name: data?.title || null,
      details: `Tanggal: ${data?.date ?? "-"}`,
    });

    return apiOk("Agenda kalender berhasil ditambahkan.", data);
  } catch (err: any) {
    console.error("[admin/kalender POST]", err?.message);
    return apiServerError("Terjadi kesalahan internal.");
  }
}

/**
 * PUT /api/admin/kalender - Update existing event in Kalender UKMI
 */
export async function PUT(req: NextRequest) {
  const authResult = await requireAdminPermission("kalender");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return apiServerError("Supabase database belum dikonfigurasi.");
  }

  try {
    const body = await req.json();
    const parsed = KalenderEventUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return apiBadRequest(
        parsed.error.issues?.[0]?.message || "Format agenda tidak valid."
      );
    }

    if (!isSuperAdmin(admin.roles) && isPuasaSunnahType(parsed.data.type)) {
      return apiForbidden(
        "Akses ditolak: Hanya Super Admin yang dapat mengelola agenda Puasa Sunnah."
      );
    }

    const { data: existing, error: fetchError } = await supabase
      .from("kalender_events")
      .select("id, bidang, type")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (fetchError) {
      console.error("[admin/kalender PUT fetch]", fetchError.message);
      return apiServerError("Gagal memeriksa kepemilikan agenda.");
    }

    if (!existing) {
      return apiNotFound("Agenda kalender tidak ditemukan.");
    }

    if (!isSuperAdmin(admin.roles) && isPuasaSunnahType(existing.type)) {
      return apiForbidden(
        "Akses ditolak: Hanya Super Admin yang dapat mengelola agenda Puasa Sunnah."
      );
    }

    if (!canManageKalenderItem(admin.roles, existing.bidang, existing.type)) {
      return apiForbidden(
        "Akses ditolak: Anda hanya dapat mengubah agenda milik bidang Anda sendiri."
      );
    }

    const bidangCheck = resolveTargetBidangForWrite(
      admin.roles,
      parsed.data.bidang
    );
    if (!bidangCheck.ok) {
      return apiForbidden(bidangCheck.message);
    }

    const { data, error } = await supabase
      .from("kalender_events")
      .update({
        title: parsed.data.title.trim(),
        date: parsed.data.date,
        time: parsed.data.time?.trim() || null,
        location: parsed.data.location?.trim() || null,
        type: parsed.data.type,
        bidang: bidangCheck.bidang,
        description: parsed.data.description?.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.id)
      .select()
      .single();

    if (error) {
      console.error("[admin/kalender PUT]", error.message);
      return apiServerError("Gagal memperbarui agenda.");
    }

    await logAdminActivity({
      admin_email: admin.email || "unknown",
      admin_name: admin.name || null,
      action: "update_kalender",
      target_type: "kalender_event",
      target_id: data?.id || null,
      target_name: data?.title || null,
      details: `Tanggal: ${data?.date ?? "-"}`,
    });

    return apiOk("Agenda kalender berhasil diperbarui.", data);
  } catch (err: any) {
    console.error("[admin/kalender PUT]", err?.message);
    return apiServerError("Terjadi kesalahan internal.");
  }
}

/**
 * DELETE /api/admin/kalender - Delete event from Kalender UKMI
 */
export async function DELETE(req: NextRequest) {
  const authResult = await requireAdminPermission("kalender");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return apiServerError("Supabase database belum dikonfigurasi.");
  }

  try {
    const body = await req.json();
    const parsed = KalenderEventDeleteSchema.safeParse(body);

    if (!parsed.success) {
      return apiBadRequest("ID agenda tidak valid.");
    }

    const { data: existing, error: fetchError } = await supabase
      .from("kalender_events")
      .select("id, bidang, type")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (fetchError) {
      console.error("[admin/kalender DELETE fetch]", fetchError.message);
      return apiServerError("Gagal memeriksa kepemilikan agenda.");
    }

    if (!existing) {
      return apiNotFound("Agenda kalender tidak ditemukan.");
    }

    if (!isSuperAdmin(admin.roles) && isPuasaSunnahType(existing.type)) {
      return apiForbidden(
        "Akses ditolak: Hanya Super Admin yang dapat menghapus agenda Puasa Sunnah."
      );
    }

    if (!canManageKalenderItem(admin.roles, existing.bidang, existing.type)) {
      return apiForbidden(
        "Akses ditolak: Anda hanya dapat menghapus agenda milik bidang Anda sendiri."
      );
    }

    const { error } = await supabase
      .from("kalender_events")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      console.error("[admin/kalender DELETE]", error.message);
      return apiServerError("Gagal menghapus agenda.");
    }

    await logAdminActivity({
      admin_email: admin.email || "unknown",
      admin_name: admin.name || null,
      action: "delete_kalender",
      target_type: "kalender_event",
      target_id: parsed.data.id,
    });

    return apiOk("Agenda kalender berhasil dihapus.", null);
  } catch (err: any) {
    console.error("[admin/kalender DELETE]", err?.message);
    return apiServerError("Terjadi kesalahan internal.");
  }
}
