import { NextRequest } from "next/server";
import { requireAdminPermission, getEnvAdminEmails } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { logAdminActivity } from "@/lib/admin-log";
import {
  isSuperAdmin,
  normalizeAdminRoles,
  parseAdminRoles,
  parseStrictAdminRoles,
  serializeAdminRoles,
  type AdminRole,
} from "@/lib/admin-roles";
import {
  AdminEmailCreateSchema,
  AdminEmailUpdateSchema,
  AdminEmailDeleteSchema,
} from "@/lib/schemas";
import {
  apiOk,
  apiBadRequest,
  apiNotFound,
  apiServerError,
} from "@/lib/api-response";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/admins - List all authorized admin emails (Deduplicated)
 */
export async function GET() {
  const authResult = await requireAdminPermission("admins");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  const supabase = getSupabaseAdmin();
  const envEmails = getEnvAdminEmails().map((e) => e.toLowerCase());

  let dbAdmins: any[] = [];
  if (supabase) {
    const { data, error } = await supabase
      .from("admin_emails")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && Array.isArray(data)) {
      dbAdmins = data;
    }
  }

  // Deduplicate by email map
  const adminMap = new Map<
    string,
    {
      id: string;
      email: string;
      role: string;
      roles: AdminRole[];
      isEnv: boolean;
      isDb: boolean;
      dbId: string | null;
      created_at: string | null;
    }
  >();

  // 1. Process DB Admins
  for (const item of dbAdmins) {
    const normEmail = item.email?.trim().toLowerCase() || "";
    if (!normEmail) continue;
    const isEnvEmail = envEmails.includes(normEmail);
    const roles = parseAdminRoles(item.name, {
      isEnv: isEnvEmail,
      fallbackToAdminIfEmpty: true,
    });
    adminMap.set(normEmail, {
      id: item.id,
      email: item.email,
      role: serializeAdminRoles(roles) || (item.name?.trim() ?? ""),
      roles,
      isEnv: isEnvEmail,
      isDb: true,
      dbId: item.id,
      created_at: item.created_at,
    });
  }

  // 2. Process ENV Admins (add if not already in DB)
  for (const email of envEmails) {
    const normEmail = email.toLowerCase();
    if (!adminMap.has(normEmail)) {
      adminMap.set(normEmail, {
        id: `env-${normEmail}`,
        email: normEmail,
        role: "Admin",
        roles: ["Admin"],
        isEnv: true,
        isDb: false,
        dbId: null,
        created_at: null,
      });
    }
  }

  const unifiedAdmins = Array.from(adminMap.values());

  return apiOk("Daftar admin berhasil diambil.", {
    admins: unifiedAdmins,
    currentAdminEmail: admin.email,
  });
}

/**
 * POST /api/admin/admins - Add new admin email allowlist
 */
export async function POST(req: NextRequest) {
  const authResult = await requireAdminPermission("admins");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return apiServerError("Supabase database belum dikonfigurasi.");
  }

  try {
    const body = await req.json();
    const parsed = AdminEmailCreateSchema.safeParse(body);

    if (!parsed.success) {
      return apiBadRequest(
        parsed.error.issues?.[0]?.message || "Format input tidak valid."
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const envEmails = getEnvAdminEmails();
    const roleInput = parsed.data.roles ?? parsed.data.name;
    const { roles: parsedRoles, invalid } = parseStrictAdminRoles(roleInput);

    if (invalid.length > 0) {
      return apiBadRequest(`Role tidak dikenal: ${invalid.join(", ")}`);
    }

    const finalRoles = envEmails.includes(email)
      ? normalizeAdminRoles([...parsedRoles, "Admin"])
      : parsedRoles;

    if (finalRoles.length === 0) {
      return apiBadRequest("Pilih minimal satu role yang valid.");
    }

    const currentAdminEmail = admin.email.trim().toLowerCase();
    const isCurrentAdminEnv = envEmails.includes(currentAdminEmail);
    if (email === currentAdminEmail && !isCurrentAdminEnv && !isSuperAdmin(finalRoles)) {
      return apiBadRequest(
        "Anda tidak dapat mencabut akses Super Admin dari akun Anda sendiri."
      );
    }

    const serializedRoles = serializeAdminRoles(finalRoles);

    const { data, error } = await supabase
      .from("admin_emails")
      .upsert(
        {
          email,
          name: serializedRoles,
          added_by: admin.email || null,
        },
        { onConflict: "email" }
      )
      .select()
      .single();

    if (error) {
      console.error("[admin/admins POST]", error.message);
      return apiServerError("Gagal menambahkan admin.");
    }

    // Log activity
    await logAdminActivity({
      admin_email: admin.email || "unknown",
      admin_name: admin.name || null,
      action: "add_admin",
      target_type: "admin",
      target_id: data?.id || null,
      target_name: email,
      details: `Role: ${serializedRoles}`,
    });

    return apiOk("Admin berhasil ditambahkan.", data);
  } catch (err: any) {
    console.error("[admin/admins POST]", err?.message);
    return apiServerError("Terjadi kesalahan internal.");
  }
}

/**
 * PUT /api/admin/admins - Update admin role / email
 */
export async function PUT(req: NextRequest) {
  const authResult = await requireAdminPermission("admins");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return apiServerError("Supabase database belum dikonfigurasi.");
  }

  try {
    const body = await req.json();
    const parsed = AdminEmailUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return apiBadRequest(
        parsed.error.issues?.[0]?.message || "Format input tidak valid."
      );
    }

    const { id, email, name, roles: rolesInput } = parsed.data;
    const normEmail = email.trim().toLowerCase();
    const envEmails = getEnvAdminEmails();
    const { roles: parsedRoles, invalid } = parseStrictAdminRoles(
      rolesInput ?? name
    );

    if (invalid.length > 0) {
      return apiBadRequest(`Role tidak dikenal: ${invalid.join(", ")}`);
    }

    const isEnvEmail = envEmails.includes(normEmail);
    const finalRoles = isEnvEmail
      ? normalizeAdminRoles([...parsedRoles, "Admin"])
      : parsedRoles;

    if (finalRoles.length === 0) {
      return apiBadRequest("Pilih minimal satu role yang valid.");
    }

    const cleanRole = serializeAdminRoles(finalRoles);
    const currentAdminEmail = admin.email.trim().toLowerCase();
    const isCurrentAdminEnv = envEmails.includes(currentAdminEmail);

    if (id.startsWith("env-")) {
      const targetEnvEmail = id.slice(4).trim().toLowerCase();
      if (!targetEnvEmail || targetEnvEmail !== normEmail) {
        return apiBadRequest(
          "Alamat email akun admin sistem (.env) tidak dapat diubah."
        );
      }

      // Env admin being modified in DB: upsert record
      const { data, error } = await supabase
        .from("admin_emails")
        .upsert(
          {
            email: normEmail,
            name: cleanRole,
            added_by: admin.email || null,
          },
          { onConflict: "email" }
        )
        .select()
        .single();

      if (error) {
        console.error("[admin/admins PUT]", error.message);
        return apiServerError("Gagal memperbarui admin.");
      }

      await logAdminActivity({
        admin_email: admin.email || "unknown",
        admin_name: admin.name || null,
        action: "update_admin",
        target_type: "admin",
        target_id: data?.id || id,
        target_name: normEmail,
        details: `Role: ${cleanRole}`,
      });

      return apiOk("Data admin berhasil diperbarui.", data);
    }

    // Fetch existing target row to enforce env-email immutability & self-edit guards
    const { data: existingTarget, error: targetFetchError } = await supabase
      .from("admin_emails")
      .select("email")
      .eq("id", id)
      .maybeSingle();

    if (targetFetchError) {
      console.error("[admin/admins PUT fetch]", targetFetchError.message);
      return apiServerError("Gagal memeriksa data admin.");
    }

    if (!existingTarget) {
      return apiNotFound("Data admin tidak ditemukan.");
    }

    const existingEmail = existingTarget.email?.trim().toLowerCase() || "";
    if (envEmails.includes(existingEmail) && normEmail !== existingEmail) {
      return apiBadRequest(
        "Alamat email akun admin sistem (.env) tidak dapat diubah."
      );
    }

    const isEditingSelf =
      existingEmail === currentAdminEmail || normEmail === currentAdminEmail;

    if (isEditingSelf && !isCurrentAdminEnv) {
      if (normEmail !== currentAdminEmail) {
        return apiBadRequest(
          "Anda tidak dapat mengubah alamat email akun yang sedang Anda gunakan."
        );
      }
      if (!isSuperAdmin(finalRoles)) {
        return apiBadRequest(
          "Anda tidak dapat mencabut akses Super Admin dari akun Anda sendiri."
        );
      }
    }

    const { data, error } = await supabase
      .from("admin_emails")
      .update({
        email: normEmail,
        name: cleanRole,
      })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("[admin/admins PUT]", error.message);
      return apiServerError("Gagal memperbarui admin.");
    }

    // Log activity
    await logAdminActivity({
      admin_email: admin.email || "unknown",
      admin_name: admin.name || null,
      action: "update_admin",
      target_type: "admin",
      target_id: id,
      target_name: normEmail,
      details: `Role: ${cleanRole}`,
    });

    return apiOk("Data admin berhasil diperbarui.", data);
  } catch (err: any) {
    console.error("[admin/admins PUT]", err?.message);
    return apiServerError("Terjadi kesalahan internal.");
  }
}

/**
 * DELETE /api/admin/admins - Remove admin email
 */
export async function DELETE(req: NextRequest) {
  const authResult = await requireAdminPermission("admins");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return apiServerError("Supabase database belum dikonfigurasi.");
  }

  try {
    const body = await req.json();
    const parsed = AdminEmailDeleteSchema.safeParse(body);

    if (!parsed.success) {
      return apiBadRequest("ID admin tidak valid.");
    }

    if (parsed.data.id.startsWith("env-")) {
      return apiBadRequest(
        "Akun admin yang dikonfigurasi melalui sistem environment (.env) tidak dapat dihapus dari panel web."
      );
    }

    // Fetch target admin to prevent deleting self
    const { data: targetAdmin } = await supabase
      .from("admin_emails")
      .select("email")
      .eq("id", parsed.data.id)
      .single();

    if (
      targetAdmin &&
      targetAdmin.email?.trim().toLowerCase() === admin.email?.trim().toLowerCase()
    ) {
      return apiBadRequest("Anda tidak dapat menghapus akun email Anda sendiri.");
    }

    const { error } = await supabase
      .from("admin_emails")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      console.error("[admin/admins DELETE]", error.message);
      return apiServerError("Gagal menghapus admin.");
    }

    // Log activity
    await logAdminActivity({
      admin_email: admin.email || "unknown",
      admin_name: admin.name || null,
      action: "delete_admin",
      target_type: "admin",
      target_id: parsed.data.id,
      target_name: targetAdmin?.email || null,
    });

    return apiOk("Akses admin berhasil dicabut.");
  } catch (err: any) {
    console.error("[admin/admins DELETE]", err?.message);
    return apiServerError("Terjadi kesalahan internal.");
  }
}
