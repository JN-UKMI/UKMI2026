import { NextResponse } from "next/server";

const ALLOWED_HOST = "cdn.sanity.io";
const ALLOWED_PATH_PREFIX = "/images/ksc63oa8/production/";

/**
 * Same-origin JPEG proxy for Wejangan Grafis Share & Download (Story WA).
 * Sanity CDN does not expose CORS headers for `fetch()` in browsers, so we
 * proxy strictly allowlisted project assets and stream transcoded JPEGs with
 * immutable cache headers.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawUrl = searchParams.get("url")?.trim();
  if (!rawUrl) {
    return NextResponse.json({ error: "Missing url parameter." }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid url." }, { status: 400 });
  }

  if (
    parsed.protocol !== "https:" ||
    parsed.hostname !== ALLOWED_HOST ||
    !parsed.pathname.startsWith(ALLOWED_PATH_PREFIX) ||
    parsed.pathname.includes("..")
  ) {
    return NextResponse.json({ error: "Disallowed image origin." }, { status: 400 });
  }

  // Construct clean Sanity CDN URL transcoded to high-quality Story WA JPEG
  const upstreamUrl = new URL(`https://${ALLOWED_HOST}${parsed.pathname}`);
  upstreamUrl.searchParams.set("w", "1080");
  upstreamUrl.searchParams.set("fm", "jpg");
  upstreamUrl.searchParams.set("q", "90");
  upstreamUrl.searchParams.set("fit", "max");

  try {
    const upstream = await fetch(upstreamUrl.toString(), {
      next: { revalidate: 86400 },
    });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: `Upstream failed (${upstream.status}).` },
        { status: 502 }
      );
    }

    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return NextResponse.json({ error: "Invalid image payload." }, { status: 502 });
    }

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal mengambil gambar dari Sanity CDN." },
      { status: 502 }
    );
  }
}
