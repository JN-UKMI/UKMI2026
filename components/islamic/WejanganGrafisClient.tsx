"use client";

import {
  memo,
  useState,
  useMemo,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  X,
  Share2,
  Download,
  Loader2,
  Check,
  ChevronLeft,
  ChevronRight,
  Tag,
  ImageOff,
} from "lucide-react";

import type { WejanganGrafisItem } from "@/lib/types";
import {
  WEJANGAN_PRESET_CATEGORIES,
  buildWejanganAltText,
  getInstagramProfileUrl,
  getWejanganModalImageUrl,
  isSanityCdnUrl,
  normalizeInstagramHandle,
  sanityWejanganImageLoader,
} from "@/lib/wejangan-utils";
import {
  downloadWejanganImage,
  prepareWejanganJpgFile,
  shareWejanganImage,
} from "@/lib/wejangan-share";

// 30 items/page = 5 full rows on desktop (6 cols) & 10 full rows on mobile (3 cols)
const PAGE_SIZE = 30;
const WEJANGAN_WA_CHANNEL_URL =
  "https://whatsapp.com/channel/0029VbCzOKE3AzNRofddqJ47";

/** Compact page list - edge pages (1 & last) + neighbors around current page. */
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

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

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

/* ── Memoized Poster Card (isolated from modal re-renders + CSS containment) ── */
interface WejanganCardProps {
  item: WejanganGrafisItem;
  globalIndex: number;
  isAboveFold: boolean;
  onOpen: (index: number, triggerEl: HTMLElement | null) => void;
}

const WejanganCard = memo(function WejanganCard({
  item,
  globalIndex,
  isAboveFold,
  onOpen,
}: WejanganCardProps) {
  const altText = buildWejanganAltText(item.category, item.creatorInstagram);
  const isSanity = isSanityCdnUrl(item.imageUrl);

  return (
    <button
      type="button"
      onClick={(e) => onOpen(globalIndex, e.currentTarget)}
      aria-label={`Buka ${altText}`}
      className="wejangan-card-cv group relative aspect-[9/16] w-full overflow-hidden rounded-xl sm:rounded-2xl bg-gray-100 dark:bg-gray-900 border border-lime/50 dark:border-lime/40 hover:border-lime shadow-sm hover:shadow-xl transition-[border-color,box-shadow,transform] duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-forest-600/40 dark:focus-visible:ring-lime/50 active:scale-[0.98]"
    >
      <Image
        src={item.imageUrl}
        loader={isSanity ? sanityWejanganImageLoader : undefined}
        alt={altText}
        fill
        quality={75}
        decoding="async"
        loading={isAboveFold ? "eager" : "lazy"}
        fetchPriority={isAboveFold ? "high" : "auto"}
        placeholder={item.lqip ? "blur" : "empty"}
        blurDataURL={item.lqip || undefined}
        sizes="(max-width: 640px) 33vw, (max-width: 1024px) 25vw, 185px"
        className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200"
      />
    </button>
  );
});

/* ── Dedicated Lightbox Modal (owns action/toast state + neighbor preloading) ── */
interface WejanganModalProps {
  items: WejanganGrafisItem[];
  activeIndex: number | null;
  portalReady: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

function WejanganModal({
  items,
  activeIndex,
  portalReady,
  onClose,
  onPrev,
  onNext,
}: WejanganModalProps) {
  const shouldReduceMotion = useReducedMotion();
  const [shareBusy, setShareBusy] = useState(false);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const preparedFileCacheRef = useRef<Map<string, File>>(new Map());
  const preloadedImgUrlsRef = useRef<Set<string>>(new Set());

  const activeItem =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length
      ? items[activeIndex]
      : null;

  // Pre-prepare Story WA JPEG file when modal opens (keeps iOS Safari within user gesture window)
  useEffect(() => {
    if (!activeItem) return;
    if (preparedFileCacheRef.current.has(activeItem.id)) return;
    let cancelled = false;

    prepareWejanganJpgFile(activeItem)
      .then((file) => {
        if (!cancelled) {
          preparedFileCacheRef.current.set(activeItem.id, file);
        }
      })
      .catch(() => {
        // Silently ignore prefetch failures; button click retries cleanly
      });

    return () => {
      cancelled = true;
    };
  }, [activeItem]);

  // Preload adjacent modal images (prev & next) so Next/Prev navigation is instant
  useEffect(() => {
    if (activeIndex === null || items.length <= 1) return;
    const neighborIndices = [
      (activeIndex + 1) % items.length,
      (activeIndex - 1 + items.length) % items.length,
    ];
    for (const idx of neighborIndices) {
      const neighbor = items[idx];
      if (!neighbor) continue;
      const url = getWejanganModalImageUrl(neighbor.imageUrl);
      if (preloadedImgUrlsRef.current.has(url)) continue;
      preloadedImgUrlsRef.current.add(url);
      const img = new window.Image();
      img.decoding = "async";
      img.src = url;
    }
  }, [activeIndex, items]);

  // Body scroll lock, focus trap & keyboard shortcuts
  useEffect(() => {
    if (!activeItem) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 50);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setFeedback(null);
        onClose();
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setFeedback(null);
        onPrev();
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setFeedback(null);
        onNext();
        return;
      }
      if (e.key === "Tab" && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeItem, onClose, onPrev, onNext]);

  // Auto-dismiss feedback toast
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const handleClose = () => {
    setFeedback(null);
    onClose();
  };

  const handlePrev = () => {
    setFeedback(null);
    onPrev();
  };

  const handleNext = () => {
    setFeedback(null);
    onNext();
  };

  const handleShare = async () => {
    if (!activeItem || shareBusy) return;
    setShareBusy(true);
    setFeedback(null);
    try {
      const cached = preparedFileCacheRef.current.get(activeItem.id) ?? null;
      const outcome = await shareWejanganImage(activeItem, cached);
      if (outcome === "shared") {
        setFeedback({ type: "success", text: "Berhasil membuka menu bagikan!" });
      } else if (outcome === "downloaded") {
        setFeedback({
          type: "success",
          text: "Gambar tersimpan — siap diunggah ke Story WA!",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Gagal menyiapkan gambar. Coba tombol simpan di samping.",
      });
    } finally {
      setShareBusy(false);
    }
  };

  const handleDownload = async () => {
    if (!activeItem || downloadBusy) return;
    setDownloadBusy(true);
    setFeedback(null);
    try {
      const cached = preparedFileCacheRef.current.get(activeItem.id) ?? null;
      await downloadWejanganImage(activeItem, cached);
      setFeedback({
        type: "success",
        text: "Gambar JPG berhasil disimpan!",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Gagal mengunduh gambar.",
      });
    } finally {
      setDownloadBusy(false);
    }
  };

  if (!portalReady || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {activeItem && (
        <motion.div
          key="wejangan-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
          onClick={handleClose}
          role="dialog"
          aria-modal="true"
          aria-label={buildWejanganAltText(
            activeItem.category,
            activeItem.creatorInstagram
          )}
          data-lenis-prevent="true"
          className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-black/85 sm:backdrop-blur-xs overflow-hidden"
        >
          {/* Prev Arrow (Desktop) */}
          {items.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePrev();
              }}
              aria-label="Wejangan sebelumnya"
              className="hidden sm:flex fixed left-4 lg:left-8 top-1/2 -translate-y-1/2 z-[105] w-11 h-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 transition-colors cursor-pointer active:scale-90"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}

          {/* Next Arrow (Desktop) */}
          {items.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNext();
              }}
              aria-label="Wejangan berikutnya"
              className="hidden sm:flex fixed right-4 lg:right-8 top-1/2 -translate-y-1/2 z-[105] w-11 h-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 transition-colors cursor-pointer active:scale-90"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          )}

          {/* Lightweight GPU-composited modal card matched to 9:16 */}
          <motion.div
            ref={modalRef}
            key="wejangan-modal"
            initial={
              shouldReduceMotion
                ? { opacity: 0 }
                : { y: 28, opacity: 0, scale: 0.97 }
            }
            animate={
              shouldReduceMotion
                ? { opacity: 1 }
                : {
                    y: 0,
                    opacity: 1,
                    scale: 1,
                    transition: {
                      duration: 0.24,
                      ease: [0.22, 1, 0.36, 1],
                    },
                  }
            }
            exit={
              shouldReduceMotion
                ? { opacity: 0, transition: { duration: 0.1 } }
                : {
                    y: 20,
                    opacity: 0,
                    scale: 0.98,
                    transition: {
                      duration: 0.16,
                      ease: [0.32, 0.72, 0, 1],
                    },
                  }
            }
            onClick={(e) => e.stopPropagation()}
            data-lenis-prevent="true"
            style={{
              width:
                "min(calc(100vw - 24px), 420px, calc((92dvh - 58px) * 9 / 16))",
              willChange: "transform, opacity",
            }}
            className="relative flex flex-col min-w-[280px] max-h-[92dvh] rounded-3xl overflow-hidden bg-white dark:bg-gray-950 border-2 border-lime/80 shadow-2xl"
          >
            {/* Floating Close Button */}
            <button
              ref={closeButtonRef}
              type="button"
              onClick={handleClose}
              aria-label="Tutup popup"
              className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-black/70 hover:bg-black/90 text-white border border-white/25 flex items-center justify-center transition-colors cursor-pointer active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
            >
              <X className="w-4.5 h-4.5" />
            </button>

            {/* Edge-to-edge 9:16 Poster Frame */}
            <div className="relative w-full aspect-[9/16] bg-gray-950 overflow-hidden shrink-0">
              <Image
                key={activeItem.id}
                src={activeItem.imageUrl}
                loader={
                  isSanityCdnUrl(activeItem.imageUrl)
                    ? sanityWejanganImageLoader
                    : undefined
                }
                alt={buildWejanganAltText(
                  activeItem.category,
                  activeItem.creatorInstagram
                )}
                fill
                priority
                quality={85}
                decoding="async"
                placeholder={activeItem.lqip ? "blur" : "empty"}
                blurDataURL={activeItem.lqip || undefined}
                sizes="(max-width: 640px) 95vw, 420px"
                className="object-cover"
              />

              {/* Mobile Prev/Next Floating Arrows */}
              {items.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Sebelumnya"
                    className="flex sm:hidden absolute left-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 items-center justify-center rounded-full bg-black/60 text-white border border-white/20 active:scale-90"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Berikutnya"
                    className="flex sm:hidden absolute right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 items-center justify-center rounded-full bg-black/60 text-white border border-white/20 active:scale-90"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {/* Floating Status Toast */}
              {feedback && (
                <div className="pointer-events-none absolute bottom-2.5 inset-x-3 z-20 flex justify-center">
                  <p
                    role="status"
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold shadow-lg ${
                      feedback.type === "success"
                        ? "bg-forest-900/95 text-lime border border-lime/40"
                        : "bg-red-950/95 text-red-200 border border-red-400/40"
                    }`}
                  >
                    {feedback.type === "success" && (
                      <Check className="w-3 h-3 shrink-0" />
                    )}
                    <span>{feedback.text}</span>
                  </p>
                </div>
              )}
            </div>

            {/* Compact 1-row Bottom Bar: Kategori | Download · Share · WA Channel | @creator */}
            <div className="shrink-0 bg-white dark:bg-gray-950 border-t border-gray-100 dark:border-gray-800 px-3 py-2.5">
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-lime/15 text-forest-700 dark:text-lime border border-lime/40 min-w-0 max-w-[30%]">
                  <Tag className="w-3 h-3 shrink-0" />
                  <span className="truncate">{activeItem.category}</span>
                </span>

                <span
                  aria-hidden="true"
                  className="h-4 w-px bg-gray-200 dark:bg-gray-800 shrink-0"
                />

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={downloadBusy || shareBusy}
                    aria-label="Simpan gambar"
                    title="Simpan gambar (JPG)"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-lime/70 hover:border-lime bg-white dark:bg-gray-900 text-forest-700 dark:text-lime hover:bg-lime/10 transition-colors cursor-pointer disabled:opacity-60 active:scale-95 shrink-0"
                  >
                    {downloadBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleShare}
                    disabled={shareBusy || downloadBusy}
                    aria-label="Bagikan ke Story WA"
                    title="Bagikan ke Story WA"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-forest-600 hover:bg-forest-700 dark:bg-lime dark:hover:bg-lime/90 text-white dark:text-forest-950 shadow-sm transition-colors cursor-pointer disabled:opacity-60 active:scale-95 shrink-0"
                  >
                    {shareBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <a
                    href={WEJANGAN_WA_CHANNEL_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Saluran WhatsApp Wejangan Grafis"
                    title="Saluran WhatsApp Wejangan Grafis"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-lime/70 hover:border-[#25D366] bg-white dark:bg-gray-900 text-forest-700 dark:text-lime hover:bg-[#25D366] hover:text-white dark:hover:text-white transition-colors cursor-pointer active:scale-95 shrink-0"
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                  </a>
                </div>

                <span
                  aria-hidden="true"
                  className="h-4 w-px bg-gray-200 dark:bg-gray-800 shrink-0"
                />

                <a
                  href={getInstagramProfileUrl(activeItem.creatorInstagram)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`@${normalizeInstagramHandle(activeItem.creatorInstagram)}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-gray-800 dark:text-gray-100 hover:text-forest-600 dark:hover:text-lime transition-colors min-w-0 max-w-[32%]"
                >
                  <InstagramIcon className="w-3.5 h-3.5 text-forest-600 dark:text-lime shrink-0" />
                  <span className="truncate">
                    @{normalizeInstagramHandle(activeItem.creatorInstagram)}
                  </span>
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/* ── Main Gallery Component ── */
interface WejanganGrafisClientProps {
  items: WejanganGrafisItem[];
}

export function WejanganGrafisClient({ items }: WejanganGrafisClientProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("Semua");
  const [page, setPage] = useState<number>(1);
  const [portalReady, setPortalReady] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const triggerElementRef = useRef<HTMLElement | null>(null);
  const galleryTopRef = useRef<HTMLDivElement>(null);

  // Dynamic category tabs: preset categories in order (if present), followed by custom categories alphabetically
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const cat = item.category.trim();
      if (!cat) continue;
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }

    const presetOrder = new Map<string, number>(
      WEJANGAN_PRESET_CATEGORIES.map((c, idx) => [c.toLowerCase(), idx])
    );

    const sorted = Array.from(counts.entries()).sort(([a], [b]) => {
      const ia = presetOrder.get(a.toLowerCase());
      const ib = presetOrder.get(b.toLowerCase());
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return a.localeCompare(b, "id");
    });

    return [
      { label: "Semua", count: items.length },
      ...sorted.map(([label, count]) => ({ label, count })),
    ];
  }, [items]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === "Semua") return items;
    return items.filter(
      (item) =>
        item.category.trim().toLowerCase() ===
        selectedCategory.trim().toLowerCase()
    );
  }, [items, selectedCategory]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;

  const paginatedItems = useMemo(
    () => filteredItems.slice(startIndex, startIndex + PAGE_SIZE),
    [filteredItems, startIndex]
  );

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === currentPage) return;
    setPage(clamped);
    setActiveIndex(null);
    galleryTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openModal = useCallback((idx: number, triggerEl: HTMLElement | null) => {
    triggerElementRef.current = triggerEl;
    setPortalReady(true);
    setActiveIndex(idx);
  }, []);

  const closeModal = useCallback(() => {
    setActiveIndex(null);
    const trigger = triggerElementRef.current;
    if (trigger) {
      window.requestAnimationFrame(() => trigger.focus());
    }
  }, []);

  const showPrev = useCallback(() => {
    setActiveIndex((idx) => {
      if (idx === null || filteredItems.length <= 1) return idx;
      return (idx - 1 + filteredItems.length) % filteredItems.length;
    });
  }, [filteredItems.length]);

  const showNext = useCallback(() => {
    setActiveIndex((idx) => {
      if (idx === null || filteredItems.length <= 1) return idx;
      return (idx + 1) % filteredItems.length;
    });
  }, [filteredItems.length]);

  const handleCategoryChange = (category: string) => {
    setSelectedCategory(category);
    setPage(1);
    setActiveIndex(null);
  };

  return (
    <div ref={galleryTopRef} className="max-w-6xl mx-auto scroll-mt-24">
      {/* Category Filter Pills */}
      {categories.length > 1 && (
        <div
          className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 mb-8 sm:mb-10"
          role="group"
          aria-label="Filter kategori Wejangan Grafis"
        >
          {categories.map((cat) => {
            const isActive =
              selectedCategory.toLowerCase() === cat.label.toLowerCase();
            return (
              <button
                key={cat.label}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleCategoryChange(cat.label)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-bold border transition-colors duration-200 cursor-pointer active:scale-95 ${
                  isActive
                    ? "bg-forest-600 dark:bg-lime text-white dark:text-forest-950 border-forest-600 dark:border-lime shadow-md"
                    : "bg-white/90 dark:bg-gray-900/80 text-gray-700 dark:text-gray-300 border-lime/70 dark:border-lime/50 hover:border-lime hover:bg-lime/10 hover:text-forest-700 dark:hover:text-lime"
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                    isActive
                      ? "bg-white/20 dark:bg-forest-950/20 text-white dark:text-forest-950"
                      : "bg-lime/15 text-forest-700 dark:text-lime"
                  }`}
                >
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Empty State */}
      {filteredItems.length === 0 ? (
        <div className="bg-white/90 dark:bg-gray-900/80 rounded-3xl border border-lime/70 p-12 sm:p-16 text-center max-w-lg mx-auto shadow-sm">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-lime/15 text-forest-600 dark:text-lime flex items-center justify-center">
            <ImageOff className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-extrabold text-gray-900 dark:text-white mb-1.5">
            Belum Ada Wejangan Grafis
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Koleksi poster dakwah untuk kategori ini sedang disiapkan Bidang Media JN UKMI.
          </p>
        </div>
      ) : (
        <>
          {/* 9:16 Poster Grid: 3 cols mobile (10 rows), 4 cols tablet, 6 cols desktop (5 rows) */}
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-3 lg:gap-4">
            {paginatedItems.map((item, idx) => (
              <WejanganCard
                key={item.id}
                item={item}
                globalIndex={startIndex + idx}
                isAboveFold={idx < 6}
                onOpen={openModal}
              />
            ))}
          </div>

          {/* Pagination Controls - 30 posters/page (static page height = smooth 60fps scroll) */}
          {totalPages > 1 && (
            <nav
              aria-label="Navigasi halaman Wejangan Grafis"
              className="mt-10 space-y-3 pt-6 border-t border-gray-200/70 dark:border-gray-800"
            >
              <p className="text-center text-xs text-gray-500 dark:text-gray-400 font-medium">
                Menampilkan {startIndex + 1}–
                {Math.min(startIndex + PAGE_SIZE, filteredItems.length)} dari{" "}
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
                      aria-hidden="true"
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
                          aria-hidden="true"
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
                      aria-hidden="true"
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
            </nav>
          )}
        </>
      )}

      <WejanganModal
        items={filteredItems}
        activeIndex={activeIndex}
        portalReady={portalReady}
        onClose={closeModal}
        onPrev={showPrev}
        onNext={showNext}
      />
    </div>
  );
}
