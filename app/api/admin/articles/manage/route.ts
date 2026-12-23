import { NextResponse } from "next/server";
import { createClient } from "next-sanity";
import { requireAdminPermission } from "@/lib/auth";
import { logAdminActivity } from "@/lib/admin-log";
import {
  apiOk,
  apiBadRequest,
  apiServerError,
  apiNotFound,
  apiServiceUnavailable,
} from "@/lib/api-response";
import {
  ManageGetQuerySchema,
  ArticleUpdateSchema,
  ArticleDeleteSchema,
} from "@/lib/schemas";
import { sanitizeArticleContent } from "@/lib/sanitize-content";

function getWriteClient(token: string) {
  return createClient({
    projectId: "ksc63oa8",
    dataset: "production",
    apiVersion: "2024-01-01",
    token,
    useCdn: false,
  });
}

// ── GET: fetch single article by Sanity ID (admin gated) ─────────
export async function GET(request: Request) {
  const authResult = await requireAdminPermission("terbit");
  if (!authResult.ok) return authResult.response;

  const { searchParams } = new URL(request.url);
  const parsed = ManageGetQuerySchema.safeParse({
    id: searchParams.get("id"),
  });
  if (!parsed.success) return apiBadRequest("ID artikel tidak valid.");

  const token = process.env.SANITY_WRITE_TOKEN;
  if (!token) {
    return apiServiceUnavailable("SANITY_WRITE_TOKEN belum dikonfigurasi.");
  }

  try {
    const writeClient = getWriteClient(token);
    const article = await writeClient.fetch(
      `*[_type == "article" && _id == $id][0] {
        _id,
        title,
        "slug": slug.current,
        category,
        excerpt,
        content,
        coverImage,
        publishedAt,
        author
      }`,
      { id: parsed.data.id }
    );
    if (!article) return apiNotFound("Artikel tidak ditemukan.");
    return NextResponse.json({ article });
  } catch (err: any) {
    console.error("[admin/articles/manage GET]", err?.message);
    return apiServerError("Gagal mengambil artikel.");
  }
}

// ── PUT: update article (admin gated) ────────────────────────────
export async function PUT(request: Request) {
  const authResult = await requireAdminPermission("terbit");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiBadRequest("Body bukan JSON valid.");
  }

  const parsed = ArticleUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiBadRequest(
      "Validasi gagal: " + parsed.error.issues.map((i) => i.message).join("; ")
    );
  }
  const { id, title, category, excerpt, content, author, publishedAt, coverImage } = parsed.data;

  const token = process.env.SANITY_WRITE_TOKEN;
  if (!token) {
    return apiServiceUnavailable("SANITY_WRITE_TOKEN belum dikonfigurasi.");
  }

  try {
    const writeClient = getWriteClient(token);
    const patchData: Record<string, unknown> = {
      title,
      category,
      excerpt,
      content: sanitizeArticleContent(content),
    };
    if (author !== undefined) patchData.author = author;
    if (publishedAt !== undefined) patchData.publishedAt = publishedAt;

    // Sanitize / structure coverImage input.
    if (coverImage !== undefined) {
      if (coverImage === null) {
        patchData.coverImage = null;
      } else if (typeof coverImage === "object" && "assetId" in coverImage) {
        patchData.coverImage = {
          _type: "image",
          asset: {
            _type: "reference",
            _ref: coverImage.assetId,
          },
        };
      } else if (typeof coverImage === "string") {
        const trimmed = coverImage.trim();
        if (trimmed.startsWith("data:image/") || /^https?:\/\//.test(trimmed)) {
          patchData.coverImage = trimmed;
        } else {
          return apiBadRequest("Format coverImage tidak valid.");
        }
      } else {
        return apiBadRequest("Format coverImage tidak dikenal.");
      }
    }

    // FIX: actually dispatch the patch to Sanity.
    await writeClient.patch(id).set(patchData).commit();

    // Log activity
    await logAdminActivity({
      admin_email: admin.email || "unknown",
      admin_name: admin.name || null,
      action: "update_article",
      target_type: "artikel",
      target_id: id,
      target_name: title || null,
    });

    return apiOk("Artikel berhasil diperbarui.");
  } catch (err: any) {
    console.error("[admin/articles/manage PUT]", err?.message);
    return apiServerError("Gagal memperbarui artikel.");
  }
}

// ── DELETE: delete article (admin gated) ─────────────────────────
export async function DELETE(request: Request) {
  const authResult = await requireAdminPermission("terbit");
  if (!authResult.ok) return authResult.response;
  const { admin } = authResult;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiBadRequest("Body bukan JSON valid.");
  }

  const parsed = ArticleDeleteSchema.safeParse(body);
  if (!parsed.success) return apiBadRequest("ID artikel tidak valid.");

  const token = process.env.SANITY_WRITE_TOKEN;
  if (!token) {
    return apiServiceUnavailable("SANITY_WRITE_TOKEN belum dikonfigurasi.");
  }

  try {
    const writeClient = getWriteClient(token);
    await writeClient.delete(parsed.data.id);

    // Log activity
    await logAdminActivity({
      admin_email: admin.email || "unknown",
      admin_name: admin.name || null,
      action: "delete_article",
      target_type: "artikel",
      target_id: parsed.data.id,
    });

    return apiOk("Artikel berhasil dihapus.");
  } catch (err: any) {
    console.error("[admin/articles/manage DELETE]", err?.message);
    return apiServerError("Gagal menghapus artikel.");
  }
}
