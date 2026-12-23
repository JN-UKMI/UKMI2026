"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import {
  ImagePlus,
  Upload,
  Pencil,
  Trash2,
  X,
  Check,
  Loader2,
  Tag,
  Sparkles,
  ExternalLink,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

import type { WejanganGrafisItem } from "@/lib/types";
import {
  WEJANGAN_PRESET_CATEGORIES,
  buildWejanganAltText,
  getInstagramProfileUrl,
  getWejanganGridImageUrl,
  normalizeInstagramHandle,
} from "@/lib/wejangan-utils";

const CUSTOM_CATEGORY_VALUE = "__custom__";
const MAX_UPLOAD_MB = 4;
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

function isSanityCdnUrl(url: string): boolean {
  return url.startsWith("https://cdn.sanity.io/");
}

const ROWS_PER_PAGE = 2;

function getGridColumns(): number {
  if (typeof window === "undefined") return 5;
  if (window.matchMedia("(min-width: 1024px)").matches) return 5;
  if (window.matchMedia("(min-width: 768px)").matches) return 4;
  if (window.matchMedia("(min-width: 640px)").matches) return 3;
  return 2;
}

/** Compact page list - halaman tepi (1 & terakhir) + sekitar halaman aktif. */
function getPageItems(total: number, current: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const items: (number | "ellipsis")[] = [];
  for (let p = 1; p <= total; p++) {
    const isEdge = p === 1 || p === total;
    const isNear = Math.abs(p - current) <= 1;
    if (isEdge || isNear) {
      items.push(p);
    } else if (items[items.length - 1] !== "ellipsis") {
      items.push("ellipsis");
    }
  }
  return items;
}

export function WejanganGrafisAdminTab() {
  const [items, setItems] = useState<WejanganGrafisItem[]>([]);
  const [source, setSource] = useState<"sanity" | "local" | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>("Semua");
  const [page, setPage] = useState<number>(1);
  const [columns, setColumns] = useState<number>(5);
  const galleryRef = useRef<HTMLDivElement>(null);

  const [editingItem, setEditingItem] = useState<WejanganGrafisItem | null>(null);
  const [categorySelect, setCategorySelect] = useState<string>(
    WEJANGAN_PRESET_CATEGORIES[0]
  );
  const [customCategory, setCustomCategory] = useState<string>("");
  const [creatorInput, setCreatorInput] = useState<string>("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchItems = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/wejangan-grafis", {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || `Gagal memuat Wejangan Grafis (${res.status}).`);
      }
      setItems(Array.isArray(json.items) ? json.items : []);
      if (json.source === "sanity" || json.source === "local") {
        setSource(json.source);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data Wejangan Grafis."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/admin/wejangan-grafis", {
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          throw new Error(json.message || `Gagal memuat Wejangan Grafis (${res.status}).`);
        }
        setItems(Array.isArray(json.items) ? json.items : []);
        if (json.source === "sanity" || json.source === "local") {
          setSource(json.source);
        }
      } catch (err: unknown) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat data Wejangan Grafis."
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Revoke object URL when preview changes or unmounts
  useEffect(() => {
    if (!previewUrl || !previewUrl.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  // Keep pagination aligned to exactly 2 rows across responsive grid breakpoints
  useEffect(() => {
    const updateCols = () => setColumns(getGridColumns());
    updateCols();
    window.addEventListener("resize", updateCols);
    return () => window.removeEventListener("resize", updateCols);
  }, []);

  // Combine preset categories + existing custom categories already saved
  const availableCategories = useMemo(() => {
    const seen = new Set<string>(
      WEJANGAN_PRESET_CATEGORIES.map((c) => c.toLowerCase())
    );
    const extras: string[] = [];
    for (const item of items) {
      const cat = item.category.trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        extras.push(cat);
      }
    }
    extras.sort((a, b) => a.localeCompare(b, "id"));
    return [...WEJANGAN_PRESET_CATEGORIES, ...extras];
  }, [items]);

  const filterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.category.trim()) set.add(item.category.trim());
    }
    return ["Semua", ...Array.from(set)];
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filterCategory === "Semua") return items;
    return items.filter(
      (item) =>
        item.category.trim().toLowerCase() ===
        filterCategory.trim().toLowerCase()
    );
  }, [items, filterCategory]);

  const itemsPerPage = columns * ROWS_PER_PAGE;
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedItems = useMemo(
    () => filteredItems.slice(startIndex, startIndex + itemsPerPage),
    [filteredItems, startIndex, itemsPerPage]
  );

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setPage(clamped);
    galleryRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const resolvedCategory =
    categorySelect === CUSTOM_CATEGORY_VALUE
      ? customCategory.trim()
      : categorySelect.trim();

  const normalizedCreator = normalizeInstagramHandle(creatorInput);

  const resetForm = () => {
    setEditingItem(null);
    setCategorySelect(WEJANGAN_PRESET_CATEGORIES[0]);
    setCustomCategory("");
    setCreatorInput("");
    setImageFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileChange = (file: File | null) => {
    setError("");
    if (!file) {
      setImageFile(null);
      setPreviewUrl(editingItem ? getWejanganGridImageUrl(editingItem.imageUrl) : null);
      return;
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Format gambar harus JPG, PNG, atau WEBP.");
      return;
    }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setError(`Ukuran file maksimal ${MAX_UPLOAD_MB}MB.`);
      return;
    }

    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleStartEdit = (item: WejanganGrafisItem) => {
    setError("");
    setSuccess("");
    setEditingItem(item);

    const matchedCategory = availableCategories.find(
      (c) => c.toLowerCase() === item.category.trim().toLowerCase()
    );
    if (matchedCategory) {
      setCategorySelect(matchedCategory);
      setCustomCategory("");
    } else {
      setCategorySelect(CUSTOM_CATEGORY_VALUE);
      setCustomCategory(item.category);
    }

    setCreatorInput(item.creatorInstagram);
    setImageFile(null);
    setPreviewUrl(getWejanganGridImageUrl(item.imageUrl));
    if (fileInputRef.current) fileInputRef.current.value = "";

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!resolvedCategory) {
      setError("Pilih atau isi nama kategori terlebih dahulu.");
      return;
    }
    if (!normalizedCreator) {
      setError("Isi username Instagram creator (contoh: @jnukmi).");
      return;
    }
    if (!editingItem && !imageFile) {
      setError("Unggah file gambar poster 9:16 terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      if (editingItem) formData.append("id", editingItem.id);
      formData.append("category", resolvedCategory);
      formData.append("creatorInstagram", normalizedCreator);
      if (imageFile) formData.append("image", imageFile);

      const res = await fetch("/api/admin/wejangan-grafis", {
        method: editingItem ? "PUT" : "POST",
        body: formData,
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          json.message ||
            (res.status === 413
              ? "Ukuran file terlalu besar (maksimal 4MB)."
              : `Gagal menyimpan Wejangan Grafis (${res.status}).`)
        );
      }

      setSuccess(
        json.message ||
          (editingItem
            ? "Wejangan Grafis berhasil diperbarui!"
            : "Wejangan Grafis berhasil ditambahkan!")
      );
      resetForm();
      await fetchItems();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item: WejanganGrafisItem) => {
    const confirmed = window.confirm(
      `Hapus Wejangan Grafis kategori "${item.category}" (@${item.creatorInstagram})?`
    );
    if (!confirmed) return;

    setDeletingId(item.id);
    setError("");
    setSuccess("");
    try {
      const res = await fetch(
        `/api/admin/wejangan-grafis?id=${encodeURIComponent(item.id)}`,
        { method: "DELETE" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || `Gagal menghapus Wejangan Grafis (${res.status}).`);
      }
      if (editingItem?.id === item.id) {
        resetForm();
      }
      setSuccess(json.message || "Wejangan Grafis berhasil dihapus.");
      await fetchItems();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus Wejangan Grafis."
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Alerts */}
      {success && (
        <div className="p-4 bg-green-50 dark:bg-emerald-950/40 border-l-4 border-green-500 text-green-700 dark:text-emerald-300 text-xs font-bold rounded-r-xl flex items-center justify-between gap-2">
          <span>✅ {success}</span>
          <button
            type="button"
            onClick={() => setSuccess("")}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Tutup pesan sukses"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border-l-4 border-red-500 text-red-700 dark:text-red-300 text-xs font-bold rounded-r-xl flex items-center justify-between gap-2">
          <span>⚠️ {error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Tutup pesan error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Upload / Edit Form Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-gray-900 rounded-3xl p-6 shadow-md border border-gray-100 dark:border-gray-800 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-gray-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <ImagePlus className="w-5 h-5 text-forest-600 dark:text-lime" />
              {editingItem
                ? "Edit Wejangan Grafis"
                : "Upload Wejangan Grafis Baru"}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mt-1">
              Rasio disarankan 9:16 (Story WA/IG). Gambar otomatis di-resize & dikonversi ke WebP agar halaman tetap super cepat.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {source && (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-lime/15 text-forest-700 dark:text-lime border border-lime/40">
                Storage: {source === "sanity" ? "Sanity CMS" : "Lokal JSON"}
              </span>
            )}
            <a
              href="/wejangan-grafis"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-forest-500 hover:text-forest-600 dark:hover:text-lime transition-colors"
            >
              <span>Lihat Halaman</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 items-start">
          {/* Left: 9:16 Poster Upload & Live Preview */}
          <div className="space-y-2.5">
            <label
              htmlFor="wejangan-poster-input"
              className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide"
            >
              Poster 9:16 {!editingItem && <span className="text-red-500">*</span>}
            </label>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={previewUrl ? "Ganti gambar poster" : "Pilih file gambar poster 9:16"}
              className="relative aspect-[9/16] w-full max-w-[200px] rounded-2xl border-2 border-dashed border-lime/70 hover:border-lime bg-gray-50 dark:bg-gray-950 overflow-hidden flex flex-col items-center justify-center text-center p-4 cursor-pointer transition-colors group focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-forest-600/40 dark:focus-visible:ring-lime/50"
            >
              {previewUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Preview poster"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white p-3">
                    <Upload className="w-5 h-5 mb-1" />
                    <span className="text-[11px] font-bold">Ganti Gambar</span>
                  </span>
                </>
              ) : (
                <span className="space-y-2 text-gray-400 dark:text-gray-500">
                  <Upload className="w-7 h-7 mx-auto text-forest-600 dark:text-lime" />
                  <span className="block text-xs font-bold text-gray-600 dark:text-gray-300">
                    Pilih Poster
                  </span>
                  <span className="block text-[10px] leading-snug">
                    JPG, PNG, WEBP
                    <br />
                    Maks {MAX_UPLOAD_MB}MB
                  </span>
                </span>
              )}
            </button>

            <input
              id="wejangan-poster-input"
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              className="hidden"
            />

            {imageFile && (
              <p className="text-[11px] font-semibold text-forest-700 dark:text-lime truncate max-w-[200px]">
                {imageFile.name} ({(imageFile.size / 1024).toFixed(0)} KB)
              </p>
            )}
          </div>

          {/* Right: Kategori (Preset + Pilihan Kosong Isi Sendiri) & Creator IG */}
          <div className="space-y-5">
            {/* Kategori */}
            <div className="space-y-2">
              <label
                htmlFor="wejangan-category-select"
                className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide"
              >
                Tema / Kategori <span className="text-red-500">*</span>
              </label>

              <select
                id="wejangan-category-select"
                value={categorySelect}
                onChange={(e) => setCategorySelect(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 text-sm font-semibold text-gray-900 dark:text-white focus:border-forest-600 dark:focus:border-lime focus:outline-none transition-colors"
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value={CUSTOM_CATEGORY_VALUE}>
                  + Lainnya (isi kategori sendiri)...
                </option>
              </select>

              {categorySelect === CUSTOM_CATEGORY_VALUE && (
                <div className="pt-1">
                  <input
                    type="text"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="Ketik nama kategori baru (misal: Ramadhan, Doa, Adab)..."
                    maxLength={60}
                    required
                    className="w-full px-4 py-2.5 rounded-xl border-2 border-lime/70 bg-white dark:bg-gray-950 text-sm font-semibold text-gray-900 dark:text-white placeholder:text-gray-400 focus:border-forest-600 dark:focus:border-lime focus:outline-none transition-colors"
                  />
                  <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">
                    Kategori baru ini akan otomatis muncul sebagai filter di halaman Wejangan Grafis.
                  </p>
                </div>
              )}
            </div>

            {/* Creator Instagram */}
            <div className="space-y-2">
              <label
                htmlFor="wejangan-creator-ig"
                className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wide"
              >
                Creator Instagram (Anak Media) <span className="text-red-500">*</span>
              </label>

              <div className="flex items-center rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 focus-within:border-forest-600 dark:focus-within:border-lime overflow-hidden transition-colors">
                <span className="pl-3.5 pr-2 text-sm font-extrabold text-forest-600 dark:text-lime select-none">
                  @
                </span>
                <input
                  id="wejangan-creator-ig"
                  type="text"
                  value={creatorInput}
                  onChange={(e) => setCreatorInput(e.target.value)}
                  placeholder="jnukmi"
                  maxLength={100}
                  required
                  className="flex-1 py-2.5 pr-4 bg-transparent text-sm font-semibold text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none"
                />
              </div>

              {normalizedCreator ? (
                <p className="text-[11px] font-semibold text-forest-700 dark:text-lime flex items-center gap-1.5">
                  <InstagramIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Tautan: {getInstagramProfileUrl(normalizedCreator)}
                  </span>
                </p>
              ) : (
                <p className="text-[11px] text-gray-400 dark:text-gray-500">
                  Cukup ketik username IG-nya (dengan atau tanpa @), nanti otomatis menjadi link ke profil Instagram.
                </p>
              )}
            </div>

            {/* Submit & Cancel */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-forest-600 hover:bg-forest-700 dark:bg-lime dark:hover:bg-lime/90 text-white dark:text-forest-950 text-xs font-extrabold uppercase tracking-wider shadow-sm transition-all cursor-pointer disabled:opacity-60 active:scale-95"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengoptimasi & Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>
                      {editingItem ? "Simpan Perubahan" : "Upload Wejangan"}
                    </span>
                  </>
                )}
              </button>

              {editingItem && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span>Batal Edit</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </form>

      {/* Gallery Management Card */}
      <div
        ref={galleryRef}
        className="bg-white dark:bg-gray-900 rounded-3xl p-6 shadow-md border border-gray-100 dark:border-gray-800 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-gray-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-forest-600 dark:text-lime" />
              Daftar Wejangan Grafis ({items.length})
            </h3>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
              Urutan terbaru tampil paling atas di halaman Layanan.
            </p>
          </div>

          <button
            type="button"
            onClick={fetchItems}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-forest-500 hover:text-forest-600 dark:hover:text-lime transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Category Filter */}
        {filterOptions.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {filterOptions.map((cat) => {
              const active = filterCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setFilterCategory(cat);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? "bg-forest-600 dark:bg-lime text-white dark:text-forest-950 border-forest-600 dark:border-lime"
                      : "bg-gray-50 dark:bg-gray-950 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-800 hover:border-lime"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm font-bold text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin text-forest-600 dark:text-lime" />
            <span>Memuat koleksi Wejangan Grafis...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-sm font-semibold text-gray-400 dark:text-gray-500">
            Belum ada Wejangan Grafis di kategori ini.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {paginatedItems.map((item) => (
                <div
                  key={item.id}
                  className="group rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 flex flex-col"
                >
                  <div className="relative aspect-[9/16] w-full bg-gray-200 dark:bg-gray-900 overflow-hidden">
                    <Image
                      src={getWejanganGridImageUrl(item.imageUrl)}
                      alt={buildWejanganAltText(item.category, item.creatorInstagram)}
                      fill
                      quality={75}
                      unoptimized={isSanityCdnUrl(item.imageUrl)}
                      sizes="(max-width: 640px) 45vw, (max-width: 1024px) 25vw, 18vw"
                      className="object-cover"
                    />
                  </div>

                  <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <span
                        title={item.category}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-lime/15 text-forest-700 dark:text-lime border border-lime/40 shrink-0 max-w-[55%]"
                      >
                        <Tag className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{item.category}</span>
                      </span>
                      <a
                        href={getInstagramProfileUrl(item.creatorInstagram)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`@${normalizeInstagramHandle(item.creatorInstagram)}`}
                        className="flex-1 min-w-0 text-right text-[11px] font-bold text-gray-700 dark:text-gray-200 hover:text-forest-600 dark:hover:text-lime truncate"
                      >
                        @{normalizeInstagramHandle(item.creatorInstagram)}
                      </a>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1.5 border-t border-gray-100 dark:border-gray-800">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(item)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[11px] font-bold text-gray-700 dark:text-gray-200 hover:border-forest-500 hover:text-forest-600 dark:hover:text-lime transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        disabled={deletingId === item.id}
                        aria-label={`Hapus wejangan ${item.category}`}
                        className="inline-flex items-center justify-center p-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/60 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {deletingId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="space-y-3 pt-5 border-t border-gray-100 dark:border-gray-800">
                <p className="text-center text-xs text-gray-500 dark:text-gray-400 font-medium">
                  Menampilkan {startIndex + 1}–
                  {Math.min(startIndex + itemsPerPage, filteredItems.length)} dari{" "}
                  {filteredItems.length} wejangan
                </p>

                <div className="flex items-center justify-center gap-2 sm:gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    aria-disabled={currentPage === 1}
                    className={`${
                      currentPage === 1
                        ? "inline-flex items-center gap-1 px-3 sm:px-4 py-2 rounded-full text-xs font-bold border-2 border-gray-100 dark:border-gray-800 text-gray-300 dark:text-gray-600 opacity-50 cursor-not-allowed"
                        : "group/prev relative isolate inline-flex items-center gap-1 overflow-hidden rounded-full border-2 border-forest-600 dark:border-lime bg-transparent px-3 sm:px-4 py-2 text-xs font-bold text-forest-700 dark:text-lime transition-all duration-300 cursor-pointer active:scale-95 motion-safe:hover:-translate-y-0.5 hover:shadow-md hover:shadow-forest-600/20 motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600/40 dark:focus-visible:ring-lime/50"
                    }`}
                  >
                    {currentPage !== 1 && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-0 z-0 -translate-x-full bg-forest-600 dark:bg-lime motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out motion-reduce:!translate-x-0 motion-reduce:!opacity-0 group-hover/prev:translate-x-0"
                      />
                    )}
                    <span
                      className={`relative z-10 inline-flex items-center gap-1 transition-colors duration-300 motion-reduce:transition-none ${
                        currentPage !== 1
                          ? "group-hover/prev:text-white dark:group-hover/prev:text-forest-950"
                          : ""
                      }`}
                    >
                      <ChevronLeft className="w-4 h-4 transition-transform duration-300 motion-safe:group-hover/prev:-translate-x-1 motion-reduce:transform-none" />
                      <span className="hidden sm:inline">Sebelumnya</span>
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {getPageItems(totalPages, currentPage).map((item, i) => {
                      if (item === "ellipsis") {
                        return (
                          <span
                            key={`ellipsis-${i}`}
                            aria-hidden
                            className="w-6 sm:w-8 flex items-center justify-center text-xs font-bold text-gray-400 dark:text-gray-500 select-none"
                          >
                            …
                          </span>
                        );
                      }
                      const isActive = item === currentPage;
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => handlePageChange(item)}
                          aria-current={isActive ? "page" : undefined}
                          className={`relative isolate w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600/40 dark:focus-visible:ring-lime/50 ${
                            isActive
                              ? "bg-forest-600 dark:bg-lime text-white dark:text-forest-950 border-2 border-forest-600 dark:border-lime shadow-md shadow-forest-600/25 scale-110"
                              : "border-2 border-gray-200 dark:border-gray-700 bg-transparent text-gray-600 dark:text-gray-300 hover:border-forest-600 dark:hover:border-lime hover:text-forest-700 dark:hover:text-lime hover:bg-forest-50 dark:hover:bg-forest-900/20 hover:shadow-sm motion-safe:hover:-translate-y-0.5 active:scale-95"
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    aria-disabled={currentPage === totalPages}
                    className={`${
                      currentPage === totalPages
                        ? "inline-flex items-center gap-1 px-3 sm:px-4 py-2 rounded-full text-xs font-bold border-2 border-gray-100 dark:border-gray-800 text-gray-300 dark:text-gray-600 opacity-50 cursor-not-allowed"
                        : "group/next relative isolate inline-flex items-center gap-1 overflow-hidden rounded-full border-2 border-forest-600 dark:border-lime bg-transparent px-3 sm:px-4 py-2 text-xs font-bold text-forest-700 dark:text-lime transition-all duration-300 cursor-pointer active:scale-95 motion-safe:hover:-translate-y-0.5 hover:shadow-md hover:shadow-forest-600/20 motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600/40 dark:focus-visible:ring-lime/50"
                    }`}
                  >
                    {currentPage !== totalPages && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-0 z-0 -translate-x-full bg-forest-600 dark:bg-lime motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out motion-reduce:!translate-x-0 motion-reduce:!opacity-0 group-hover/next:translate-x-0"
                      />
                    )}
                    <span
                      className={`relative z-10 inline-flex items-center gap-1 transition-colors duration-300 motion-reduce:transition-none ${
                        currentPage !== totalPages
                          ? "group-hover/next:text-white dark:group-hover/next:text-forest-950"
                          : ""
                      }`}
                    >
                      <span className="hidden sm:inline">Selanjutnya</span>
                      <ChevronRight className="w-4 h-4 transition-transform duration-300 motion-safe:group-hover/next:translate-x-1 motion-reduce:transform-none" />
                    </span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
