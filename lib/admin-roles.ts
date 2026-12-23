/**
 * Role-Based Access Control (RBAC) for /admin panel and /api/admin/* endpoints.
 *
 * Pure module (no Node/DB/server-only imports) so it can be shared across:
 * - NextAuth callbacks & server API routes (`lib/auth.ts`, `app/api/admin/*`)
 * - Edge/Next proxy (`proxy.ts`)
 * - Client admin UI (`app/admin/page.tsx`, `components/admin/*`)
 */

export const ADMIN_ROLES = [
  "Admin",
  "Ketua Umum",
  "PHT",
  "Sekretaris Umum",
  "Bendahara Umum",
  "Bidang Syiar",
  "Bidang Internal",
  "Bidang Eksternal",
  "Bidang Media",
  "Bidang Kemuslimahan",
] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export const SUPER_ADMIN_ROLES: readonly AdminRole[] = [
  "Admin",
  "Ketua Umum",
  "PHT",
] as const;

export const ADMIN_TABS = [
  "moderasi",
  "terbit",
  "kegiatan",
  "media",
  "wejangan",
  "kalender",
  "admins",
  "titipan",
  "shortlinks",
  "qr",
  "logs",
] as const;

export type AdminTab = (typeof ADMIN_TABS)[number];

export const ADMIN_TAB_LABELS: Record<AdminTab, string> = {
  moderasi: "Antrean Draf",
  terbit: "Artikel Terbit",
  kegiatan: "Event Terdekat",
  media: "Media Space",
  wejangan: "Wejangan Grafis",
  kalender: "Kalender UKMI",
  admins: "Kelola Admin",
  titipan: "Titipan Semangat",
  shortlinks: "Shortlink",
  qr: "QR Generator",
  logs: "Log Aktivitas",
};

export const SHARED_ADMIN_TABS: readonly AdminTab[] = [
  "kegiatan",
  "kalender",
  "shortlinks",
  "qr",
] as const;

export const ROLE_TABS: Record<AdminRole, readonly AdminTab[]> = {
  Admin: ADMIN_TABS,
  "Ketua Umum": ADMIN_TABS,
  PHT: ADMIN_TABS,
  "Bidang Syiar": ["moderasi", "terbit", ...SHARED_ADMIN_TABS],
  "Bidang Media": ["media", "wejangan", ...SHARED_ADMIN_TABS],
  "Sekretaris Umum": SHARED_ADMIN_TABS,
  "Bendahara Umum": SHARED_ADMIN_TABS,
  "Bidang Internal": SHARED_ADMIN_TABS,
  "Bidang Eksternal": SHARED_ADMIN_TABS,
  "Bidang Kemuslimahan": SHARED_ADMIN_TABS,
};

export const BIDANG_OPTIONS = [
  { code: "Ketum", label: "Ketua Umum" },
  { code: "Sekum", label: "Sekretaris Umum" },
  { code: "Bendum", label: "Bendahara Umum" },
  { code: "Syiar", label: "Bidang Syiar" },
  { code: "Internal", label: "Bidang Internal" },
  { code: "Eksternal", label: "Bidang Eksternal" },
  { code: "Media", label: "Bidang Media" },
  { code: "Kemus", label: "Bidang Kemuslimahan" },
] as const;

export type BidangCode = (typeof BIDANG_OPTIONS)[number]["code"];

const ROLE_TO_BIDANG: Partial<Record<AdminRole, BidangCode>> = {
  "Ketua Umum": "Ketum",
  "Sekretaris Umum": "Sekum",
  "Bendahara Umum": "Bendum",
  "Bidang Syiar": "Syiar",
  "Bidang Internal": "Internal",
  "Bidang Eksternal": "Eksternal",
  "Bidang Media": "Media",
  "Bidang Kemuslimahan": "Kemus",
};

const ROLE_LOOKUP = new Map<string, AdminRole>(
  ADMIN_ROLES.map((role) => [role.toLowerCase(), role])
);

const SUPER_ADMIN_SET = new Set<AdminRole>(SUPER_ADMIN_ROLES);

const BIDANG_LOOKUP: Record<string, BidangCode> = {
  ketum: "Ketum",
  "ketua umum": "Ketum",
  sekum: "Sekum",
  "sekretaris umum": "Sekum",
  sekretaris: "Sekum",
  bendum: "Bendum",
  "bendahara umum": "Bendum",
  bendahara: "Bendum",
  syiar: "Syiar",
  "bidang syiar": "Syiar",
  internal: "Internal",
  "bidang internal": "Internal",
  eksternal: "Eksternal",
  "bidang eksternal": "Eksternal",
  media: "Media",
  "bidang media": "Media",
  kemus: "Kemus",
  kemuslimahan: "Kemus",
  "bidang kemuslimahan": "Kemus",
};

/**
 * Normalizes a list of roles into canonical order without duplicates.
 */
export function normalizeAdminRoles(roles: readonly AdminRole[]): AdminRole[] {
  const set = new Set<AdminRole>(roles);
  return ADMIN_ROLES.filter((role) => set.has(role));
}

/**
 * Serializes canonical roles to the `admin_emails.name` column format.
 */
export function serializeAdminRoles(roles: readonly AdminRole[]): string {
  return normalizeAdminRoles(roles).join(", ");
}

/**
 * Parses `admin_emails.name` (comma-separated) into canonical AdminRole[].
 *
 * - When `isEnv` is true, `"Admin"` is always included so `.env` ADMIN_EMAILS
 *   can never lose Super Admin access.
 * - When `raw` is empty/null and `fallbackToAdminIfEmpty` is true (legacy DB
 *   rows created before role enforcement), defaults to `["Admin"]`.
 * - Non-empty unrecognized strings fail closed (ignored, never escalated to Admin).
 */
export function parseAdminRoles(
  raw?: string | null,
  options?: { isEnv?: boolean; fallbackToAdminIfEmpty?: boolean }
): AdminRole[] {
  const found = new Set<AdminRole>();

  if (options?.isEnv) {
    found.add("Admin");
  }

  const trimmed = typeof raw === "string" ? raw.trim() : "";

  if (!trimmed) {
    if (options?.fallbackToAdminIfEmpty && !options?.isEnv) {
      found.add("Admin");
    }
    return ADMIN_ROLES.filter((role) => found.has(role));
  }

  for (const part of trimmed.split(",")) {
    const token = part.trim().toLowerCase();
    if (!token) continue;
    const matched = ROLE_LOOKUP.get(token);
    if (matched) {
      found.add(matched);
    }
  }

  return ADMIN_ROLES.filter((role) => found.has(role));
}

/**
 * Strict parser for admin write payloads (POST/PUT /api/admin/admins).
 * Rejects unknown/unrecognized role tokens rather than silently dropping them.
 */
export function parseStrictAdminRoles(
  input: string | readonly string[] | null | undefined
): { roles: AdminRole[]; invalid: string[] } {
  const tokens: string[] = Array.isArray(input)
    ? input.map((v) => String(v).trim()).filter(Boolean)
    : typeof input === "string"
      ? input
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean)
      : [];

  const found = new Set<AdminRole>();
  const invalid: string[] = [];

  for (const token of tokens) {
    const matched = ROLE_LOOKUP.get(token.toLowerCase());
    if (matched) {
      found.add(matched);
    } else {
      invalid.push(token);
    }
  }

  return {
    roles: ADMIN_ROLES.filter((role) => found.has(role)),
    invalid,
  };
}

export function isSuperAdmin(roles?: readonly AdminRole[] | null): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.some((role) => SUPER_ADMIN_SET.has(role));
}

/**
 * Returns the union of all tabs accessible by the given roles, in canonical order.
 */
export function getAllowedTabs(roles?: readonly AdminRole[] | null): AdminTab[] {
  if (!roles || roles.length === 0) return [];
  const allowed = new Set<AdminTab>();
  for (const role of roles) {
    const tabs = ROLE_TABS[role];
    if (!tabs) continue;
    for (const tab of tabs) {
      allowed.add(tab);
    }
  }
  return ADMIN_TABS.filter((tab) => allowed.has(tab));
}

export function canAccessTab(
  roles: readonly AdminRole[] | null | undefined,
  tab: AdminTab
): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.some((role) => ROLE_TABS[role]?.includes(tab) ?? false);
}

/**
 * Article editor (/admin/artikel/[id]/edit & /api/admin/articles/manage) is
 * accessible to Super Admin and Bidang Syiar (same roles with moderasi/terbit).
 */
export function canAccessArticleEditor(
  roles?: readonly AdminRole[] | null
): boolean {
  return canAccessTab(roles, "terbit") || canAccessTab(roles, "moderasi");
}

/**
 * Normalizes a bidang string (code or full role name) to one of the 8 canonical BidangCodes.
 * Returns null for empty or unrecognized strings (treated as legacy/unowned).
 */
export function normalizeBidangCode(raw?: string | null): BidangCode | null {
  if (typeof raw !== "string") return null;
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return BIDANG_LOOKUP[key] ?? null;
}

export function getBidangLabel(code?: string | null): string {
  const normalized = normalizeBidangCode(code);
  if (!normalized) return code?.trim() || "Umum / Legacy";
  const found = BIDANG_OPTIONS.find((opt) => opt.code === normalized);
  return found ? found.label : normalized;
}

/**
 * Returns the canonical bidang codes directly owned by the user's roles.
 */
export function getOwnedBidangs(roles?: readonly AdminRole[] | null): BidangCode[] {
  if (!roles || roles.length === 0) return [];
  const set = new Set<BidangCode>();
  for (const role of roles) {
    const code = ROLE_TO_BIDANG[role];
    if (code) set.add(code);
  }
  return BIDANG_OPTIONS.map((o) => o.code).filter((code) => set.has(code));
}

/**
 * Returns selectable bidang options for Kalender UKMI & Event Terdekat forms.
 * - Super Admin: all 8 bidangs.
 * - Non-Super-Admin: only bidangs mapped to their assigned roles.
 */
export function getSelectableBidangOptions(
  roles?: readonly AdminRole[] | null
): readonly (typeof BIDANG_OPTIONS)[number][] {
  if (isSuperAdmin(roles)) return BIDANG_OPTIONS;
  const owned = new Set(getOwnedBidangs(roles));
  return BIDANG_OPTIONS.filter((opt) => owned.has(opt.code));
}

/**
 * Checks whether an admin with `roles` can edit/delete a Kalender UKMI or Event Terdekat item.
 *
 * - Super Admin (Admin, Ketua Umum, PHT): always allowed, including legacy items (no bidang).
 * - Non-Super-Admin: only allowed when item has a valid bidang matching one of their owned bidangs.
 * - Legacy items (null/empty/unrecognized bidang): Super Admin only.
 */
export function canManageBidangItem(
  roles: readonly AdminRole[] | null | undefined,
  itemBidang?: string | null
): boolean {
  if (isSuperAdmin(roles)) return true;
  const normalized = normalizeBidangCode(itemBidang);
  if (!normalized) return false;
  return getOwnedBidangs(roles).includes(normalized);
}

export function isPuasaSunnahType(itemType?: string | null): boolean {
  return (
    typeof itemType === "string" &&
    itemType.trim().toLowerCase() === "puasa sunnah"
  );
}

/**
 * Checks whether an admin with `roles` can edit/delete a Kalender UKMI entry.
 *
 * - Super Admin (Admin, Ketua Umum, PHT): always allowed, including Puasa Sunnah & legacy items.
 * - Non-Super-Admin: never allowed for `type === "Puasa Sunnah"` (even if `bidang` matches),
 *   and otherwise allowed only for items belonging to one of their owned bidangs.
 */
export function canManageKalenderItem(
  roles: readonly AdminRole[] | null | undefined,
  itemBidang?: string | null,
  itemType?: string | null
): boolean {
  if (isSuperAdmin(roles)) return true;
  if (isPuasaSunnahType(itemType)) return false;
  return canManageBidangItem(roles, itemBidang);
}

/**
 * Resolves and validates the target `bidang` field for create/update operations
 * on Kalender UKMI and Event Terdekat.
 */
export function resolveTargetBidangForWrite(
  roles: readonly AdminRole[] | null | undefined,
  requestedBidang?: string | null
):
  | { ok: true; bidang: string | null }
  | { ok: false; message: string } {
  const raw = typeof requestedBidang === "string" ? requestedBidang.trim() : "";

  if (isSuperAdmin(roles)) {
    if (!raw) return { ok: true, bidang: null };
    const normalized = normalizeBidangCode(raw);
    return { ok: true, bidang: normalized ?? raw };
  }

  const owned = getOwnedBidangs(roles);
  if (owned.length === 0) {
    return {
      ok: false,
      message: "Role Anda tidak memiliki bidang yang dapat mengelola item ini.",
    };
  }

  if (!raw) {
    if (owned.length === 1) {
      return { ok: true, bidang: owned[0] };
    }
    return {
      ok: false,
      message: "Silakan pilih salah satu bidang Anda terlebih dahulu.",
    };
  }

  const normalized = normalizeBidangCode(raw);
  if (!normalized || !owned.includes(normalized)) {
    return {
      ok: false,
      message: "Anda hanya dapat membuat atau mengubah data untuk bidang Anda sendiri.",
    };
  }

  return { ok: true, bidang: normalized };
}

/**
 * Checks whether an admin can edit/delete a shortlink.
 *
 * - Super Admin (Admin, Ketua Umum, PHT): always allowed, including legacy items (no created_by).
 * - Non-Super-Admin: only allowed when `created_by` matches their own account email.
 * - Legacy items (null/empty created_by): Super Admin only.
 */
export function canManageShortlink(
  roles: readonly AdminRole[] | null | undefined,
  userEmail: string | null | undefined,
  createdBy?: string | null
): boolean {
  if (isSuperAdmin(roles)) return true;
  const normUser = typeof userEmail === "string" ? userEmail.trim().toLowerCase() : "";
  const normOwner = typeof createdBy === "string" ? createdBy.trim().toLowerCase() : "";
  if (!normUser || !normOwner) return false;
  return normUser === normOwner;
}
