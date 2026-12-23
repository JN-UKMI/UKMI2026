import { describe, expect, it } from "vitest";
import {
  ADMIN_ROLES,
  ADMIN_TABS,
  SHARED_ADMIN_TABS,
  SUPER_ADMIN_ROLES,
  canAccessArticleEditor,
  canAccessTab,
  canManageBidangItem,
  canManageKalenderItem,
  canManageShortlink,
  getAllowedTabs,
  getOwnedBidangs,
  getSelectableBidangOptions,
  isPuasaSunnahType,
  isSuperAdmin,
  normalizeBidangCode,
  parseAdminRoles,
  parseStrictAdminRoles,
  resolveTargetBidangForWrite,
  serializeAdminRoles,
  type AdminRole,
} from "@/lib/admin-roles";

describe("ADMIN_ROLES & ADMIN_TABS definitions", () => {
  it("defines exactly 10 roles including PHT", () => {
    expect(ADMIN_ROLES).toHaveLength(10);
    expect(ADMIN_ROLES).toEqual([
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
    ]);
  });

  it("defines exactly 11 admin tabs and 4 shared tabs", () => {
    expect(ADMIN_TABS).toHaveLength(11);
    expect(SHARED_ADMIN_TABS).toEqual(["kegiatan", "kalender", "shortlinks", "qr"]);
  });

  it("classifies Admin, Ketua Umum, and PHT as Super Admin", () => {
    expect(SUPER_ADMIN_ROLES).toEqual(["Admin", "Ketua Umum", "PHT"]);
    for (const role of SUPER_ADMIN_ROLES) {
      expect(isSuperAdmin([role])).toBe(true);
    }
    for (const role of ADMIN_ROLES.filter((r) => !SUPER_ADMIN_ROLES.includes(r))) {
      expect(isSuperAdmin([role])).toBe(false);
    }
  });
});

describe("Role-to-tab access matrix", () => {
  it("grants all 11 tabs to Super Admin roles", () => {
    for (const role of SUPER_ADMIN_ROLES) {
      expect(getAllowedTabs([role])).toEqual([...ADMIN_TABS]);
      expect(canAccessArticleEditor([role])).toBe(true);
    }
  });

  it("grants moderasi, terbit, article editor, and 4 shared tabs to Bidang Syiar", () => {
    const tabs = getAllowedTabs(["Bidang Syiar"]);
    expect(tabs).toEqual([
      "moderasi",
      "terbit",
      "kegiatan",
      "kalender",
      "shortlinks",
      "qr",
    ]);
    expect(canAccessArticleEditor(["Bidang Syiar"])).toBe(true);
    expect(canAccessTab(["Bidang Syiar"], "media")).toBe(false);
    expect(canAccessTab(["Bidang Syiar"], "wejangan")).toBe(false);
    expect(canAccessTab(["Bidang Syiar"], "titipan")).toBe(false);
    expect(canAccessTab(["Bidang Syiar"], "admins")).toBe(false);
    expect(canAccessTab(["Bidang Syiar"], "logs")).toBe(false);
  });

  it("grants media, wejangan, and 4 shared tabs to Bidang Media", () => {
    const tabs = getAllowedTabs(["Bidang Media"]);
    expect(tabs).toEqual([
      "kegiatan",
      "media",
      "wejangan",
      "kalender",
      "shortlinks",
      "qr",
    ]);
    expect(canAccessArticleEditor(["Bidang Media"])).toBe(false);
    expect(canAccessTab(["Bidang Media"], "moderasi")).toBe(false);
    expect(canAccessTab(["Bidang Media"], "terbit")).toBe(false);
    expect(canAccessTab(["Bidang Media"], "titipan")).toBe(false);
    expect(canAccessTab(["Bidang Media"], "admins")).toBe(false);
    expect(canAccessTab(["Bidang Media"], "logs")).toBe(false);
  });

  it("grants only the 4 shared tabs to Sekum, Bendum, Internal, Eksternal, Kemuslimahan", () => {
    const sharedOnlyRoles: AdminRole[] = [
      "Sekretaris Umum",
      "Bendahara Umum",
      "Bidang Internal",
      "Bidang Eksternal",
      "Bidang Kemuslimahan",
    ];
    for (const role of sharedOnlyRoles) {
      expect(getAllowedTabs([role])).toEqual([
        "kegiatan",
        "kalender",
        "shortlinks",
        "qr",
      ]);
      expect(canAccessArticleEditor([role])).toBe(false);
      expect(canAccessTab([role], "moderasi")).toBe(false);
      expect(canAccessTab([role], "media")).toBe(false);
      expect(canAccessTab([role], "wejangan")).toBe(false);
      expect(canAccessTab([role], "titipan")).toBe(false);
      expect(canAccessTab([role], "admins")).toBe(false);
      expect(canAccessTab([role], "logs")).toBe(false);
    }
  });

  it("computes union of permissions for multi-role accounts", () => {
    const syiarMedia: AdminRole[] = ["Bidang Syiar", "Bidang Media"];
    expect(getAllowedTabs(syiarMedia)).toEqual([
      "moderasi",
      "terbit",
      "kegiatan",
      "media",
      "wejangan",
      "kalender",
      "shortlinks",
      "qr",
    ]);
    expect(canAccessArticleEditor(syiarMedia)).toBe(true);
    expect(canAccessTab(syiarMedia, "admins")).toBe(false);
    expect(canAccessTab(syiarMedia, "titipan")).toBe(false);
    expect(canAccessTab(syiarMedia, "logs")).toBe(false);

    // Super Admin + Bidang gives all 11 tabs
    expect(getAllowedTabs(["PHT", "Bidang Internal"])).toEqual([...ADMIN_TABS]);
    expect(isSuperAdmin(["PHT", "Bidang Internal"])).toBe(true);
  });

  it("returns empty tabs for null/empty roles", () => {
    expect(getAllowedTabs([])).toEqual([]);
    expect(getAllowedTabs(null)).toEqual([]);
    expect(canAccessTab([], "kegiatan")).toBe(false);
  });
});

describe("parseAdminRoles, parseStrictAdminRoles & serializeAdminRoles", () => {
  it("parses comma-separated multi-role strings into canonical order", () => {
    expect(parseAdminRoles("Bidang Media, Bidang Syiar")).toEqual([
      "Bidang Syiar",
      "Bidang Media",
    ]);
    expect(parseAdminRoles("  pht ,  bidang syiar , PHT , ")).toEqual([
      "PHT",
      "Bidang Syiar",
    ]);
  });

  it("defaults empty DB name to Admin only when fallbackToAdminIfEmpty is true", () => {
    expect(parseAdminRoles("", { fallbackToAdminIfEmpty: true })).toEqual(["Admin"]);
    expect(parseAdminRoles(null, { fallbackToAdminIfEmpty: true })).toEqual(["Admin"]);
    expect(parseAdminRoles("", { fallbackToAdminIfEmpty: false })).toEqual([]);
  });

  it("fails closed for non-empty unrecognized role strings", () => {
    expect(parseAdminRoles("UnknownRole", { fallbackToAdminIfEmpty: true })).toEqual([]);
    expect(parseAdminRoles("SuperHacker, Bidang Syiar")).toEqual(["Bidang Syiar"]);
  });

  it("always includes Admin when isEnv is true", () => {
    expect(parseAdminRoles("Bidang Syiar", { isEnv: true })).toEqual([
      "Admin",
      "Bidang Syiar",
    ]);
    expect(parseAdminRoles("UnknownRole", { isEnv: true })).toEqual(["Admin"]);
    expect(parseAdminRoles(null, { isEnv: true })).toEqual(["Admin"]);
  });

  it("strictly reports invalid tokens in parseStrictAdminRoles", () => {
    expect(parseStrictAdminRoles(["Bidang Media", "Bidang Syiar"])).toEqual({
      roles: ["Bidang Syiar", "Bidang Media"],
      invalid: [],
    });
    expect(parseStrictAdminRoles("Bidang Syiar, InvalidRole")).toEqual({
      roles: ["Bidang Syiar"],
      invalid: ["InvalidRole"],
    });
    expect(parseStrictAdminRoles("")).toEqual({ roles: [], invalid: [] });
  });

  it("serializes roles in canonical order without duplicates", () => {
    expect(serializeAdminRoles(["Bidang Media", "PHT", "Bidang Media"])).toBe(
      "PHT, Bidang Media"
    );
  });
});

describe("Bidang ownership rules (Kalender UKMI & Event Terdekat)", () => {
  it("normalizes bidang codes and full role names", () => {
    expect(normalizeBidangCode("Syiar")).toBe("Syiar");
    expect(normalizeBidangCode("Bidang Syiar")).toBe("Syiar");
    expect(normalizeBidangCode("bidang kemuslimahan")).toBe("Kemus");
    expect(normalizeBidangCode("Sekretaris Umum")).toBe("Sekum");
    expect(normalizeBidangCode("Bendahara Umum")).toBe("Bendum");
    expect(normalizeBidangCode("Ketua Umum")).toBe("Ketum");
    expect(normalizeBidangCode("")).toBeNull();
    expect(normalizeBidangCode(null)).toBeNull();
    expect(normalizeBidangCode("Umum")).toBeNull();
  });

  it("allows teammates in the same bidang to manage each other's items", () => {
    expect(canManageBidangItem(["Bidang Syiar"], "Syiar")).toBe(true);
    expect(canManageBidangItem(["Bidang Syiar"], "Bidang Syiar")).toBe(true);
    expect(canManageBidangItem(["Bidang Kemuslimahan"], "Kemus")).toBe(true);
    expect(canManageBidangItem(["Sekretaris Umum"], "Sekum")).toBe(true);
  });

  it("blocks non-Super-Admin from managing other bidangs or legacy items", () => {
    expect(canManageBidangItem(["Bidang Syiar"], "Media")).toBe(false);
    expect(canManageBidangItem(["Bidang Syiar"], null)).toBe(false);
    expect(canManageBidangItem(["Bidang Syiar"], "")).toBe(false);
    expect(canManageBidangItem(["Bidang Media"], "LegacyCustom")).toBe(false);
  });

  it("allows multi-bidang accounts to manage all of their assigned bidangs but not others or legacy", () => {
    const roles: AdminRole[] = ["Bidang Syiar", "Bidang Media"];
    expect(getOwnedBidangs(roles)).toEqual(["Syiar", "Media"]);
    expect(getSelectableBidangOptions(roles).map((o) => o.code)).toEqual([
      "Syiar",
      "Media",
    ]);
    expect(canManageBidangItem(roles, "Syiar")).toBe(true);
    expect(canManageBidangItem(roles, "Media")).toBe(true);
    expect(canManageBidangItem(roles, "Internal")).toBe(false);
    expect(canManageBidangItem(roles, null)).toBe(false);
  });

  it("allows Super Admin (Admin, Ketua Umum, PHT) to manage any bidang and legacy items", () => {
    for (const role of SUPER_ADMIN_ROLES) {
      expect(canManageBidangItem([role], "Syiar")).toBe(true);
      expect(canManageBidangItem([role], "Media")).toBe(true);
      expect(canManageBidangItem([role], null)).toBe(true);
      expect(canManageBidangItem([role], "")).toBe(true);
      expect(getSelectableBidangOptions([role])).toHaveLength(8);
    }
  });

  it("enforces resolveTargetBidangForWrite correctly", () => {
    // Super Admin can omit or pick any bidang
    expect(resolveTargetBidangForWrite(["PHT"], "")).toEqual({ ok: true, bidang: null });
    expect(resolveTargetBidangForWrite(["Admin"], "Bidang Media")).toEqual({
      ok: true,
      bidang: "Media",
    });

    // Single-bidang non-Super-Admin auto-fills own bidang if omitted, rejects others
    expect(resolveTargetBidangForWrite(["Bidang Syiar"], "")).toEqual({
      ok: true,
      bidang: "Syiar",
    });
    expect(resolveTargetBidangForWrite(["Bidang Syiar"], "Bidang Syiar")).toEqual({
      ok: true,
      bidang: "Syiar",
    });
    expect(resolveTargetBidangForWrite(["Bidang Syiar"], "Media").ok).toBe(false);

    // Multi-bidang non-Super-Admin must explicitly choose one of their own bidangs
    expect(resolveTargetBidangForWrite(["Bidang Syiar", "Bidang Media"], "").ok).toBe(false);
    expect(resolveTargetBidangForWrite(["Bidang Syiar", "Bidang Media"], "Media")).toEqual({
      ok: true,
      bidang: "Media",
    });
    expect(resolveTargetBidangForWrite(["Bidang Syiar", "Bidang Media"], "Internal").ok).toBe(false);
  });

  it("blocks non-Super-Admin from managing Puasa Sunnah calendar entries even with matching bidang", () => {
    expect(isPuasaSunnahType("Puasa Sunnah")).toBe(true);
    expect(isPuasaSunnahType("  puasa sunnah ")).toBe(true);
    expect(isPuasaSunnahType("Agenda UKMI")).toBe(false);
    expect(isPuasaSunnahType(null)).toBe(false);

    expect(canManageKalenderItem(["Bidang Syiar"], "Syiar", "Agenda UKMI")).toBe(true);
    expect(canManageKalenderItem(["Bidang Syiar"], "Syiar", "Puasa Sunnah")).toBe(false);
    expect(canManageKalenderItem(["Bidang Syiar"], null, "Puasa Sunnah")).toBe(false);
    expect(
      canManageKalenderItem(["Bidang Syiar", "Bidang Media"], "Media", "Puasa Sunnah")
    ).toBe(false);

    for (const role of SUPER_ADMIN_ROLES) {
      expect(canManageKalenderItem([role], null, "Puasa Sunnah")).toBe(true);
      expect(canManageKalenderItem([role], "Syiar", "Puasa Sunnah")).toBe(true);
    }
  });
});

describe("Shortlink ownership rules", () => {
  it("allows creator email (case-insensitive) to manage their own shortlink", () => {
    expect(
      canManageShortlink(["Bidang Internal"], "user@gmail.com", "USER@gmail.com")
    ).toBe(true);
  });

  it("blocks non-Super-Admin from managing another user's or legacy shortlinks", () => {
    expect(
      canManageShortlink(["Bidang Syiar"], "syiar1@gmail.com", "syiar2@gmail.com")
    ).toBe(false);
    expect(canManageShortlink(["Bidang Syiar"], "syiar1@gmail.com", null)).toBe(false);
    expect(canManageShortlink(["Bidang Syiar"], "syiar1@gmail.com", "")).toBe(false);
  });

  it("allows Super Admin (Admin, Ketua Umum, PHT) to manage any or legacy shortlinks", () => {
    for (const role of SUPER_ADMIN_ROLES) {
      expect(canManageShortlink([role], "boss@gmail.com", "other@gmail.com")).toBe(true);
      expect(canManageShortlink([role], "boss@gmail.com", null)).toBe(true);
      expect(canManageShortlink([role], "boss@gmail.com", "")).toBe(true);
    }
  });
});
