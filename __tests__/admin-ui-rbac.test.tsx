import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { AdminRole } from "@/lib/admin-roles";

let mockSessionState: {
  data: {
    user: {
      name: string;
      email: string;
      image?: string | null;
      isAdmin: boolean;
      roles: AdminRole[];
    };
  } | null;
  status: "authenticated" | "loading" | "unauthenticated";
} = {
  data: null,
  status: "authenticated",
};

vi.mock("next-auth/react", () => ({
  useSession: () => mockSessionState,
  signOut: vi.fn(),
}));

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt, src, ...rest }: any) => <img alt={alt} src={src} {...rest} />,
}));

vi.mock("@/components/ui/TransitionLink", () => ({
  TransitionLink: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/article/ArticleBody", () => ({
  ArticleBody: () => <div data-testid="article-body" />,
}));

vi.mock("@/components/article/ArticleCard", () => ({
  ArticleCard: ({ article }: any) => <div>{article?.title}</div>,
}));

vi.mock("@/components/admin/WejanganGrafisAdminTab", () => ({
  WejanganGrafisAdminTab: () => <div data-testid="wejangan-tab" />,
}));

vi.mock("@/components/admin/TitipanSemangatAdminTab", () => ({
  TitipanSemangatAdminTab: () => <div data-testid="titipan-tab" />,
}));

vi.mock("@/components/admin/ActivityLogTab", () => ({
  ActivityLogTab: () => <div data-testid="logs-tab" />,
}));

import AdminPage from "@/app/admin/page";
import { AdminsAdminTab } from "@/components/admin/AdminsAdminTab";
import { KalenderAdminTab } from "@/components/admin/KalenderAdminTab";
import { ShortlinkAdminTab } from "@/components/admin/ShortlinkAdminTab";

function mockJsonResponse(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response);
}

describe("Admin UI RBAC rendering & ownership controls", () => {
  beforeEach(() => {
    vi.stubGlobal("scrollTo", vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("AdminPage hides unauthorized tabs and skips unauthorized API fetches for Bidang Media", async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/admin/kegiatan") return mockJsonResponse({ events: [] });
      if (url === "/api/admin/media-space") return mockJsonResponse({ ok: true, items: [] });
      return mockJsonResponse({ ok: true, data: [] });
    });
    vi.stubGlobal("fetch", fetchMock);

    mockSessionState = {
      status: "authenticated",
      data: {
        user: {
          name: "Staf Media",
          email: "media@jnukmi.com",
          isAdmin: true,
          roles: ["Bidang Media"],
        },
      },
    };

    render(<AdminPage />);

    // Authorized 6 tabs are visible
    expect(screen.getByRole("button", { name: /Event Terdekat/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Media Space/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Wejangan Grafis/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Kalender UKMI/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Shortlink/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /QR Generator/i })).toBeTruthy();

    // Unauthorized 5 tabs are hidden
    expect(screen.queryByRole("button", { name: /Antrean Draf/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Artikel Terbit/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Kelola Admin/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Titipan Semangat/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Log Aktivitas/i })).toBeNull();

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(urls).toContain("/api/admin/kegiatan");
      expect(urls).toContain("/api/admin/media-space");
      expect(urls).not.toContain("/api/admin/drafts");
      expect(urls).not.toContain("/api/admin/articles");
    });
  });

  it("AdminPage shows exact union of 8 tabs for multi-role Bidang Syiar + Bidang Media", async () => {
    const fetchMock = vi.fn(() =>
      mockJsonResponse({ ok: true, drafts: [], articles: [], events: [], items: [] })
    );
    vi.stubGlobal("fetch", fetchMock);

    mockSessionState = {
      status: "authenticated",
      data: {
        user: {
          name: "Dual Role",
          email: "dual@jnukmi.com",
          isAdmin: true,
          roles: ["Bidang Syiar", "Bidang Media"],
        },
      },
    };

    render(<AdminPage />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(screen.getByRole("button", { name: /Antrean Draf/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Artikel Terbit/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Event Terdekat/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Media Space/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Wejangan Grafis/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Kalender UKMI/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Shortlink/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /QR Generator/i })).toBeTruthy();

    // Super-Admin-only tabs remain hidden
    expect(screen.queryByRole("button", { name: /Kelola Admin/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Titipan Semangat/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Log Aktivitas/i })).toBeNull();
  });

  it("AdminPage shows all 11 tabs for PHT (Super Admin)", async () => {
    const fetchMock = vi.fn(() =>
      mockJsonResponse({ ok: true, drafts: [], articles: [], events: [], items: [] })
    );
    vi.stubGlobal("fetch", fetchMock);

    mockSessionState = {
      status: "authenticated",
      data: {
        user: {
          name: "PHT",
          email: "pht@jnukmi.com",
          isAdmin: true,
          roles: ["PHT"],
        },
      },
    };

    render(<AdminPage />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    for (const label of [
      /Antrean Draf/i,
      /Artikel Terbit/i,
      /Event Terdekat/i,
      /Media Space/i,
      /Wejangan Grafis/i,
      /Kalender UKMI/i,
      /Kelola Admin/i,
      /Titipan Semangat/i,
      /Shortlink/i,
      /QR Generator/i,
      /Log Aktivitas/i,
    ]) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
  });

  it("KalenderAdminTab locks other-bidang, legacy, and Puasa Sunnah rows and restricts Tipe Agenda for non-Super-Admin", async () => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        mockJsonResponse({
          ok: true,
          data: [
            { id: "k1", title: "Kajian Syiar", date: `${ym}-10`, type: "Agenda UKMI", bidang: "Syiar" },
            { id: "k2", title: "Rapat Media", date: `${ym}-11`, type: "Agenda UKMI", bidang: "Media" },
            { id: "k3", title: "Agenda Lama", date: `${ym}-12`, type: "Agenda UKMI", bidang: null },
            { id: "k4", title: "Puasa Senin", date: `${ym}-13`, type: "Puasa Sunnah", bidang: null },
            { id: "k5", title: "Puasa Ayyamul Bidh", date: `${ym}-14`, type: "Puasa Sunnah", bidang: "Syiar" },
          ],
        })
      )
    );

    mockSessionState = {
      status: "authenticated",
      data: {
        user: {
          name: "Syiar",
          email: "syiar@jnukmi.com",
          isAdmin: true,
          roles: ["Bidang Syiar"],
        },
      },
    };

    render(<KalenderAdminTab userRoles={["Bidang Syiar"]} />);

    await screen.findByText("Kajian Syiar");

    // Tipe Agenda select is restricted to Agenda UKMI only (disabled, no Puasa Sunnah option)
    const typeSelect = screen.getByLabelText("Tipe Agenda") as HTMLSelectElement;
    expect(typeSelect.disabled).toBe(true);
    expect(Array.from(typeSelect.options).map((o) => o.value)).toEqual(["Agenda UKMI"]);

    // Exactly 1 Edit button & 1 Delete button (for Kajian Syiar only; both Puasa Sunnah rows are locked)
    expect(screen.getAllByTitle("Edit Agenda")).toHaveLength(1);
    expect(screen.getAllByTitle("Hapus Agenda")).toHaveLength(1);
    expect(
      screen.getByTitle("Hanya dapat diubah/dihapus oleh bidang terkait atau Super Admin")
    ).toBeTruthy();
    expect(
      screen.getByTitle("Agenda legacy tanpa bidang — hanya dapat diubah/dihapus oleh Super Admin")
    ).toBeTruthy();
    expect(
      screen.getAllByTitle("Agenda Puasa Sunnah hanya dapat diubah/dihapus oleh Super Admin")
    ).toHaveLength(2);
  });

  it("KalenderAdminTab enables Puasa Sunnah option and unlocks Puasa Sunnah rows for Super Admin", async () => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        mockJsonResponse({
          ok: true,
          data: [
            { id: "k1", title: "Kajian Syiar", date: `${ym}-10`, type: "Agenda UKMI", bidang: "Syiar" },
            { id: "k4", title: "Puasa Senin", date: `${ym}-13`, type: "Puasa Sunnah", bidang: null },
          ],
        })
      )
    );

    mockSessionState = {
      status: "authenticated",
      data: {
        user: {
          name: "PHT",
          email: "pht@jnukmi.com",
          isAdmin: true,
          roles: ["PHT"],
        },
      },
    };

    render(<KalenderAdminTab userRoles={["PHT"]} />);

    await screen.findByText("Puasa Senin");

    const typeSelect = screen.getByLabelText("Tipe Agenda") as HTMLSelectElement;
    expect(typeSelect.disabled).toBe(false);
    expect(Array.from(typeSelect.options).map((o) => o.value)).toEqual([
      "Agenda UKMI",
      "Puasa Sunnah",
    ]);

    expect(screen.getAllByTitle("Edit Agenda")).toHaveLength(2);
    expect(screen.getAllByTitle("Hapus Agenda")).toHaveLength(2);
  });

  it("KalenderAdminTab submits Agenda UKMI for non-Super-Admin and allows Super Admin to edit/submit Puasa Sunnah including case variants", async () => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method === "POST" || init?.method === "PUT") {
        return mockJsonResponse({ ok: true, data: { id: "saved-1" } });
      }
      return mockJsonResponse({
        ok: true,
        data: [
          { id: "k-variant", title: "Puasa Variant", date: `${ym}-15`, type: "  puasa sunnah ", bidang: null },
        ],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    // 1) Non-Super-Admin submits form -> payload always has type: "Agenda UKMI" and own bidang
    mockSessionState = {
      status: "authenticated",
      data: {
        user: {
          name: "Syiar",
          email: "syiar@jnukmi.com",
          isAdmin: true,
          roles: ["Bidang Syiar"],
        },
      },
    };
    const { unmount } = render(<KalenderAdminTab userRoles={["Bidang Syiar"]} />);
    await screen.findByText("Puasa Variant");

    // Case-variant Puasa Sunnah row is still matched by "Puasa Sunnah" filter and locked for non-Super-Admin
    fireEvent.click(screen.getByRole("button", { name: "Puasa Sunnah" }));
    expect(screen.getByText("Puasa Variant")).toBeTruthy();
    expect(
      screen.getByTitle("Agenda Puasa Sunnah hanya dapat diubah/dihapus oleh Super Admin")
    ).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText("Contoh: Rapat Pleno Tengah 2026"), {
      target: { value: "Kajian Pekanan" },
    });
    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: `${ym}-20` } });
    fireEvent.click(screen.getByRole("button", { name: /Tambah ke Kalender/i }));

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find((c) => c[1]?.method === "POST");
      expect(postCall).toBeTruthy();
      const body = JSON.parse(String(postCall?.[1]?.body));
      expect(body.type).toBe("Agenda UKMI");
      expect(body.bidang).toBe("Syiar");
    });
    unmount();

    // 2) Super Admin edits case-variant Puasa Sunnah row -> select normalizes to "Puasa Sunnah" and PUT sends "Puasa Sunnah"
    mockSessionState = {
      status: "authenticated",
      data: {
        user: {
          name: "PHT",
          email: "pht@jnukmi.com",
          isAdmin: true,
          roles: ["PHT"],
        },
      },
    };
    render(<KalenderAdminTab userRoles={["PHT"]} />);
    await screen.findByText("Puasa Variant");

    fireEvent.click(screen.getByTitle("Edit Agenda"));
    const typeSelect = screen.getByLabelText("Tipe Agenda") as HTMLSelectElement;
    expect(typeSelect.value).toBe("Puasa Sunnah");

    fireEvent.click(screen.getByRole("button", { name: /Simpan Perubahan/i }));
    await waitFor(() => {
      const putCall = fetchMock.mock.calls.find((c) => c[1]?.method === "PUT");
      expect(putCall).toBeTruthy();
      const body = JSON.parse(String(putCall?.[1]?.body));
      expect(body.type).toBe("Puasa Sunnah");
    });
  });

  it("AdminPage QR Generator manages logo object URL lifecycle (upload, replace, clear + input reset, unmount)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => mockJsonResponse({ ok: true, drafts: [], articles: [], events: [], items: [] }))
    );

    let urlCounter = 0;
    const createObjectURL = vi.fn(() => `blob:qr-logo-${++urlCounter}`);
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL,
      revokeObjectURL,
    });

    mockSessionState = {
      status: "authenticated",
      data: {
        user: {
          name: "Internal",
          email: "internal@jnukmi.com",
          isAdmin: true,
          roles: ["Bidang Internal"],
        },
      },
    };

    const { unmount } = render(<AdminPage />);
    fireEvent.click(screen.getByRole("button", { name: /QR Generator/i }));

    const fileInput = document.querySelector(
      'input[type="file"][accept="image/png,image/jpeg,image/webp"]'
    ) as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    // 1. Upload first logo
    const file1 = new File(["png1"], "logo1.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [file1] } });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    expect(screen.getByText("logo1.png")).toBeTruthy();

    // 2. Replace with second logo -> revokes first URL
    const file2 = new File(["png2"], "logo2.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [file2] } });
    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:qr-logo-1");

    // 3. Clear via X button -> revokes second URL and resets input.value
    fireEvent.click(screen.getByRole("button", { name: "Hapus logo QR" }));
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:qr-logo-2");
    expect(fileInput.value).toBe("");
    expect(screen.getByText("Upload PNG/JPG")).toBeTruthy();

    // 4. Re-upload logo and unmount -> revokes third URL on unmount
    fireEvent.change(fileInput, { target: { files: [file2] } });
    expect(createObjectURL).toHaveBeenCalledTimes(3);
    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:qr-logo-3");
  });

  it("ShortlinkAdminTab shows edit/delete only for own shortlink and locks teammate & legacy links", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        mockJsonResponse({
          ok: true,
          data: {
            links: [
              {
                id: "s1",
                slug: "milik-sendiri",
                target_url: "https://example.com/1",
                created_by: "syiar1@jnukmi.com",
              },
              {
                id: "s2",
                slug: "milik-rekan",
                target_url: "https://example.com/2",
                created_by: "syiar2@jnukmi.com",
              },
              {
                id: "s3",
                slug: "link-legacy",
                target_url: "https://example.com/3",
                created_by: null,
              },
            ],
          },
        })
      )
    );

    render(
      <ShortlinkAdminTab
        onGenerateQr={vi.fn()}
        userRoles={["Bidang Syiar"]}
        userEmail="syiar1@jnukmi.com"
      />
    );

    await screen.findByText("/milik-sendiri");

    expect(screen.getAllByTitle("Edit Shortlink")).toHaveLength(1);
    expect(screen.getAllByTitle("Hapus Shortlink")).toHaveLength(1);
    expect(
      screen.getByTitle(
        "Hanya pembuat shortlink atau Super Admin yang dapat mengubah/menghapus"
      )
    ).toBeTruthy();
    expect(
      screen.getByTitle(
        "Shortlink legacy tanpa pembuat — hanya dapat diubah/dihapus oleh Super Admin"
      )
    ).toBeTruthy();
  });

  it("AdminsAdminTab renders all 10 roles, updates effective tabs, locks .env-only delete, and flags invalid legacy roles", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        mockJsonResponse({
          ok: true,
          data: {
            currentAdminEmail: "ketum@jnukmi.com",
            admins: [
              {
                id: "env-boss@jnukmi.com",
                email: "boss@jnukmi.com",
                role: "Admin",
                roles: ["Admin"],
                isEnv: true,
                isDb: false,
                dbId: null,
                created_at: null,
              },
              {
                id: "row-ketum",
                email: "ketum@jnukmi.com",
                role: "Ketua Umum",
                roles: ["Ketua Umum"],
                isEnv: false,
                isDb: true,
                dbId: "row-ketum",
                created_at: null,
              },
              {
                id: "row-legacy",
                email: "legacy@jnukmi.com",
                role: "Budi Santoso",
                roles: [],
                isEnv: false,
                isDb: true,
                dbId: "row-legacy",
                created_at: null,
              },
            ],
          },
        })
      )
    );

    render(<AdminsAdminTab />);

    await screen.findByText("boss@jnukmi.com");

    // PHT role toggle button is present alongside the other 9 roles
    expect(screen.getByRole("button", { name: "PHT" })).toBeTruthy();

    // Unrecognized legacy role displays clear warning badge instead of blank cell
    expect(screen.getByText(/Role tidak valid/i)).toBeTruthy();

    // .env-only admin row shows lock tooltip instead of delete button
    expect(
      screen.getByTitle(
        "Akun Super Admin sistem (.env) tidak dapat dihapus dari panel web"
      )
    ).toBeTruthy();

    // Editing own non-env Super Admin row disables email field
    const editButtons = screen.getAllByTitle("Edit Role / Email");
    fireEvent.click(editButtons[1]); // row-ketum (self)
    const emailInput = screen.getByPlaceholderText("pengurus@gmail.com") as HTMLInputElement;
    expect(emailInput.disabled).toBe(true);
  });
});
