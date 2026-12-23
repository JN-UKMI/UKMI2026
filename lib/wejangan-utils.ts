export const WEJANGAN_PRESET_CATEGORIES = [
  "Al-Kahfi",
  "Reminder",
  "Quotes",
  "Muhasabah",
  "Ibadah",
  "Hari Besar Islam",
] as const;

export const INSTAGRAM_HANDLE_REGEX = /^[a-zA-Z0-9._]{1,30}$/;

/**
 * Normalizes an Instagram handle or profile URL to a clean username without `@`.
 * Accepts inputs like "@nad_raidn", "nad_raidn", or "https://www.instagram.com/nad_raidn/?hl=en".
 */
export function normalizeInstagramHandle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const urlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i
  );
  const extracted = urlMatch ? urlMatch[1] : trimmed;
  return extracted.replace(/^@+/, "").replace(/\/+$/, "").trim();
}

export function getInstagramProfileUrl(handle: string): string {
  const clean = normalizeInstagramHandle(handle);
  return `https://www.instagram.com/${encodeURIComponent(clean)}/`;
}

export function isSanityCdnUrl(url: string): boolean {
  return url.startsWith("https://cdn.sanity.io/");
}

function appendSanityImageParams(url: string, params: Record<string, string | number>): string {
  if (!isSanityCdnUrl(url)) return url;
  try {
    const parsed = new URL(url);
    for (const [key, value] of Object.entries(params)) {
      parsed.searchParams.set(key, String(value));
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * Custom Next.js Image loader for Sanity CDN assets.
 * Generates responsive `srcSet` widths directly on Sanity CDN (zero Vercel
 * image-optimization quota) while capping maximum width to 1080px.
 */
export function sanityWejanganImageLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  if (!isSanityCdnUrl(src)) return src;
  return appendSanityImageParams(src, {
    w: Math.min(Math.max(Math.round(width), 160), 1080),
    auto: "format",
    q: quality ?? 75,
    fit: "max",
  });
}

/** Optimized WebP/AVIF thumbnail URL for the gallery grid. */
export function getWejanganGridImageUrl(imageUrl: string): string {
  return appendSanityImageParams(imageUrl, {
    w: 540,
    auto: "format",
    q: 75,
    fit: "max",
  });
}

/** High-resolution WebP/AVIF URL for the centered slide-up modal. */
export function getWejanganModalImageUrl(imageUrl: string): string {
  return appendSanityImageParams(imageUrl, {
    w: 1080,
    auto: "format",
    q: 85,
    fit: "max",
  });
}

/**
 * Story WA-compatible JPEG URL.
 * Sanity CDN transcodes stored WebP assets to JPEG on the fly so WhatsApp Status
 * treats the shared file as a photo rather than a WebP sticker.
 */
export function getWejanganShareJpgUrl(imageUrl: string): string {
  return appendSanityImageParams(imageUrl, {
    w: 1080,
    fm: "jpg",
    q: 90,
    fit: "max",
  });
}

export function buildWejanganFilename(category: string, creatorInstagram: string): string {
  const slugCat =
    category
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "poster";
  const slugCreator = normalizeInstagramHandle(creatorInstagram)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "");
  return `wejangan-grafis-${slugCat}${slugCreator ? `-${slugCreator}` : ""}.jpg`;
}

export function buildWejanganAltText(category: string, creatorInstagram: string): string {
  const handle = normalizeInstagramHandle(creatorInstagram);
  return handle
    ? `Wejangan Grafis ${category} karya @${handle}`
    : `Wejangan Grafis ${category}`;
}
