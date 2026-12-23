import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { promises as fs } from "fs";
import path from "path";
import { createClient } from "next-sanity";
import { randomUUID } from "node:crypto";

import { requireAdminPermission } from "@/lib/auth";
import { logAdminActivity } from "@/lib/admin-log";
import {
  apiOk,
  apiBadRequest,
  apiServerError,
  apiNotFound,
} from "@/lib/api-response";
import {
  WejanganGrafisCreateSchema,
  WejanganGrafisUpdateSchema,
  WejanganGrafisDeleteQuerySchema,
} from "@/lib/schemas";
import type { WejanganGrafisItem } from "@/lib/types";
import {
  WEJANGAN_GRAFIS_LIST_QUERY,
  getWejanganGrafisFromSanity,
} from "@/lib/sanity";
import {
  WEJANGAN_ALLOWED_MIME_TYPES,
  WEJANGAN_MAX_UPLOAD_BYTES,
  optimizeWejanganImage,
} from "@/lib/wejangan-image";

const itemsFilePath = path.join(
  process.cwd(),
  "content",
  "wejangan-grafis",
  "main.json"
);
const uploadDir = path.join(process.cwd(), "public", "wejangan-grafis");

function getSanityWriteClient() {
  const token = process.env.SANITY_WRITE_TOKEN;
  if (!token) return null;
  return createClient({
    projectId: "ksc63oa8",
    dataset: "production",
    apiVersion: "2024-01-01",
    token,
    useCdn: false,
  });
}

async function readLocalItems(): Promise<WejanganGrafisItem[]> {
  try {
    const raw = await fs.readFile(itemsFilePath, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLocalItems(items: WejanganGrafisItem[]) {
  await fs.mkdir(path.dirname(itemsFilePath), { recursive: true });
  await fs.writeFile(itemsFilePath, JSON.stringify(items, null, 2), "utf-8");
}

function sanitizeCategory(raw: string): string {
  return raw.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

function validateUploadFile(
  value: FormDataEntryValue | null,
  required: boolean
): { valid: true; file: File | null } | { valid: false; message: string } {
  if (!(value instanceof File) || value.size === 0) {
    if (required) {
      return { valid: false, message: "Poster gambar wajib diunggah." };
    }
    return { valid: true, file: null };
  }

  if (
    !WEJANGAN_ALLOWED_MIME_TYPES.includes(
      value.type as (typeof WEJANGAN_ALLOWED_MIME_TYPES)[number]
    )
  ) {
    return {
      valid: false,
      message: "Format gambar harus JPG, PNG, atau WEBP.",
    };
  }

  if (value.size > WEJANGAN_MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      message: "Ukuran file gambar maksimal 4MB.",
    };
  }

  return { valid: true, file: value };
}

function isLocalItemId(id: string): boolean {
  return id.startsWith("wejangan-local-");
}

// ── GET: ambil semua Wejangan Grafis untuk panel admin (admin gated) ──
export async function GET() {
  const authResult = await requireAdminPermission("wejangan");
  if (!authResult.ok) return authResult.response;

  const sanityClient = getSanityWriteClient();
  let sanityItems: WejanganGrafisItem[] = [];

  if (sanityClient) {
    try {
      sanityItems = await sanityClient.fetch(
        WEJANGAN_GRAFIS_LIST_QUERY,
        {},
        { cache: "no-store" }
      );
    } catch {
      sanityItems = await getWejanganGrafisFromSanity();
    }
  } else {
    sanityItems = await getWejanganGrafisFromSanity();
  }

  if (sanityItems.length > 0) {
    return NextResponse.json({
      ok: true,
      source: "sanity",
      items: sanityItems,
      data: sanityItems,
    });
  }

  const localItems = await readLocalItems();
  return NextResponse.json({
    ok: true,
    source: "local",
    items: localItems,
    data: localItems,
  });
}

// ── POST: tambah Wejangan Grafis baru (admin gated, konversi otomatis ke WebP) ──
export async function POST(req: Request) {
  const authResult = await requireAdminPermission("wejangan");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return apiBadRequest("Body bukan form-data valid.");
  }

  const parsed = WejanganGrafisCreateSchema.safeParse({
    category: formData.get("category") ?? "",
    creatorInstagram: formData.get("creatorInstagram") ?? "",
  });

  if (!parsed.success) {
    return apiBadRequest(
      "Validasi gagal: " + parsed.error.issues.map((i) => i.message).join("; ")
    );
  }

  const category = sanitizeCategory(parsed.data.category);
  if (!category) {
    return apiBadRequest("Kategori tidak boleh kosong.");
  }
  const creatorInstagram = parsed.data.creatorInstagram;

  const fileCheck = validateUploadFile(formData.get("image"), true);
  if (!fileCheck.valid || !fileCheck.file) {
    return apiBadRequest(fileCheck.valid ? "Poster gambar wajib diunggah." : fileCheck.message);
  }

  let optimized: Awaited<ReturnType<typeof optimizeWejanganImage>>;
  try {
    const rawBuffer = Buffer.from(await fileCheck.file.arrayBuffer());
    optimized = await optimizeWejanganImage(rawBuffer);
  } catch (err) {
    console.error("[admin/wejangan-grafis POST] image optimize failed:", err);
    return apiBadRequest("File gambar rusak atau tidak dapat diproses.");
  }

  const sanityClient = getSanityWriteClient();

  if (sanityClient) {
    try {
      const asset = await sanityClient.assets.upload("image", optimized.webpBuffer, {
        filename: `wejangan-${randomUUID()}.webp`,
        contentType: "image/webp",
      });

      const created = await sanityClient.create({
        _type: "wejanganGrafis",
        category,
        creatorInstagram,
        image: {
          _type: "image",
          asset: { _type: "reference", _ref: asset._id },
        },
        createdAt: new Date().toISOString(),
      });

      revalidatePath("/wejangan-grafis");

      await logAdminActivity({
        admin_email: admin.email || "unknown",
        admin_name: admin.name || null,
        action: "create_wejangan",
        target_type: "wejangan_grafis",
        target_id: created._id,
        target_name: `${category} (@${creatorInstagram})`,
      });

      return apiOk(
        "Wejangan Grafis berhasil ditambahkan & dikonversi ke WebP!",
        created
      );
    } catch (err: unknown) {
      console.error(
        "[admin/wejangan-grafis POST]",
        err instanceof Error ? err.message : err
      );
      return apiServerError("Gagal menyimpan Wejangan Grafis ke Sanity CMS.");
    }
  }

  // Fallback lokal
  const filename = `wejangan-${randomUUID()}.webp`;
  const newItem: WejanganGrafisItem = {
    id: `wejangan-local-${randomUUID()}`,
    category,
    creatorInstagram,
    imageUrl: `/wejangan-grafis/${filename}`,
    lqip: optimized.lqip,
    createdAt: new Date().toISOString(),
  };

  let items: WejanganGrafisItem[];
  try {
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, filename), optimized.webpBuffer);
    items = await readLocalItems();
    items.unshift(newItem);
    await writeLocalItems(items);
  } catch (err: unknown) {
    console.error(
      "[admin/wejangan-grafis POST local]",
      err instanceof Error ? err.message : err
    );
    return apiServerError(
      "Gagal menyimpan ke penyimpanan lokal. Pastikan SANITY_WRITE_TOKEN aktif di environment produksi."
    );
  }

  revalidatePath("/wejangan-grafis");

  await logAdminActivity({
    admin_email: admin.email || "unknown",
    admin_name: admin.name || null,
    action: "create_wejangan",
    target_type: "wejangan_grafis",
    target_id: newItem.id,
    target_name: `${category} (@${creatorInstagram})`,
  });

  return NextResponse.json({
    ok: true,
    message: "Wejangan Grafis berhasil ditambahkan & dikonversi ke WebP!",
    items,
    data: newItem,
  });
}

// ── PUT: edit Wejangan Grafis (kategori, @creator, opsional ganti gambar) ──
export async function PUT(req: Request) {
  const authResult = await requireAdminPermission("wejangan");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return apiBadRequest("Body bukan form-data valid.");
  }

  const parsed = WejanganGrafisUpdateSchema.safeParse({
    id: formData.get("id") ?? "",
    category: formData.get("category") ?? "",
    creatorInstagram: formData.get("creatorInstagram") ?? "",
  });

  if (!parsed.success) {
    return apiBadRequest(
      "Validasi gagal: " + parsed.error.issues.map((i) => i.message).join("; ")
    );
  }

  const itemId = parsed.data.id;
  const category = sanitizeCategory(parsed.data.category);
  if (!category) {
    return apiBadRequest("Kategori tidak boleh kosong.");
  }
  const creatorInstagram = parsed.data.creatorInstagram;

  const fileCheck = validateUploadFile(formData.get("image"), false);
  if (!fileCheck.valid) {
    return apiBadRequest(fileCheck.message);
  }

  let optimized: Awaited<ReturnType<typeof optimizeWejanganImage>> | null = null;
  if (fileCheck.file) {
    try {
      const rawBuffer = Buffer.from(await fileCheck.file.arrayBuffer());
      optimized = await optimizeWejanganImage(rawBuffer);
    } catch (err) {
      console.error("[admin/wejangan-grafis PUT] image optimize failed:", err);
      return apiBadRequest("File gambar rusak atau tidak dapat diproses.");
    }
  }

  const sanityClient = getSanityWriteClient();

  if (sanityClient && !isLocalItemId(itemId)) {
    try {
      const existing = await sanityClient.fetch<{ _id: string } | null>(
        `*[_id == $id && _type == "wejanganGrafis"][0]{ _id }`,
        { id: itemId },
        { cache: "no-store" }
      );
      if (!existing) {
        return apiNotFound("Wejangan Grafis tidak ditemukan.");
      }

      const patchData: Record<string, unknown> = {
        category,
        creatorInstagram,
      };

      if (optimized) {
        const asset = await sanityClient.assets.upload("image", optimized.webpBuffer, {
          filename: `wejangan-${randomUUID()}.webp`,
          contentType: "image/webp",
        });
        patchData.image = {
          _type: "image",
          asset: { _type: "reference", _ref: asset._id },
        };
      }

      const updated = await sanityClient.patch(itemId).set(patchData).commit();
      revalidatePath("/wejangan-grafis");

      await logAdminActivity({
        admin_email: admin.email || "unknown",
        admin_name: admin.name || null,
        action: "update_wejangan",
        target_type: "wejangan_grafis",
        target_id: itemId,
        target_name: `${category} (@${creatorInstagram})`,
      });

      return apiOk("Wejangan Grafis berhasil diperbarui di Sanity CMS!", updated);
    } catch (err: unknown) {
      console.error(
        "[admin/wejangan-grafis PUT]",
        err instanceof Error ? err.message : err
      );
      return apiServerError("Gagal memperbarui Wejangan Grafis di Sanity CMS.");
    }
  }

  // Fallback lokal
  const items = await readLocalItems();
  const idx = items.findIndex((i) => i.id === itemId);
  if (idx === -1) return apiNotFound("Wejangan Grafis tidak ditemukan.");

  let imageUrl = items[idx].imageUrl;
  let lqip = items[idx].lqip;

  try {
    if (optimized) {
      const filename = `wejangan-${randomUUID()}.webp`;
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, filename), optimized.webpBuffer);

      if (
        imageUrl.startsWith("/wejangan-grafis/") &&
        imageUrl !== `/wejangan-grafis/${filename}`
      ) {
        const safeOldFile = path.basename(imageUrl);
        try {
          await fs.unlink(path.join(uploadDir, safeOldFile));
        } catch {}
      }
      imageUrl = `/wejangan-grafis/${filename}`;
      lqip = optimized.lqip;
    }

    items[idx] = {
      ...items[idx],
      category,
      creatorInstagram,
      imageUrl,
      lqip,
    };
    await writeLocalItems(items);
  } catch (err: unknown) {
    console.error(
      "[admin/wejangan-grafis PUT local]",
      err instanceof Error ? err.message : err
    );
    return apiServerError(
      "Gagal memperbarui data lokal. Pastikan SANITY_WRITE_TOKEN aktif di environment produksi."
    );
  }

  revalidatePath("/wejangan-grafis");

  await logAdminActivity({
    admin_email: admin.email || "unknown",
    admin_name: admin.name || null,
    action: "update_wejangan",
    target_type: "wejangan_grafis",
    target_id: itemId,
    target_name: `${category} (@${creatorInstagram})`,
  });

  return NextResponse.json({
    ok: true,
    message: "Wejangan Grafis berhasil diperbarui!",
    items,
    data: items[idx],
  });
}

// ── DELETE: hapus Wejangan Grafis (admin gated) ──
export async function DELETE(req: Request) {
  const authResult = await requireAdminPermission("wejangan");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  const { searchParams } = new URL(req.url);
  const parsed = WejanganGrafisDeleteQuerySchema.safeParse({
    id: searchParams.get("id") ?? "",
  });
  if (!parsed.success) {
    return apiBadRequest("ID Wejangan Grafis tidak valid.");
  }

  const itemId = parsed.data.id;
  const sanityClient = getSanityWriteClient();

  if (sanityClient && !isLocalItemId(itemId)) {
    try {
      const existing = await sanityClient.fetch<{ _id: string } | null>(
        `*[_id == $id && _type == "wejanganGrafis"][0]{ _id }`,
        { id: itemId },
        { cache: "no-store" }
      );
      if (!existing) {
        return apiNotFound("Wejangan Grafis tidak ditemukan.");
      }

      await sanityClient.delete(itemId);
      revalidatePath("/wejangan-grafis");

      await logAdminActivity({
        admin_email: admin.email || "unknown",
        admin_name: admin.name || null,
        action: "delete_wejangan",
        target_type: "wejangan_grafis",
        target_id: itemId,
      });

      return apiOk("Wejangan Grafis berhasil dihapus dari Sanity CMS.");
    } catch (err: unknown) {
      console.error(
        "[admin/wejangan-grafis DELETE]",
        err instanceof Error ? err.message : err
      );
      return apiServerError("Gagal menghapus Wejangan Grafis dari Sanity CMS.");
    }
  }

  const items = await readLocalItems();
  const target = items.find((i) => i.id === itemId);
  if (!target) return apiNotFound("Wejangan Grafis tidak ditemukan.");

  const updatedItems = items.filter((i) => i.id !== itemId);
  try {
    if (target.imageUrl.startsWith("/wejangan-grafis/")) {
      const safeFile = path.basename(target.imageUrl);
      try {
        await fs.unlink(path.join(uploadDir, safeFile));
      } catch {}
    }
    await writeLocalItems(updatedItems);
  } catch (err: unknown) {
    console.error(
      "[admin/wejangan-grafis DELETE local]",
      err instanceof Error ? err.message : err
    );
    return apiServerError(
      "Gagal menghapus data lokal. Pastikan SANITY_WRITE_TOKEN aktif di environment produksi."
    );
  }

  revalidatePath("/wejangan-grafis");

  await logAdminActivity({
    admin_email: admin.email || "unknown",
    admin_name: admin.name || null,
    action: "delete_wejangan",
    target_type: "wejangan_grafis",
    target_id: itemId,
    target_name: `${target.category} (@${target.creatorInstagram})`,
  });

  return NextResponse.json({
    ok: true,
    message: "Wejangan Grafis berhasil dihapus.",
    items: updatedItems,
    data: updatedItems,
  });
}
