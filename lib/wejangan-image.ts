import sharp from "sharp";

export const WEJANGAN_MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB raw upload (safely under Vercel 4.5 MB limit)
export const WEJANGAN_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
] as const;

const ALLOWED_DECODED_FORMATS = new Set(["jpeg", "png", "webp"]);
const MAX_INPUT_PIXELS = 25_000_000; // Guard against pixel-bomb OOM (e.g. 5000x5000)

export interface OptimizedWejanganImage {
  webpBuffer: Buffer;
  lqip: string;
  width: number;
  height: number;
  byteLength: number;
}

/**
 * Optimizes an uploaded poster image into a lightweight WebP asset (max 1080x1920)
 * plus a tiny 16px base64 WebP LQIP for instant blur-up loading with zero CLS.
 * Verifies the actual decoded format (not just client MIME header) and caps input pixels.
 */
export async function optimizeWejanganImage(
  inputBuffer: Buffer
): Promise<OptimizedWejanganImage> {
  const probe = sharp(inputBuffer, {
    failOn: "truncated",
    limitInputPixels: MAX_INPUT_PIXELS,
  });
  const meta = await probe.metadata();
  if (!meta.format || !ALLOWED_DECODED_FORMATS.has(meta.format)) {
    throw new Error("Format gambar tidak didukung. Hanya JPG, PNG, atau WEBP yang diperbolehkan.");
  }

  const pipeline = sharp(inputBuffer, {
    failOn: "truncated",
    limitInputPixels: MAX_INPUT_PIXELS,
  })
    .rotate()
    .resize({
      width: 1080,
      height: 1920,
      fit: "inside",
      withoutEnlargement: true,
    });

  const { data: webpBuffer, info } = await pipeline
    .webp({ quality: 82, effort: 4 })
    .toBuffer({ resolveWithObject: true });

  const lqipBuffer = await sharp(webpBuffer)
    .resize({ width: 16, height: 28, fit: "inside" })
    .webp({ quality: 40 })
    .toBuffer();

  return {
    webpBuffer,
    lqip: `data:image/webp;base64,${lqipBuffer.toString("base64")}`,
    width: info.width,
    height: info.height,
    byteLength: webpBuffer.byteLength,
  };
}
