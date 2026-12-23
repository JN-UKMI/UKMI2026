"use client";

import type { WejanganGrafisItem } from "@/lib/types";
import {
  buildWejanganFilename,
  getWejanganShareJpgUrl,
  isSanityCdnUrl,
} from "@/lib/wejangan-utils";

export type ShareOutcome = "shared" | "downloaded" | "cancelled";

async function convertBlobToJpeg(blob: Blob): Promise<Blob> {
  if (blob.type === "image/jpeg") return blob;

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.decoding = "async";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal memuat gambar untuk konversi."));
      el.src = objectUrl;
    });

    const width = img.naturalWidth || 1080;
    const height = img.naturalHeight || 1920;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return blob;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const jpegBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), "image/jpeg", 0.92);
    });

    return jpegBlob ?? blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Fetches the Wejangan Grafis poster and returns a WhatsApp-Story-ready JPEG File.
 * Sanity assets are transcoded on the fly via `?fm=jpg`; local WebP assets are
 * converted in-browser via an offscreen canvas so WhatsApp never treats them as stickers.
 */
export async function prepareWejanganJpgFile(
  item: WejanganGrafisItem
): Promise<File> {
  const fetchUrl = isSanityCdnUrl(item.imageUrl)
    ? `/api/wejangan-grafis/image?url=${encodeURIComponent(item.imageUrl)}`
    : getWejanganShareJpgUrl(item.imageUrl);
  const res = await fetch(fetchUrl);
  if (!res.ok) {
    throw new Error(`Gagal mengunduh gambar (${res.status}).`);
  }

  const rawBlob = await res.blob();
  const jpegBlob = await convertBlobToJpeg(rawBlob);
  const filename = buildWejanganFilename(item.category, item.creatorInstagram);

  return new File([jpegBlob], filename, {
    type: jpegBlob.type || "image/jpeg",
  });
}

function triggerFileDownload(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Shares ONLY the poster image file via Web Share API Level 2 (for direct Story WA reposting).
 * Accepts an optional pre-fetched `File` so iOS Safari stays within the user gesture window.
 * Automatically falls back to downloading the JPG file on desktop or unsupported browsers.
 */
export async function shareWejanganImage(
  item: WejanganGrafisItem,
  prefetchedFile?: File | null
): Promise<ShareOutcome> {
  const file = prefetchedFile ?? (await prepareWejanganJpgFile(item));

  const canShareFiles =
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] });

  if (canShareFiles) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
      }
      // If native share fails for any other reason, gracefully save the file.
      triggerFileDownload(file);
      return "downloaded";
    }
  }

  triggerFileDownload(file);
  return "downloaded";
}

export async function downloadWejanganImage(
  item: WejanganGrafisItem,
  prefetchedFile?: File | null
): Promise<void> {
  const file = prefetchedFile ?? (await prepareWejanganJpgFile(item));
  triggerFileDownload(file);
}
