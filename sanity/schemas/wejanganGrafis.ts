import { defineField, defineType } from "sanity";

export const wejanganGrafis = defineType({
  name: "wejanganGrafis",
  title: "Wejangan Grafis",
  type: "document",
  fields: [
    defineField({
      name: "image",
      title: "Poster Wejangan (9:16)",
      type: "image",
      description: "Gambar poster wejangan grafis berasio 9:16 (otomatis dikonversi ke WebP saat upload).",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "category",
      title: "Kategori / Tema",
      type: "string",
      description: "Tema wejangan grafis (misal: Al-Kahfi, Reminder, Quotes, atau kategori kustom).",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "creatorInstagram",
      title: "Creator Instagram",
      type: "string",
      description: "Username Instagram kreator Bidang Media tanpa tanda @ (contoh: jnukmi).",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "createdAt",
      title: "Tanggal Terbit",
      type: "datetime",
      description: "Digunakan untuk pengurutan terbaru di galeri.",
      initialValue: () => new Date().toISOString(),
    }),
  ],
  preview: {
    select: {
      title: "category",
      subtitle: "creatorInstagram",
      media: "image",
    },
  },
});
