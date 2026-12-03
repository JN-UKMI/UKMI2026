"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  BookOpen,
  Search,
  X,
  ChevronDown,
  FileText,
  Scale,
  CheckCircle2,
  Circle,
  ExternalLink,
  Layers,
  User,
  Tag,
} from "lucide-react";
import type { MantubaBook, MantubaContent } from "@/lib/types";

interface MantubaClientProps {
  data: MantubaContent;
}

const STORAGE_KEY = "jnukmi_mantuba_read_v1";
const READ_EVENT = "jnukmi:mantuba-read-change";
const EMPTY_READ_IDS: string[] = [];

let cachedRaw: string | null = null;
let cachedReadIds: string[] = EMPTY_READ_IDS;

function getReadIdsSnapshot(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedReadIds;
    cachedRaw = raw;
    if (!raw) {
      cachedReadIds = EMPTY_READ_IDS;
      return cachedReadIds;
    }
    const parsed = JSON.parse(raw);
    cachedReadIds = Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : EMPTY_READ_IDS;
    return cachedReadIds;
  } catch {
    return EMPTY_READ_IDS;
  }
}

function getServerReadIdsSnapshot(): string[] {
  return EMPTY_READ_IDS;
}

function subscribeReadIds(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(READ_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(READ_EVENT, callback);
  };
}

function saveReadIds(next: string[]): void {
  try {
    const serialized = JSON.stringify(next);
    localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedReadIds = next;
    window.dispatchEvent(new Event(READ_EVENT));
  } catch {
    // Ignore storage errors
  }
}

function BookAccordionItem({
  book,
  index,
  isOpen,
  isRead,
  onToggleOpen,
  onToggleRead,
}: {
  book: MantubaBook;
  index: number;
  isOpen: boolean;
  isRead: boolean;
  onToggleOpen: () => void;
  onToggleRead: () => void;
}) {
  const [activeTab, setActiveTab] = useState<"ulasan" | "pertimbangan">("ulasan");

  return (
    <div
      className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
        isOpen
          ? "border-forest-600 dark:border-lime bg-white dark:bg-gray-900 shadow-md"
          : "border-gray-200/80 dark:border-gray-800 bg-white/90 dark:bg-gray-900/80 hover:border-forest-600/60 dark:hover:border-lime/60"
      }`}
    >
      {/* Book Summary Row */}
      <div className="flex items-stretch">
        <button
          type="button"
          onClick={onToggleRead}
          aria-label={isRead ? `Batalkan tanda sudah dibaca untuk ${book.title}` : `Tandai ${book.title} sudah dibaca`}
          title={isRead ? "Sudah dibaca" : "Tandai sudah dibaca"}
          className="pl-3.5 sm:pl-4 pr-2 py-3.5 flex items-center justify-center text-gray-400 hover:text-forest-600 dark:hover:text-lime transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
        >
          {isRead ? (
            <CheckCircle2 className="w-5 h-5 text-forest-600 dark:text-lime" />
          ) : (
            <Circle className="w-5 h-5" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={isOpen}
          className="flex-1 min-w-0 py-3.5 pr-4 pl-1 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-[11px] font-mono font-bold text-gray-400 dark:text-gray-500">
                {String(index + 1).padStart(2, "0")}.
              </span>
              <h3
                className={`text-sm sm:text-base font-bold leading-snug transition-colors ${
                  isRead
                    ? "text-forest-700 dark:text-lime"
                    : "text-gray-900 dark:text-white"
                }`}
              >
                {book.title}
              </h3>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
              {book.author && (
                <span className="inline-flex items-center gap-1">
                  <User className="w-3 h-3 text-forest-600 dark:text-lime shrink-0" />
                  <span>{book.author}</span>
                </span>
              )}
              {book.tema && (
                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-forest-50 dark:bg-forest-950/70 text-forest-700 dark:text-lime font-medium">
                  <Tag className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate max-w-[260px] sm:max-w-none">{book.tema}</span>
                </span>
              )}
            </div>
          </div>

          <ChevronDown
            className={`w-4 h-4 sm:w-5 sm:h-5 text-gray-400 dark:text-gray-500 shrink-0 transition-transform duration-200 ${
              isOpen ? "rotate-180 text-forest-600 dark:text-lime" : ""
            }`}
          />
        </button>
      </div>

      {/* Expanded Book Detail Panel */}
      {isOpen && (
        <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-gray-100 dark:border-gray-800">
          {/* Tabs: Ulasan | Pertimbangan */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div
              role="tablist"
              aria-label={`Detail buku ${book.title}`}
              className="inline-flex rounded-xl p-1 bg-gray-100 dark:bg-gray-800/80 border border-gray-200/70 dark:border-gray-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "ulasan"}
                onClick={() => setActiveTab("ulasan")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === "ulasan"
                    ? "bg-forest-600 text-white shadow-xs"
                    : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Ulasan</span>
              </button>
              {book.pertimbangan.length > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "pertimbangan"}
                  onClick={() => setActiveTab("pertimbangan")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    activeTab === "pertimbangan"
                      ? "bg-forest-600 text-white shadow-xs"
                      : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>Pertimbangan</span>
                </button>
              )}
            </div>

            {book.info_url && (
              <a
                href={book.info_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-lime bg-lime/10 text-forest-700 dark:text-lime hover:bg-lime hover:text-forest-950 transition-colors"
              >
                <span>Info Selengkapnya</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {/* Tab Content */}
          {activeTab === "ulasan" ? (
            <div className="rounded-xl bg-forest-50/50 dark:bg-forest-950/30 border border-forest-100 dark:border-forest-900/60 p-4">
              <p className="text-sm text-gray-700 dark:text-gray-200 leading-relaxed">
                {book.ulasan}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-gray-200/80 dark:border-gray-800 overflow-hidden divide-y divide-gray-200/70 dark:divide-gray-800">
              {book.pertimbangan.map((item) => (
                <div
                  key={item.label}
                  className="grid grid-cols-1 md:grid-cols-12 gap-1.5 md:gap-4 p-3.5 sm:p-4 bg-white dark:bg-gray-900/60"
                >
                  <div className="md:col-span-4 lg:col-span-3">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-forest-700 dark:text-lime">
                      {item.label}
                    </span>
                  </div>
                  <div className="md:col-span-8 lg:col-span-9">
                    <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                      {item.value}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function MantubaClient({ data }: MantubaClientProps) {
  const [query, setQuery] = useState("");
  const [selectedStageId, setSelectedStageId] = useState<string>("all");
  const [openStages, setOpenStages] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    data.stages.forEach((stage, idx) => {
      initial[stage.id] = idx === 0;
    });
    return initial;
  });
  const [openBookId, setOpenBookId] = useState<string | null>(null);
  const readIds = useSyncExternalStore(
    subscribeReadIds,
    getReadIdsSnapshot,
    getServerReadIdsSnapshot
  );

  const toggleRead = (bookId: string) => {
    const next = readIds.includes(bookId)
      ? readIds.filter((id) => id !== bookId)
      : [...readIds, bookId];
    saveReadIds(next);
  };

  const totalBooks = useMemo(
    () => data.stages.reduce((acc, s) => acc + s.books.length, 0),
    [data.stages]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredStages = useMemo(() => {
    return data.stages
      .filter((stage) => selectedStageId === "all" || stage.id === selectedStageId)
      .map((stage) => {
        if (!normalizedQuery) return stage;
        const stageMatches = stage.name.toLowerCase().includes(normalizedQuery);
        const books = stageMatches
          ? stage.books
          : stage.books.filter((b) => {
              const haystack = [
                b.title,
                b.author || "",
                b.tema || "",
                b.ulasan,
                ...b.pertimbangan.map((p) => `${p.label} ${p.value}`),
              ]
                .join(" ")
                .toLowerCase();
              return haystack.includes(normalizedQuery);
            });
        return { ...stage, books };
      })
      .filter((stage) => stage.books.length > 0);
  }, [data.stages, selectedStageId, normalizedQuery]);

  const visibleBookCount = useMemo(
    () => filteredStages.reduce((acc, s) => acc + s.books.length, 0),
    [filteredStages]
  );

  const readCount = readIds.length;
  const readPercent = totalBooks > 0 ? Math.round((readCount / totalBooks) * 100) : 0;

  const toggleStage = (stageId: string) => {
    setOpenStages((prev) => ({ ...prev, [stageId]: !prev[stageId] }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    data.stages.forEach((s) => {
      next[s.id] = true;
    });
    setOpenStages(next);
  };

  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    data.stages.forEach((s) => {
      next[s.id] = false;
    });
    setOpenStages(next);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 sm:space-y-8">
      {/* Intro & Reading Progress Summary */}
      <div className="rounded-3xl border border-lime/70 dark:border-lime/70 bg-white dark:bg-gray-900 p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-forest-700 dark:text-lime">
              <Layers className="w-4 h-4" />
              <span>
                {data.stages.length} Tahap Pembelajaran · {totalBooks} Referensi Buku
              </span>
            </div>
            <p className="text-sm sm:text-base text-gray-600 dark:text-gray-300 leading-relaxed">
              {data.description}
            </p>
          </div>

          {/* Reading Progress Pill */}
          <div className="shrink-0 rounded-2xl bg-forest-50 dark:bg-forest-950/60 border border-forest-200/80 dark:border-forest-800 px-4 py-3 min-w-[200px]">
            <div className="flex items-center justify-between text-xs font-bold mb-1.5">
              <span className="text-forest-800 dark:text-gray-200">Progres Bacaan</span>
              <span className="text-forest-700 dark:text-lime font-mono">
                {readCount}/{totalBooks} ({readPercent}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-forest-100 dark:bg-gray-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-forest-600 dark:bg-lime transition-all duration-300"
                style={{ width: `${readPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari judul buku, penulis, tema, atau kata kunci..."
              aria-label="Cari buku di Mantuba"
              className="w-full pl-11 pr-10 py-3 rounded-2xl border-2 border-forest-600/40 dark:border-lime/50 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:border-forest-600 dark:focus:border-lime transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Hapus pencarian"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={expandAll}
              className="px-3.5 py-2.5 rounded-xl text-xs font-bold border border-lime bg-white dark:bg-gray-900 text-forest-700 dark:text-lime hover:bg-forest-50 dark:hover:bg-forest-950/60 transition-colors cursor-pointer"
            >
              Buka Semua
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="px-3.5 py-2.5 rounded-xl text-xs font-bold border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 hover:border-forest-600 dark:hover:border-lime transition-colors cursor-pointer"
            >
              Tutup Semua
            </button>
          </div>
        </div>

        {/* Stage Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedStageId("all")}
            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              selectedStageId === "all"
                ? "bg-forest-600 text-white border-forest-600 dark:bg-lime dark:text-forest-950 dark:border-lime shadow-xs"
                : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-800 hover:border-forest-600 dark:hover:border-lime"
            }`}
          >
            Semua ({totalBooks})
          </button>
          {data.stages.map((stage) => {
            const active = selectedStageId === stage.id;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => {
                  setSelectedStageId(stage.id);
                  setOpenStages((prev) => ({ ...prev, [stage.id]: true }));
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  active
                    ? "bg-forest-600 text-white border-forest-600 dark:bg-lime dark:text-forest-950 dark:border-lime shadow-xs"
                    : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-800 hover:border-forest-600 dark:hover:border-lime"
                }`}
              >
                <span className="font-mono opacity-80">{stage.number}</span>
                <span>{stage.name}</span>
              </button>
            );
          })}
        </div>

        {(normalizedQuery || selectedStageId !== "all") && (
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
            Menampilkan <span className="font-bold text-forest-700 dark:text-lime">{visibleBookCount}</span> buku
            {normalizedQuery ? ` untuk kata kunci "${query.trim()}"` : ""}.
          </p>
        )}
      </div>

      {/* Stages Accordion List */}
      {filteredStages.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-gray-300 dark:border-gray-700 bg-white/70 dark:bg-gray-900/50 py-14 px-6 text-center">
          <BookOpen className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
          <p className="text-sm font-bold text-gray-700 dark:text-gray-200">
            Tidak ditemukan buku yang cocok.
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Coba gunakan kata kunci lain atau pilih filter &ldquo;Semua&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSelectedStageId("all");
            }}
            className="mt-4 px-4 py-2 rounded-xl text-xs font-bold bg-forest-600 text-white dark:bg-lime dark:text-forest-950 hover:opacity-90 transition-opacity cursor-pointer"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredStages.map((stage) => {
            const isStageOpen = Boolean(normalizedQuery) || selectedStageId !== "all" || Boolean(openStages[stage.id]);
            const stageReadCount = stage.books.filter((b) => readIds.includes(b.id)).length;

            return (
              <section
                key={stage.id}
                aria-labelledby={`stage-${stage.id}`}
                className="rounded-3xl border-2 border-forest-600/25 dark:border-lime/40 bg-forest-50/40 dark:bg-gray-900/40 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleStage(stage.id)}
                  aria-expanded={isStageOpen}
                  className="w-full px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 text-left bg-white dark:bg-gray-900 hover:bg-forest-50/50 dark:hover:bg-gray-800/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-forest-600 dark:bg-lime text-white dark:text-forest-950 font-mono font-black text-sm sm:text-base flex items-center justify-center shrink-0 shadow-xs">
                      {stage.number}
                    </span>
                    <div className="min-w-0">
                      <h2
                        id={`stage-${stage.id}`}
                        className="text-base sm:text-xl font-black text-forest-900 dark:text-white tracking-tight truncate"
                      >
                        {stage.name}
                      </h2>
                      <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mt-0.5">
                        {stage.books.length} buku
                        {stageReadCount > 0 && (
                          <span className="text-forest-700 dark:text-lime font-bold">
                            {" "}· {stageReadCount} selesai
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <ChevronDown
                    className={`w-5 h-5 text-forest-600 dark:text-lime shrink-0 transition-transform duration-200 ${
                      isStageOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isStageOpen && (
                  <div className="p-3.5 sm:p-5 space-y-2.5 sm:space-y-3 border-t border-gray-100 dark:border-gray-800">
                    {stage.books.map((book, idx) => (
                      <BookAccordionItem
                        key={book.id}
                        book={book}
                        index={idx}
                        isOpen={openBookId === book.id}
                        isRead={readIds.includes(book.id)}
                        onToggleOpen={() =>
                          setOpenBookId((prev) => (prev === book.id ? null : book.id))
                        }
                        onToggleRead={() => toggleRead(book.id)}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
