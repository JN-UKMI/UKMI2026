import { describe, expect, it } from "vitest";
import sharp from "sharp";

import {
  RESERVED_SLUGS,
  WejanganGrafisCreateSchema,
  WejanganGrafisDeleteQuerySchema,
  WejanganGrafisUpdateSchema,
} from "@/lib/schemas";
import {
  buildWejanganAltText,
  buildWejanganFilename,
  getInstagramProfileUrl,
  getWejanganGridImageUrl,
  getWejanganModalImageUrl,
  getWejanganShareJpgUrl,
  isSanityCdnUrl,
  normalizeInstagramHandle,
  sanityWejanganImageLoader,
} from "@/lib/wejangan-utils";
import { optimizeWejanganImage } from "@/lib/wejangan-image";

describe("Wejangan Grafis utilities", () => {
  it("normalizes Instagram handles from plain, @-prefixed, and full URLs", () => {
    expect(normalizeInstagramHandle("@nad_raidn")).toBe("nad_raidn");
    expect(normalizeInstagramHandle("  nad_raidn  ")).toBe("nad_raidn");
    expect(normalizeInstagramHandle("https://www.instagram.com/nad_raidn/")).toBe("nad_raidn");
    expect(normalizeInstagramHandle("instagram.com/nad.raidn?igsh=123")).toBe("nad.raidn");
    expect(normalizeInstagramHandle("")).toBe("");
  });

  it("builds valid Instagram profile URLs", () => {
    expect(getInstagramProfileUrl("@nad_raidn")).toBe(
      "https://www.instagram.com/nad_raidn/"
    );
  });

  it("transforms Sanity CDN image URLs for grid, modal, and Story WA JPEG sharing", () => {
    const sanityUrl = "https://cdn.sanity.io/images/ksc63oa8/production/abc123-1080x1920.webp";
    const grid = new URL(getWejanganGridImageUrl(sanityUrl));
    expect(grid.searchParams.get("w")).toBe("540");
    expect(grid.searchParams.get("auto")).toBe("format");
    expect(grid.searchParams.get("q")).toBe("75");

    const modal = new URL(getWejanganModalImageUrl(sanityUrl));
    expect(modal.searchParams.get("w")).toBe("1080");
    expect(modal.searchParams.get("auto")).toBe("format");

    const share = new URL(getWejanganShareJpgUrl(sanityUrl));
    expect(share.searchParams.get("fm")).toBe("jpg");
    expect(share.searchParams.get("q")).toBe("90");
    expect(share.searchParams.get("w")).toBe("1080");
  });

  it("leaves local image paths untouched", () => {
    const localUrl = "/wejangan-grafis/al-kahfi-jumat.webp";
    expect(isSanityCdnUrl(localUrl)).toBe(false);
    expect(getWejanganGridImageUrl(localUrl)).toBe(localUrl);
    expect(getWejanganModalImageUrl(localUrl)).toBe(localUrl);
    expect(getWejanganShareJpgUrl(localUrl)).toBe(localUrl);
    expect(sanityWejanganImageLoader({ src: localUrl, width: 384, quality: 75 })).toBe(localUrl);
  });

  it("generates responsive Sanity CDN URLs via sanityWejanganImageLoader", () => {
    const sanityUrl = "https://cdn.sanity.io/images/ksc63oa8/production/abc123-1080x1920.webp";
    expect(isSanityCdnUrl(sanityUrl)).toBe(true);

    const mobile = new URL(sanityWejanganImageLoader({ src: sanityUrl, width: 384, quality: 75 }));
    expect(mobile.searchParams.get("w")).toBe("384");
    expect(mobile.searchParams.get("auto")).toBe("format");
    expect(mobile.searchParams.get("q")).toBe("75");
    expect(mobile.searchParams.get("fit")).toBe("max");

    const capped = new URL(sanityWejanganImageLoader({ src: sanityUrl, width: 2048 }));
    expect(capped.searchParams.get("w")).toBe("1080");
    expect(capped.searchParams.get("q")).toBe("75");
  });

  it("builds clean filenames and accessible alt text", () => {
    expect(buildWejanganFilename("Al-Kahfi", "@nad_raidn")).toBe(
      "wejangan-grafis-al-kahfi-nad_raidn.jpg"
    );
    expect(buildWejanganAltText("Al-Kahfi", "@nad_raidn")).toBe(
      "Wejangan Grafis Al-Kahfi karya @nad_raidn"
    );
  });
});

describe("WejanganGrafis schemas", () => {
  it("accepts preset and custom categories with normalized Instagram handle", () => {
    const res = WejanganGrafisCreateSchema.safeParse({
      category: "  Ramadhan Spesial  ",
      creatorInstagram: "@nad_raidn",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.category).toBe("Ramadhan Spesial");
      expect(res.data.creatorInstagram).toBe("nad_raidn");
    }
  });

  it("rejects empty category or invalid Instagram handle", () => {
    expect(
      WejanganGrafisCreateSchema.safeParse({
        category: "   ",
        creatorInstagram: "nad_raidn",
      }).success
    ).toBe(false);

    expect(
      WejanganGrafisCreateSchema.safeParse({
        category: "Al-Kahfi",
        creatorInstagram: "invalid handle!!",
      }).success
    ).toBe(false);
  });

  it("validates update and delete schemas", () => {
    expect(
      WejanganGrafisUpdateSchema.safeParse({
        id: "wejangan-1",
        category: "Reminder",
        creatorInstagram: "https://instagram.com/nad_raidn/",
      }).success
    ).toBe(true);

    expect(WejanganGrafisDeleteQuerySchema.safeParse({ id: "" }).success).toBe(false);
    expect(WejanganGrafisDeleteQuerySchema.safeParse({ id: "wejangan/bad;id" }).success).toBe(false);
    expect(WejanganGrafisDeleteQuerySchema.safeParse({ id: "wejangan-1" }).success).toBe(true);
  });

  it("reserves wejangan-grafis slug in shortlinks", () => {
    expect(RESERVED_SLUGS.has("wejangan-grafis")).toBe(true);
  });
});

describe("optimizeWejanganImage", () => {
  it("converts uploaded PNG to resized WebP and generates base64 LQIP", async () => {
    const rawPng = await sharp({
      create: {
        width: 1440,
        height: 2560,
        channels: 3,
        background: { r: 37, g: 95, b: 56 },
      },
    })
      .png()
      .toBuffer();

    const result = await optimizeWejanganImage(rawPng);
    expect(result.width).toBeLessThanOrEqual(1080);
    expect(result.height).toBeLessThanOrEqual(1920);
    expect(result.byteLength).toBeGreaterThan(0);
    expect(result.lqip.startsWith("data:image/webp;base64,")).toBe(true);

    const meta = await sharp(result.webpBuffer).metadata();
    expect(meta.format).toBe("webp");
  });

  it("rejects spoofed non-raster formats such as SVG", async () => {
    const fakeSvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100"/></svg>'
    );
    await expect(optimizeWejanganImage(fakeSvg)).rejects.toThrow(/Format gambar tidak didukung/);
  });
});
