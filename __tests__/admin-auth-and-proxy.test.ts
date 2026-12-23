// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Mock only external boundaries (NextAuth runtime, Supabase client, activity log)
// so lib/auth.ts and proxy.ts run their real logic!
const testState = vi.hoisted(() => ({
  session: null as any,
  supabase: null as any,
  callbacks: null as any,
}));

vi.mock("next-auth", () => ({
  default: (config: any) => {
    testState.callbacks = config.callbacks;
    return {
      handlers: {},
      auth: async () => testState.session,
      signIn: vi.fn(),
      signOut: vi.fn(),
    };
  },
}));

vi.mock("next-auth/providers/google", () => ({
  default: () => ({ id: "google", name: "Google" }),
}));

vi.mock("@/lib/supabase", () => ({
  getSupabaseAdmin: () => testState.supabase,
}));

vi.mock("@/lib/admin-log", () => ({
  logAdminActivity: vi.fn().mockResolvedValue(undefined),
}));

import {
  getAdminAccessForEmail,
  requireAdmin,
  requireAdminPermission,
} from "@/lib/auth";
import { proxy } from "@/proxy";

describe("lib/auth.ts live RBAC resolution & guards", () => {
  const originalAdminEmails = process.env.ADMIN_EMAILS;

  beforeEach(() => {
    testState.session = null;
    testState.supabase = null;
    process.env.ADMIN_EMAILS = "env_boss@jnukmi.com, second.env@jnukmi.com";
  });

  afterEach(() => {
    if (originalAdminEmails === undefined) {
      delete process.env.ADMIN_EMAILS;
    } else {
      process.env.ADMIN_EMAILS = originalAdminEmails;
    }
  });

  function setDbRows(rows: Array<{ email: string; name: string | null }>) {
    testState.supabase = {
      from: vi.fn(() => ({
        select: vi.fn().mockResolvedValue({ data: rows, error: null }),
      })),
    };
  }

  it("resolves multi-role DB admins with exact case/whitespace-insensitive matching", async () => {
    setDbRows([
      { email: "  user_name@jnukmi.com ", name: "Bidang Media, Bidang Syiar" },
      { email: "other@jnukmi.com", name: "PHT" },
    ]);

    const access = await getAdminAccessForEmail("USER_NAME@jnukmi.com");
    expect(access).toEqual({
      isAdmin: true,
      roles: ["Bidang Syiar", "Bidang Media"],
      isEnv: false,
    });

    // Ensure `_` is NOT treated as wildcard (must not match `userXname@jnukmi.com`)
    const nonMatch = await getAdminAccessForEmail("userXname@jnukmi.com");
    expect(nonMatch).toEqual({ isAdmin: false, roles: [], isEnv: false });
  });

  it("preserves Admin role for .env admins even with extra DB roles or DB outage", async () => {
    setDbRows([{ email: "env_boss@jnukmi.com", name: "Bidang Syiar" }]);

    const unionAccess = await getAdminAccessForEmail("ENV_BOSS@jnukmi.com");
    expect(unionAccess).toEqual({
      isAdmin: true,
      roles: ["Admin", "Bidang Syiar"],
      isEnv: true,
    });

    // Simulate Supabase throwing an error
    testState.supabase = {
      from: vi.fn(() => ({
        select: vi.fn().mockRejectedValue(new Error("DB unreachable")),
      })),
    };

    const fallbackEnv = await getAdminAccessForEmail("env_boss@jnukmi.com");
    expect(fallbackEnv).toEqual({
      isAdmin: true,
      roles: ["Admin"],
      isEnv: true,
    });

    const fallbackNonEnv = await getAdminAccessForEmail("db-only@jnukmi.com");
    expect(fallbackNonEnv).toEqual({
      isAdmin: false,
      roles: [],
      isEnv: false,
    });
  });

  it("defaults empty DB name to Admin and fails closed on unrecognized non-empty name", async () => {
    setDbRows([
      { email: "legacy-empty@jnukmi.com", name: "" },
      { email: "legacy-human@jnukmi.com", name: "Budi Santoso" },
    ]);

    expect(await getAdminAccessForEmail("legacy-empty@jnukmi.com")).toEqual({
      isAdmin: true,
      roles: ["Admin"],
      isEnv: false,
    });

    expect(await getAdminAccessForEmail("legacy-human@jnukmi.com")).toEqual({
      isAdmin: false,
      roles: [],
      isEnv: false,
    });
  });

  it("populates token.roles and session.user.roles in NextAuth jwt & session callbacks", async () => {
    setDbRows([{ email: "media@jnukmi.com", name: "Bidang Media" }]);

    const token = await testState.callbacks.jwt({
      token: {},
      user: { email: "media@jnukmi.com" },
    });
    expect(token.isAdmin).toBe(true);
    expect(token.roles).toEqual(["Bidang Media"]);

    const session = await testState.callbacks.session({
      session: { user: { email: "media@jnukmi.com" } },
      token,
    });
    expect(session.user.isAdmin).toBe(true);
    expect(session.user.roles).toEqual(["Bidang Media"]);
  });

  it("enforces requireAdmin and requireAdminPermission with live DB roles", async () => {
    setDbRows([{ email: "media@jnukmi.com", name: "Bidang Media" }]);

    // Unauthenticated -> 403 AUTH_REQUIRED
    testState.session = null;
    expect(await requireAdmin()).toBeNull();
    const unauth = await requireAdminPermission("media");
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) {
      expect(unauth.response.status).toBe(403);
      expect((await unauth.response.json()).code).toBe("AUTH_REQUIRED");
    }

    // Authenticated Bidang Media -> allowed on media, 403 FORBIDDEN on admins & moderasi
    testState.session = { user: { email: "media@jnukmi.com", name: "Media" } };
    const allowed = await requireAdminPermission("media");
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.admin.roles).toEqual(["Bidang Media"]);
    }

    const forbidden = await requireAdminPermission("moderasi");
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) {
      expect(forbidden.response.status).toBe(403);
      expect((await forbidden.response.json()).code).toBe("FORBIDDEN");
    }
  });
});

describe("proxy.ts RBAC path protection", () => {
  it("redirects unauthenticated /admin requests to /login with callbackUrl", async () => {
    testState.session = null;
    const res = await proxy(new NextRequest("http://localhost:3000/admin"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login?callbackUrl=%2Fadmin"
    );
  });

  it("redirects non-admin or empty-role users on /admin to /403", async () => {
    testState.session = { user: { email: "guest@gmail.com", isAdmin: false, roles: [] } };
    const res = await proxy(new NextRequest("http://localhost:3000/admin"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/403");
  });

  it("blocks Bidang Media on /admin/artikel/[id]/edit with /403, allows /admin", async () => {
    testState.session = {
      user: { email: "media@jnukmi.com", isAdmin: true, roles: ["Bidang Media"] },
    };

    const editRes = await proxy(
      new NextRequest("http://localhost:3000/admin/artikel/doc-123/edit")
    );
    expect(editRes.status).toBe(307);
    expect(editRes.headers.get("location")).toBe("http://localhost:3000/403");

    const panelRes = await proxy(new NextRequest("http://localhost:3000/admin"));
    expect(panelRes.status).toBe(200);
  });

  it("allows Bidang Syiar and PHT on /admin/artikel/[id]/edit", async () => {
    testState.session = {
      user: { email: "syiar@jnukmi.com", isAdmin: true, roles: ["Bidang Syiar"] },
    };
    const syiarRes = await proxy(
      new NextRequest("http://localhost:3000/admin/artikel/doc-123/edit")
    );
    expect(syiarRes.status).toBe(200);

    testState.session = {
      user: { email: "pht@jnukmi.com", isAdmin: true, roles: ["PHT"] },
    };
    const phtRes = await proxy(
      new NextRequest("http://localhost:3000/admin/artikel/doc-123/edit")
    );
    expect(phtRes.status).toBe(200);
  });

  it("does NOT block public shortlink slugs starting with 'admin' (e.g. /administrasi)", async () => {
    testState.session = null;
    const res = await proxy(new NextRequest("http://localhost:3000/administrasi"));
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });
});
