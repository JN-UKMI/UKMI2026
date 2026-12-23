// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { AdminRole } from "@/lib/admin-roles";
import type { AuthorizedAdmin } from "@/lib/auth";
import { apiForbidden, apiUnauthorized } from "@/lib/api-response";
import { canAccessTab } from "@/lib/admin-roles";

// ── Shared mock state ──────────────────────────────────────────
let mockCurrentAdmin: AuthorizedAdmin | null = null;
let mockEnvAdminEmails: string[] = ["env@jnukmi.com"];
let mockSupabaseClient: any = null;
let mockSanityClient: any = null;

vi.mock("@/lib/auth", () => ({
  getEnvAdminEmails: () => mockEnvAdminEmails,
  requireAdmin: async () => mockCurrentAdmin,
  requireAdminPermission: async (tab: any) => {
    if (!mockCurrentAdmin) {
      return { ok: false, response: apiUnauthorized("Akses ditolak: Sesi admin tidak valid.") };
    }
    if (!canAccessTab(mockCurrentAdmin.roles, tab)) {
      return { ok: false, response: apiForbidden("Akses ditolak: Role tidak memiliki izin.") };
    }
    return { ok: true, admin: mockCurrentAdmin };
  },
}));

vi.mock("@/lib/supabase", () => ({
  getSupabaseAdmin: () => mockSupabaseClient,
}));

vi.mock("@/lib/admin-log", () => ({
  logAdminActivity: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("next-sanity", () => ({
  createClient: () => mockSanityClient,
}));

vi.mock("@/lib/sanity", () => ({
  KEGIATAN_LIST_QUERY: `*[_type == "kegiatan"]`,
  WEJANGAN_GRAFIS_LIST_QUERY: `*[_type == "wejanganGrafis"]`,
  getKegiatanSeruFromSanity: vi.fn().mockResolvedValue([]),
  getMediaSpaceFromSanity: vi.fn().mockResolvedValue([]),
  getWejanganGrafisFromSanity: vi.fn().mockResolvedValue([]),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const mockFsReadFile = vi.fn().mockResolvedValue("[]");
const mockFsWriteFile = vi.fn().mockResolvedValue(undefined);
const mockFsMkdir = vi.fn().mockResolvedValue(undefined);
const mockFsUnlink = vi.fn().mockResolvedValue(undefined);

vi.mock("fs", () => {
  const promises = {
    readFile: (...args: any[]) => mockFsReadFile(...args),
    writeFile: (...args: any[]) => mockFsWriteFile(...args),
    mkdir: (...args: any[]) => mockFsMkdir(...args),
    unlink: (...args: any[]) => mockFsUnlink(...args),
  };
  return {
    default: { promises },
    promises,
  };
});

function setAdmin(email: string, roles: AdminRole[]) {
  mockCurrentAdmin = {
    email,
    name: email,
    image: null,
    isAdmin: true,
    roles,
  };
}

function jsonRequest(url: string, method: string, body: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ── Route imports (after mocks) ────────────────────────────────
import * as draftsRoute from "@/app/api/admin/drafts/route";
import * as approveRoute from "@/app/api/admin/approve/route";
import * as articlesRoute from "@/app/api/admin/articles/route";
import * as articlesManageRoute from "@/app/api/admin/articles/manage/route";
import * as mediaSpaceRoute from "@/app/api/admin/media-space/route";
import * as wejanganRoute from "@/app/api/admin/wejangan-grafis/route";
import * as titipanRoute from "@/app/api/admin/titipan-semangat/route";
import * as logsRoute from "@/app/api/admin/logs/route";
import * as adminsRoute from "@/app/api/admin/admins/route";
import * as kalenderRoute from "@/app/api/admin/kalender/route";
import * as kegiatanRoute from "@/app/api/admin/kegiatan/route";
import * as shortlinksRoute from "@/app/api/admin/shortlinks/route";

describe("Backend RBAC tab enforcement across /api/admin/*", () => {
  beforeEach(() => {
    mockCurrentAdmin = null;
    mockEnvAdminEmails = ["env@jnukmi.com"];
    mockSupabaseClient = null;
    mockSanityClient = null;
    mockFsReadFile.mockReset();
    mockFsReadFile.mockResolvedValue("[]");
    mockFsWriteFile.mockReset();
    mockFsWriteFile.mockResolvedValue(undefined);
    process.env.SANITY_WRITE_TOKEN = "test-token";
  });

  it("blocks Bidang Internal with 403 on all restricted tabs", async () => {
    setAdmin("internal@jnukmi.com", ["Bidang Internal"]);

    const responses = await Promise.all([
      draftsRoute.GET(),
      approveRoute.POST(jsonRequest("http://localhost/api/admin/approve", "POST", { draftId: "drafts.a" })),
      articlesRoute.GET(),
      articlesManageRoute.GET(new Request("http://localhost/api/admin/articles/manage?id=a")),
      mediaSpaceRoute.GET(),
      wejanganRoute.GET(),
      titipanRoute.GET(),
      logsRoute.GET(new NextRequest("http://localhost/api/admin/logs")),
      adminsRoute.GET(),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(403);
    }
  });

  it("allows Bidang Syiar on articles/drafts but blocks media, wejangan, titipan, admins, logs", async () => {
    setAdmin("syiar@jnukmi.com", ["Bidang Syiar"]);
    mockSanityClient = { fetch: vi.fn().mockResolvedValue([]) };

    expect((await draftsRoute.GET()).status).toBe(200);
    expect((await articlesRoute.GET()).status).toBe(200);
    expect((await mediaSpaceRoute.GET()).status).toBe(403);
    expect((await wejanganRoute.GET()).status).toBe(403);
    expect((await titipanRoute.GET()).status).toBe(403);
    expect((await adminsRoute.GET()).status).toBe(403);
    expect((await logsRoute.GET(new NextRequest("http://localhost/api/admin/logs"))).status).toBe(403);
  });

  it("allows Bidang Media on media-space & wejangan but blocks drafts, articles, titipan, admins, logs", async () => {
    setAdmin("media@jnukmi.com", ["Bidang Media"]);
    mockSanityClient = { fetch: vi.fn().mockResolvedValue([]) };

    expect((await mediaSpaceRoute.GET()).status).toBe(200);
    expect((await wejanganRoute.GET()).status).toBe(200);
    expect((await draftsRoute.GET()).status).toBe(403);
    expect((await articlesRoute.GET()).status).toBe(403);
    expect(
      (await articlesManageRoute.GET(new Request("http://localhost/api/admin/articles/manage?id=a"))).status
    ).toBe(403);
    expect((await titipanRoute.GET()).status).toBe(403);
    expect((await adminsRoute.GET()).status).toBe(403);
    expect((await logsRoute.GET(new NextRequest("http://localhost/api/admin/logs"))).status).toBe(403);
  });

  it("allows PHT (Super Admin) on Super Admin-only endpoints (admins, logs, titipan)", async () => {
    setAdmin("pht@jnukmi.com", ["PHT"]);
    mockSupabaseClient = {
      from: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null }),
        then: (resolve: any) => resolve({ data: [], error: null }),
      })),
    };

    expect((await adminsRoute.GET()).status).toBe(200);
    expect((await logsRoute.GET(new NextRequest("http://localhost/api/admin/logs"))).status).toBe(200);
    expect((await titipanRoute.GET()).status).toBe(200);
  });
});

describe("Kalender UKMI ownership enforcement (/api/admin/kalender)", () => {
  function makeKalenderSupabase(rowsById: Record<string, any>) {
    return {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn((_col: string, id: string) => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: rowsById[id] ?? null,
              error: null,
            }),
          })),
        })),
        insert: vi.fn((payload: any) => ({
          select: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: { id: "new-1", ...payload },
              error: null,
            }),
          })),
        })),
        update: vi.fn((payload: any) => ({
          eq: vi.fn((_col: string, id: string) => ({
            select: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({
                data: { id, ...payload },
                error: null,
              }),
            })),
          })),
        })),
        delete: vi.fn(() => ({
          eq: vi.fn().mockResolvedValue({ error: null }),
        })),
      })),
    };
  }

  beforeEach(() => {
    mockSupabaseClient = makeKalenderSupabase({
      "ev-syiar": { id: "ev-syiar", bidang: "Syiar", type: "Agenda UKMI" },
      "ev-media": { id: "ev-media", bidang: "Media", type: "Agenda UKMI" },
      "ev-legacy": { id: "ev-legacy", bidang: null, type: "Agenda UKMI" },
      "ev-puasa": { id: "ev-puasa", bidang: null, type: "Puasa Sunnah" },
      "ev-puasa-syiar": {
        id: "ev-puasa-syiar",
        bidang: "Syiar",
        type: "Puasa Sunnah",
      },
      "ev-puasa-case": {
        id: "ev-puasa-case",
        bidang: "Syiar",
        type: "  puasa sunnah ",
      },
    });
  });

  it("auto-assigns own bidang when single-bidang non-Super-Admin omits bidang on POST", async () => {
    setAdmin("syiar@jnukmi.com", ["Bidang Syiar"]);
    const res = await kalenderRoute.POST(
      jsonRequest("http://localhost/api/admin/kalender", "POST", {
        title: "Kajian Akbar",
        date: "2026-08-20",
        type: "Agenda UKMI",
        bidang: "",
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.bidang).toBe("Syiar");
  });

  it("rejects non-Super-Admin POST for another bidang with 403", async () => {
    setAdmin("syiar@jnukmi.com", ["Bidang Syiar"]);
    const res = await kalenderRoute.POST(
      jsonRequest("http://localhost/api/admin/kalender", "POST", {
        title: "Agenda Media",
        date: "2026-08-20",
        type: "Agenda UKMI",
        bidang: "Media",
      })
    );
    expect(res.status).toBe(403);
  });

  it("allows same-bidang teammate to edit/delete own bidang agenda, blocks other bidang and legacy", async () => {
    setAdmin("syiar2@jnukmi.com", ["Bidang Syiar"]);

    // Own bidang PUT -> 200
    const ownPut = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-syiar",
        title: "Updated Syiar",
        date: "2026-08-21",
        type: "Agenda UKMI",
        bidang: "Syiar",
      })
    );
    expect(ownPut.status).toBe(200);

    // Reassigning own bidang item to Media -> 403
    const reassignPut = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-syiar",
        title: "Spoof Media",
        date: "2026-08-21",
        type: "Agenda UKMI",
        bidang: "Media",
      })
    );
    expect(reassignPut.status).toBe(403);

    // Other bidang PUT & DELETE -> 403
    const otherPut = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-media",
        title: "Hack",
        date: "2026-08-21",
        type: "Agenda UKMI",
        bidang: "Syiar",
      })
    );
    expect(otherPut.status).toBe(403);

    const otherDel = await kalenderRoute.DELETE(
      jsonRequest("http://localhost/api/admin/kalender", "DELETE", { id: "ev-media" })
    );
    expect(otherDel.status).toBe(403);

    // Legacy item PUT & DELETE -> 403 for non-Super-Admin
    const legacyPut = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-legacy",
        title: "Edit Legacy",
        date: "2026-08-21",
        type: "Agenda UKMI",
        bidang: "Syiar",
      })
    );
    expect(legacyPut.status).toBe(403);

    const legacyDel = await kalenderRoute.DELETE(
      jsonRequest("http://localhost/api/admin/kalender", "DELETE", { id: "ev-legacy" })
    );
    expect(legacyDel.status).toBe(403);
  });

  it("allows Super Admin (PHT) to edit and delete legacy agenda", async () => {
    setAdmin("pht@jnukmi.com", ["PHT"]);
    const legacyPut = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-legacy",
        title: "Edit Legacy OK",
        date: "2026-08-21",
        type: "Agenda UKMI",
        bidang: "",
      })
    );
    expect(legacyPut.status).toBe(200);

    const legacyDel = await kalenderRoute.DELETE(
      jsonRequest("http://localhost/api/admin/kalender", "DELETE", { id: "ev-legacy" })
    );
    expect(legacyDel.status).toBe(200);
  });

  it("blocks non-Super-Admin from creating, editing, or deleting Puasa Sunnah even with matching bidang", async () => {
    setAdmin("syiar@jnukmi.com", ["Bidang Syiar"]);

    // POST Puasa Sunnah with own bidang -> 403
    const postWithOwnBidang = await kalenderRoute.POST(
      jsonRequest("http://localhost/api/admin/kalender", "POST", {
        title: "Puasa Arafah",
        date: "2026-08-22",
        type: "Puasa Sunnah",
        bidang: "Syiar",
      })
    );
    expect(postWithOwnBidang.status).toBe(403);

    // POST Puasa Sunnah without bidang -> 403
    const postNoBidang = await kalenderRoute.POST(
      jsonRequest("http://localhost/api/admin/kalender", "POST", {
        title: "Puasa Senin",
        date: "2026-08-24",
        type: "Puasa Sunnah",
        bidang: "",
      })
    );
    expect(postNoBidang.status).toBe(403);

    // PUT existing Puasa Sunnah (no bidang) -> 403
    const putPuasa = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-puasa",
        title: "Edit Puasa",
        date: "2026-08-22",
        type: "Puasa Sunnah",
        bidang: "Syiar",
      })
    );
    expect(putPuasa.status).toBe(403);

    // PUT existing Puasa Sunnah that happens to carry own bidang (keeping type) -> 403
    const putPuasaOwnBidang = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-puasa-syiar",
        title: "Edit Puasa Syiar",
        date: "2026-08-22",
        type: "Puasa Sunnah",
        bidang: "Syiar",
      })
    );
    expect(putPuasaOwnBidang.status).toBe(403);

    // PUT existing Puasa Sunnah trying to convert type to Agenda UKMI -> 403
    const putConvertFromPuasa = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-puasa-syiar",
        title: "Hijack Puasa",
        date: "2026-08-22",
        type: "Agenda UKMI",
        bidang: "Syiar",
      })
    );
    expect(putConvertFromPuasa.status).toBe(403);

    // PUT own Agenda UKMI trying to convert type to Puasa Sunnah -> 403
    const putConvertToPuasa = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-syiar",
        title: "Convert to Puasa",
        date: "2026-08-22",
        type: "Puasa Sunnah",
        bidang: "Syiar",
      })
    );
    expect(putConvertToPuasa.status).toBe(403);

    // PUT existing Puasa Sunnah omitting type (defaults to Agenda UKMI) -> 403
    const putOmitTypeOnPuasa = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-puasa-syiar",
        title: "Hijack Puasa Default Type",
        date: "2026-08-22",
        bidang: "Syiar",
      })
    );
    expect(putOmitTypeOnPuasa.status).toBe(403);

    // PUT with type Puasa Sunnah on a non-existent row -> 403 up front (no 404 probe)
    const putPuasaMissing = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-does-not-exist",
        title: "Probe Missing",
        date: "2026-08-22",
        type: "Puasa Sunnah",
        bidang: "Syiar",
      })
    );
    expect(putPuasaMissing.status).toBe(403);

    // PUT & DELETE case/whitespace-variant Puasa Sunnah row -> 403
    const putPuasaCase = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-puasa-case",
        title: "Edit Variant",
        date: "2026-08-22",
        type: "Agenda UKMI",
        bidang: "Syiar",
      })
    );
    expect(putPuasaCase.status).toBe(403);

    const delPuasaCase = await kalenderRoute.DELETE(
      jsonRequest("http://localhost/api/admin/kalender", "DELETE", {
        id: "ev-puasa-case",
      })
    );
    expect(delPuasaCase.status).toBe(403);

    // DELETE Puasa Sunnah (with and without matching bidang) -> 403
    const delPuasa = await kalenderRoute.DELETE(
      jsonRequest("http://localhost/api/admin/kalender", "DELETE", {
        id: "ev-puasa",
      })
    );
    expect(delPuasa.status).toBe(403);

    const delPuasaOwnBidang = await kalenderRoute.DELETE(
      jsonRequest("http://localhost/api/admin/kalender", "DELETE", {
        id: "ev-puasa-syiar",
      })
    );
    expect(delPuasaOwnBidang.status).toBe(403);
  });

  it("allows Super Admin to create, edit, and delete Puasa Sunnah entries", async () => {
    setAdmin("pht@jnukmi.com", ["PHT"]);

    const postPuasa = await kalenderRoute.POST(
      jsonRequest("http://localhost/api/admin/kalender", "POST", {
        title: "Puasa Ayyamul Bidh",
        date: "2026-08-25",
        type: "Puasa Sunnah",
        bidang: "",
      })
    );
    expect(postPuasa.status).toBe(200);
    const postJson = await postPuasa.json();
    expect(postJson.data.type).toBe("Puasa Sunnah");

    const putPuasa = await kalenderRoute.PUT(
      jsonRequest("http://localhost/api/admin/kalender", "PUT", {
        id: "ev-puasa",
        title: "Puasa Arafah Updated",
        date: "2026-08-26",
        type: "Puasa Sunnah",
        bidang: "",
      })
    );
    expect(putPuasa.status).toBe(200);

    const delPuasa = await kalenderRoute.DELETE(
      jsonRequest("http://localhost/api/admin/kalender", "DELETE", {
        id: "ev-puasa-syiar",
      })
    );
    expect(delPuasa.status).toBe(200);
  });
});

describe("Event Terdekat ownership enforcement (/api/admin/kegiatan)", () => {
  function makeForm(fields: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    return fd;
  }

  beforeEach(() => {
    process.env.SANITY_WRITE_TOKEN = "test-token";
    const docs: Record<string, any> = {
      "keg-media": { _id: "keg-media", bidang: "Media" },
      "keg-syiar": { _id: "keg-syiar", bidang: "Syiar" },
      "keg-legacy": { _id: "keg-legacy" },
    };
    mockSanityClient = {
      fetch: vi.fn(async (_query: string, params?: { id?: string }) =>
        params?.id ? docs[params.id] ?? null : Object.values(docs)
      ),
      create: vi.fn(async (doc: any) => ({ _id: "keg-new", ...doc })),
      patch: vi.fn((id: string) => {
        const op = {
          set: vi.fn(() => op),
          unset: vi.fn(() => op),
          commit: vi.fn(async () => ({ _id: id })),
        };
        return op;
      }),
      delete: vi.fn(async () => ({})),
    };
  });

  const baseEvent = {
    title: "Pelatihan Desain",
    date: "Sabtu, 29 Agustus 2026",
    dayBadge: "29",
    monthBadge: "AUG",
    location: "UNS",
    description: "Workshop desain grafis",
    instagramUrl: "",
  };

  it("blocks Bidang Media from creating an event for Bidang Syiar", async () => {
    setAdmin("media@jnukmi.com", ["Bidang Media"]);
    const req = new Request("http://localhost/api/admin/kegiatan", {
      method: "POST",
      body: makeForm({ ...baseEvent, bidang: "Syiar" }),
    });
    expect((await kegiatanRoute.POST(req)).status).toBe(403);
  });

  it("allows Bidang Media to create/edit/delete Media event, blocks Syiar and legacy events", async () => {
    setAdmin("media@jnukmi.com", ["Bidang Media"]);

    // Create own bidang
    const createReq = new Request("http://localhost/api/admin/kegiatan", {
      method: "POST",
      body: makeForm({ ...baseEvent, bidang: "Media" }),
    });
    const createRes = await kegiatanRoute.POST(createReq);
    expect(createRes.status).toBe(200);
    expect(mockSanityClient.create).toHaveBeenCalledWith(
      expect.objectContaining({ bidang: "Media" })
    );

    // Edit own bidang -> 200
    const editOwnReq = new Request("http://localhost/api/admin/kegiatan", {
      method: "PUT",
      body: makeForm({ ...baseEvent, id: "keg-media", bidang: "Media" }),
    });
    expect((await kegiatanRoute.PUT(editOwnReq)).status).toBe(200);

    // Edit Syiar event -> 403
    const editOtherReq = new Request("http://localhost/api/admin/kegiatan", {
      method: "PUT",
      body: makeForm({ ...baseEvent, id: "keg-syiar", bidang: "Media" }),
    });
    expect((await kegiatanRoute.PUT(editOtherReq)).status).toBe(403);

    // Delete legacy event -> 403
    const delLegacyReq = new Request("http://localhost/api/admin/kegiatan?id=keg-legacy", {
      method: "DELETE",
    });
    expect((await kegiatanRoute.DELETE(delLegacyReq)).status).toBe(403);

    // Delete own Media event -> 200
    const delOwnReq = new Request("http://localhost/api/admin/kegiatan?id=keg-media", {
      method: "DELETE",
    });
    expect((await kegiatanRoute.DELETE(delOwnReq)).status).toBe(200);
  });

  it("allows Super Admin (Ketua Umum) to delete legacy event", async () => {
    setAdmin("ketum@jnukmi.com", ["Ketua Umum"]);
    const delLegacyReq = new Request("http://localhost/api/admin/kegiatan?id=keg-legacy", {
      method: "DELETE",
    });
    expect((await kegiatanRoute.DELETE(delLegacyReq)).status).toBe(200);
  });

  it("checks existence (404) and ownership (403) before multi-role target bidang validation on PUT", async () => {
    setAdmin("dual@jnukmi.com", ["Bidang Syiar", "Bidang Media"]);

    const missingReq = new Request("http://localhost/api/admin/kegiatan", {
      method: "PUT",
      body: makeForm({ ...baseEvent, id: "keg-does-not-exist", bidang: "" }),
    });
    expect((await kegiatanRoute.PUT(missingReq)).status).toBe(404);

    const otherBidangReq = new Request("http://localhost/api/admin/kegiatan", {
      method: "PUT",
      body: makeForm({ ...baseEvent, id: "keg-legacy", bidang: "" }),
    });
    const otherRes = await kegiatanRoute.PUT(otherBidangReq);
    expect(otherRes.status).toBe(403);
    const otherJson = await otherRes.json();
    expect(otherJson.message).toContain("bidang Anda sendiri");
  });

  it("enforces ownership on local JSON fallback when SANITY_WRITE_TOKEN is unset", async () => {
    delete process.env.SANITY_WRITE_TOKEN;
    const localEvents = [
      { ...baseEvent, id: "event-media-1", bidang: "Media", posterUrl: "/placeholder.png" },
      { ...baseEvent, id: "event-syiar-1", bidang: "Syiar", posterUrl: "/placeholder.png" },
      { ...baseEvent, id: "event-legacy-1", posterUrl: "/placeholder.png" },
    ];
    mockFsReadFile.mockImplementation(async () => JSON.stringify(localEvents));

    setAdmin("media@jnukmi.com", ["Bidang Media"]);

    // Own local event PUT -> 200
    const putOwn = await kegiatanRoute.PUT(
      new Request("http://localhost/api/admin/kegiatan", {
        method: "PUT",
        body: makeForm({ ...baseEvent, id: "event-media-1", bidang: "Media" }),
      })
    );
    expect(putOwn.status).toBe(200);

    // Other bidang local event PUT & DELETE -> 403
    const putOther = await kegiatanRoute.PUT(
      new Request("http://localhost/api/admin/kegiatan", {
        method: "PUT",
        body: makeForm({ ...baseEvent, id: "event-syiar-1", bidang: "Media" }),
      })
    );
    expect(putOther.status).toBe(403);

    const delLegacy = await kegiatanRoute.DELETE(
      new Request("http://localhost/api/admin/kegiatan?id=event-legacy-1", {
        method: "DELETE",
      })
    );
    expect(delLegacy.status).toBe(403);

    // Super Admin can delete legacy local event -> 200
    setAdmin("pht@jnukmi.com", ["PHT"]);
    const phtDelLegacy = await kegiatanRoute.DELETE(
      new Request("http://localhost/api/admin/kegiatan?id=event-legacy-1", {
        method: "DELETE",
      })
    );
    expect(phtDelLegacy.status).toBe(200);
  });
});

describe("Shortlink ownership enforcement (/api/admin/shortlinks)", () => {
  beforeEach(() => {
    mockFsReadFile.mockReset();
    mockFsReadFile.mockResolvedValue("[]");
    const linksById: Record<string, any> = {
      "sl-own": {
        id: "sl-own",
        slug: "own-link",
        target_url: "https://example.com",
        created_by: "syiar1@jnukmi.com",
      },
      "sl-other": {
        id: "sl-other",
        slug: "other-link",
        target_url: "https://example.com",
        created_by: "syiar2@jnukmi.com",
      },
      "sl-legacy": {
        id: "sl-legacy",
        slug: "legacy-link",
        target_url: "https://example.com",
        created_by: null,
      },
    };

    mockSupabaseClient = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn((_col: string, id: string) => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: linksById[id] ?? null,
              error: null,
            }),
          })),
          ilike: vi.fn(() => ({
            neq: vi.fn(() => ({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            })),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          })),
        })),
        update: vi.fn((payload: any) => ({
          eq: vi.fn((_col: string, id: string) => ({
            select: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({
                data: { ...linksById[id], ...payload },
                error: null,
              }),
            })),
          })),
        })),
        delete: vi.fn(() => ({
          eq: vi.fn().mockResolvedValue({ error: null }),
        })),
      })),
    };
  });

  it("blocks non-Super-Admin from editing or deleting teammate's or legacy shortlink, allows own shortlink", async () => {
    setAdmin("syiar1@jnukmi.com", ["Bidang Syiar"]);

    const editOwn = await shortlinksRoute.PUT(
      jsonRequest("http://localhost/api/admin/shortlinks", "PUT", {
        id: "sl-own",
        slug: "own-link",
        target_url: "https://updated-own.example.com",
      })
    );
    expect(editOwn.status).toBe(200);

    const delOwn = await shortlinksRoute.DELETE(
      jsonRequest("http://localhost/api/admin/shortlinks", "DELETE", { id: "sl-own" })
    );
    expect(delOwn.status).toBe(200);

    const editOther = await shortlinksRoute.PUT(
      jsonRequest("http://localhost/api/admin/shortlinks", "PUT", {
        id: "sl-other",
        slug: "other-link",
        target_url: "https://hijacked.example.com",
      })
    );
    expect(editOther.status).toBe(403);

    const delOther = await shortlinksRoute.DELETE(
      jsonRequest("http://localhost/api/admin/shortlinks", "DELETE", { id: "sl-other" })
    );
    expect(delOther.status).toBe(403);

    const editLegacy = await shortlinksRoute.PUT(
      jsonRequest("http://localhost/api/admin/shortlinks", "PUT", {
        id: "sl-legacy",
        slug: "legacy-link",
        target_url: "https://hijacked.example.com",
      })
    );
    expect(editLegacy.status).toBe(403);

    const delLegacy = await shortlinksRoute.DELETE(
      jsonRequest("http://localhost/api/admin/shortlinks", "DELETE", { id: "sl-legacy" })
    );
    expect(delLegacy.status).toBe(403);
  });

  it("allows Super Admin (PHT) to edit and delete any shortlink including legacy", async () => {
    setAdmin("pht@jnukmi.com", ["PHT"]);

    const editLegacy = await shortlinksRoute.PUT(
      jsonRequest("http://localhost/api/admin/shortlinks", "PUT", {
        id: "sl-legacy",
        slug: "legacy-link",
        target_url: "https://updated.example.com",
      })
    );
    expect(editLegacy.status).toBe(200);

    const delOther = await shortlinksRoute.DELETE(
      jsonRequest("http://localhost/api/admin/shortlinks", "DELETE", { id: "sl-other" })
    );
    expect(delOther.status).toBe(200);
  });

  it("escapes underscore wildcard in Supabase ilike slug check on POST and PUT", async () => {
    const ilikeSpy = vi.fn(() => ({
      neq: vi.fn(() => ({
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      })),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    }));
    mockSupabaseClient = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: "sl-own",
                slug: "own_link",
                target_url: "https://example.com",
                created_by: "syiar1@jnukmi.com",
              },
              error: null,
            }),
          })),
          ilike: ilikeSpy,
        })),
        insert: vi.fn((payload: any) => ({
          select: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({ data: { id: "new-1", ...payload }, error: null }),
          })),
        })),
        update: vi.fn((payload: any) => ({
          eq: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({ data: { id: "sl-own", ...payload }, error: null }),
            })),
          })),
        })),
      })),
    };

    setAdmin("syiar1@jnukmi.com", ["Bidang Syiar"]);

    const postRes = await shortlinksRoute.POST(
      jsonRequest("http://localhost/api/admin/shortlinks", "POST", {
        slug: "kajian_akbar",
        target_url: "https://example.com/kajian",
      })
    );
    expect(postRes.status).toBe(200);
    expect(ilikeSpy).toHaveBeenCalledWith("slug", "kajian\\_akbar");

    const putRes = await shortlinksRoute.PUT(
      jsonRequest("http://localhost/api/admin/shortlinks", "PUT", {
        id: "sl-own",
        slug: "kajian_baru",
        target_url: "https://example.com/kajian-baru",
      })
    );
    expect(putRes.status).toBe(200);
    expect(ilikeSpy).toHaveBeenCalledWith("slug", "kajian\\_baru");
  });

  it("enforces ownership and blocks slug hijacking in local fallback mode (no Supabase)", async () => {
    mockSupabaseClient = null;
    const localLinks = [
      {
        id: "local-own",
        slug: "own-local",
        target_url: "https://example.com/own",
        created_by: "syiar1@jnukmi.com",
        created_at: "2026-08-01T00:00:00.000Z",
      },
      {
        id: "local-other",
        slug: "daftar-resmi",
        target_url: "https://example.com/other",
        created_by: "syiar2@jnukmi.com",
        created_at: "2026-08-01T00:00:00.000Z",
      },
      {
        id: "local-legacy",
        slug: "legacy-local",
        target_url: "https://example.com/legacy",
        created_by: null,
        created_at: "2026-08-01T00:00:00.000Z",
      },
    ];
    mockFsReadFile.mockImplementation(async () => JSON.stringify(localLinks));

    setAdmin("syiar1@jnukmi.com", ["Bidang Syiar"]);

    // Attempting to rename own shortlink to another user's slug must fail with 400 (no hijacking)
    const hijackRes = await shortlinksRoute.PUT(
      jsonRequest("http://localhost/api/admin/shortlinks", "PUT", {
        id: "local-own",
        slug: "daftar-resmi",
        target_url: "https://evil.example.com",
      })
    );
    expect(hijackRes.status).toBe(400);

    // Editing own shortlink to a unique slug succeeds
    const okEditRes = await shortlinksRoute.PUT(
      jsonRequest("http://localhost/api/admin/shortlinks", "PUT", {
        id: "local-own",
        slug: "own-local-v2",
        target_url: "https://example.com/own-v2",
      })
    );
    expect(okEditRes.status).toBe(200);

    // Deleting teammate's or legacy local shortlink fails with 403
    const delOther = await shortlinksRoute.DELETE(
      jsonRequest("http://localhost/api/admin/shortlinks", "DELETE", { id: "local-other" })
    );
    expect(delOther.status).toBe(403);

    const delLegacy = await shortlinksRoute.DELETE(
      jsonRequest("http://localhost/api/admin/shortlinks", "DELETE", { id: "local-legacy" })
    );
    expect(delLegacy.status).toBe(403);
  });
});

describe("Kelola Admin multi-role validation (/api/admin/admins)", () => {
  it("serializes multi-role assignments into admin_emails.name and rejects invalid roles", async () => {
    setAdmin("ketum@jnukmi.com", ["Ketua Umum"]);
    const upsertMock = vi.fn((payload: any) => ({
      select: vi.fn(() => ({
        single: vi.fn().mockResolvedValue({ data: { id: "adm-1", ...payload }, error: null }),
      })),
    }));
    mockSupabaseClient = {
      from: vi.fn(() => ({
        upsert: upsertMock,
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { email: "ketum@jnukmi.com" },
              error: null,
            }),
          })),
        })),
      })),
    };

    const okRes = await adminsRoute.POST(
      jsonRequest("http://localhost/api/admin/admins", "POST", {
        email: "dual@jnukmi.com",
        roles: ["Bidang Media", "Bidang Syiar"],
      })
    );
    expect(okRes.status).toBe(200);
    expect(upsertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "dual@jnukmi.com",
        name: "Bidang Syiar, Bidang Media",
      }),
      { onConflict: "email" }
    );

    const badRes = await adminsRoute.POST(
      jsonRequest("http://localhost/api/admin/admins", "POST", {
        email: "bad@jnukmi.com",
        name: "Bidang Syiar, RoleTidakAda",
      })
    );
    expect(badRes.status).toBe(400);

    // Self-demotion from Super Admin blocked on PUT
    const selfDemote = await adminsRoute.PUT(
      jsonRequest("http://localhost/api/admin/admins", "PUT", {
        id: "adm-self",
        email: "ketum@jnukmi.com",
        roles: ["Bidang Internal"],
      })
    );
    expect(selfDemote.status).toBe(400);

    // Self-demotion via POST upsert is also blocked for non-env Super Admin
    const selfDemotePost = await adminsRoute.POST(
      jsonRequest("http://localhost/api/admin/admins", "POST", {
        email: "ketum@jnukmi.com",
        roles: ["Bidang Internal"],
      })
    );
    expect(selfDemotePost.status).toBe(400);

    // Changing own email to an .env admin email must NOT bypass self-edit protection
    const selfToEnvPut = await adminsRoute.PUT(
      jsonRequest("http://localhost/api/admin/admins", "PUT", {
        id: "adm-self",
        email: "env@jnukmi.com",
        roles: ["Bidang Syiar"],
      })
    );
    expect(selfToEnvPut.status).toBe(400);

    // Spoofing another email via synthetic env- ID is rejected
    const spoofEnvId = await adminsRoute.PUT(
      jsonRequest("http://localhost/api/admin/admins", "PUT", {
        id: "env-env@jnukmi.com",
        email: "victim@jnukmi.com",
        roles: ["Bidang Media"],
      })
    );
    expect(spoofEnvId.status).toBe(400);
  });

  it("blocks changing email of an existing DB-backed .env admin and trims whitespace on GET", async () => {
    setAdmin("ketum@jnukmi.com", ["Ketua Umum"]);
    mockEnvAdminEmails = ["env@jnukmi.com"];
    mockSupabaseClient = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          order: vi.fn().mockResolvedValue({
            data: [
              { id: "row-env", email: "  ENV@jnukmi.com  ", name: "Bidang Syiar", created_at: null },
              { id: "row-ketum", email: "ketum@jnukmi.com", name: "Ketua Umum", created_at: null },
            ],
            error: null,
          }),
          eq: vi.fn((_col: string, id: string) => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: id === "row-env" ? { email: "env@jnukmi.com" } : null,
              error: null,
            }),
          })),
        })),
      })),
    };

    const getRes = await adminsRoute.GET();
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    // Trimmed & deduplicated: exactly 2 rows, env row keeps Admin + Bidang Syiar
    expect(getJson.data.admins).toHaveLength(2);
    const envRow = getJson.data.admins.find((a: any) => a.isEnv);
    expect(envRow.roles).toEqual(["Admin", "Bidang Syiar"]);

    // Changing email of DB-backed .env row -> 400
    const renameEnvRes = await adminsRoute.PUT(
      jsonRequest("http://localhost/api/admin/admins", "PUT", {
        id: "row-env",
        email: "other@jnukmi.com",
        roles: ["Admin"],
      })
    );
    expect(renameEnvRes.status).toBe(400);

    // Nonexistent DB row -> 404
    const missingRes = await adminsRoute.PUT(
      jsonRequest("http://localhost/api/admin/admins", "PUT", {
        id: "row-missing",
        email: "other@jnukmi.com",
        roles: ["Bidang Media"],
      })
    );
    expect(missingRes.status).toBe(404);
  });
});
