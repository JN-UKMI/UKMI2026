// Sanity client & GROQ query utilities
import { cache } from "react"
import { createClient, defineQuery } from "next-sanity"
import { createImageUrlBuilder } from "@sanity/image-url"
import type { SanityImageSource } from "@sanity/image-url"

import type { Article } from "./types"

export const client = createClient({
  projectId: "ksc63oa8",
  dataset: "production",
  apiVersion: "2024-01-01",
  useCdn: true,
  perspective: "published",
})

// Write client for mutations (create, update, delete)
export const writeClient = createClient({
  projectId: "ksc63oa8",
  dataset: "production",
  apiVersion: "2024-01-01",
  token: process.env.SANITY_WRITE_TOKEN,
  useCdn: false,
})

const builder = createImageUrlBuilder(client)

export function urlFor(source: SanityImageSource) {
  return builder.image(source)
}

// ── GROQ Queries ──────────────────────────────────────────────

/** Fetch all articles, newest first. Omits `content` for list views. */
export const ARTICLES_LIST_QUERY = defineQuery(/* groq */ `*[_type == "article" && defined(slug.current)] | order(publishedAt desc) {
  title,
  "slug": slug.current,
  category,
  coverImage,
  excerpt,
  publishedAt,
  author,
  tags,
  featured,
  seoTitle,
  seoDescription,
  seoNoIndex
}`)

/** Fetch a single article by its slug (includes `content`). */
export const ARTICLE_BY_SLUG_QUERY = defineQuery(/* groq */ `*[_type == "article" && slug.current == $slug][0] {
  title,
  "slug": slug.current,
  category,
  coverImage,
  excerpt,
  content,
  publishedAt,
  author,
  tags,
  featured,
  seoTitle,
  seoDescription,
  seoNoIndex
}`)

/** Fetch featured articles, newest first. */
export const FEATURED_ARTICLES_QUERY = defineQuery(/* groq */ `*[_type == "article" && featured == true && defined(slug.current)] | order(publishedAt desc) {
  title,
  "slug": slug.current,
  category,
  coverImage,
  excerpt,
  publishedAt,
  author,
  tags,
  featured,
  seoTitle,
  seoDescription,
  seoNoIndex
}`)

/** Fetch articles by category, newest first. */
export const ARTICLES_BY_CATEGORY_QUERY = defineQuery(/* groq */ `*[_type == "article" && category == $category && defined(slug.current)] | order(publishedAt desc) {
  title,
  "slug": slug.current,
  category,
  coverImage,
  excerpt,
  publishedAt,
  author,
  tags,
  featured,
  seoTitle,
  seoDescription,
  seoNoIndex
}`)

// ── Typed Results ─────────────────────────────────────────────

export type ArticleListItem = Pick<
  Article,
  | "title"
  | "slug"
  | "category"
  | "coverImage"
  | "excerpt"
  | "publishedAt"
  | "author"
  | "tags"
  | "featured"
>

export type ArticlesListResult = ArticleListItem[]

export type ArticleBySlugResult = Article | null

// ── Helper Wrappers (React.cache deduplicates per-request + Next ISR cache) ──

const SANITY_FETCH_OPTIONS = { next: { revalidate: 300 } };

export const getArticles = cache(async (): Promise<ArticlesListResult> => {
  return client.fetch(ARTICLES_LIST_QUERY, {}, SANITY_FETCH_OPTIONS)
})

export const getArticleBySlug = cache(
  async (slug: string): Promise<ArticleBySlugResult> => {
    return client.fetch(ARTICLE_BY_SLUG_QUERY, { slug }, SANITY_FETCH_OPTIONS)
  }
)

export const getFeaturedArticles = cache(async (): Promise<ArticlesListResult> => {
  return client.fetch(FEATURED_ARTICLES_QUERY, {}, SANITY_FETCH_OPTIONS)
})

export const getArticlesByCategory = cache(
  async (category: Article["category"]): Promise<ArticlesListResult> => {
    return client.fetch(ARTICLES_BY_CATEGORY_QUERY, { category }, SANITY_FETCH_OPTIONS)
  }
)

// ── Kegiatan Seru (Event Terdekat) Queries ──────────────────────

export const KEGIATAN_LIST_QUERY = defineQuery(/* groq */ `*[_type == "kegiatan"] | order(createdAt desc) {
  "id": _id,
  title,
  date,
  dayBadge,
  monthBadge,
  location,
  bidang,
  description,
  "posterUrl": poster.asset->url,
  instagramUrl,
  createdAt
}`)

export const getKegiatanSeruFromSanity = cache(async (): Promise<import("./types").KegiatanSeruItem[]> => {
  try {
    return await client.fetch(KEGIATAN_LIST_QUERY, {}, SANITY_FETCH_OPTIONS);
  } catch {
    return [];
  }
})

// ── Media Space (Bento Grid Beranda) Queries ────────────────────────

export const MEDIA_SPACE_LIST_QUERY = defineQuery(/* groq */ `*[_type == "mediaPost"] | order(createdAt desc) {
  "id": _id,
  title,
  description,
  "imageUrl": image.asset->url,
  instagramUrl,
  createdAt
}`)

export const getMediaSpaceFromSanity = cache(async (): Promise<import("./types").MediaSpaceItem[]> => {
  try {
    return await client.fetch(MEDIA_SPACE_LIST_QUERY, {}, SANITY_FETCH_OPTIONS);
  } catch {
    return [];
  }
})

// ── Wejangan Grafis (Galeri Poster 9:16) Queries ──────────────────

export const WEJANGAN_GRAFIS_LIST_QUERY = defineQuery(/* groq */ `*[_type == "wejanganGrafis" && defined(image.asset)] | order(createdAt desc) {
  "id": _id,
  category,
  creatorInstagram,
  "imageUrl": image.asset->url,
  "lqip": image.asset->metadata.lqip,
  createdAt
}`)

export const getWejanganGrafisFromSanity = cache(async (): Promise<import("./types").WejanganGrafisItem[]> => {
  try {
    return await client.fetch(WEJANGAN_GRAFIS_LIST_QUERY, {}, SANITY_FETCH_OPTIONS);
  } catch {
    return [];
  }
})
