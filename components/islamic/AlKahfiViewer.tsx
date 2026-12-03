"use client";

import { useState, useEffect } from "react";
import { AyatCard } from "./AyatCard";
import { Eye, EyeOff } from "lucide-react";

interface Ayat {
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  teksIndonesia: string;
}

interface AlKahfiViewerProps {
  ayatList: Ayat[];
}

export function AlKahfiViewer({ ayatList }: AlKahfiViewerProps) {
  const [showGlobalLatin, setShowGlobalLatin] = useState(true);
  const [showGlobalTranslation, setShowGlobalTranslation] = useState(true);
  const [bookmarkedAyat, setBookmarkedAyat] = useState<number | null>(null);

  // Read saved bookmark on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedBookmark = localStorage.getItem("ukmi_alkahfi_bookmark");
      if (savedBookmark) {
        const ayatNum = parseInt(savedBookmark, 10);
        if (!isNaN(ayatNum)) {
          // eslint-disable-next-line react-hooks/set-state-in-effect -- restore saved bookmark on mount
          setBookmarkedAyat(ayatNum);
        }
      }
    }
  }, []);

  const toggleBookmark = (nomorAyat: number) => {
    if (bookmarkedAyat === nomorAyat) {
      setBookmarkedAyat(null);
      if (typeof window !== "undefined") {
        localStorage.removeItem("ukmi_alkahfi_bookmark");
      }
    } else {
      setBookmarkedAyat(nomorAyat);
      if (typeof window !== "undefined") {
        localStorage.setItem("ukmi_alkahfi_bookmark", String(nomorAyat));
      }
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6 relative">
      {/* Global Toggle Toolbar */}
      <div className="flex flex-wrap items-center justify-end gap-3 pr-2">
        {/* Toggle Latin */}
        <button
          type="button"
          onClick={() => setShowGlobalLatin(!showGlobalLatin)}
          aria-pressed={showGlobalLatin}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition-all duration-200 shadow-sm border-2 cursor-pointer motion-safe:hover:scale-105 active:scale-95 ${
            showGlobalLatin
              ? "bg-forest-600 dark:bg-forest-700 hover:bg-forest-800 text-white border-forest-600 dark:border-lime hover:border-lime dark:hover:border-lime"
              : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-forest-600 dark:border-lime hover:border-lime dark:hover:border-lime hover:text-forest-700 dark:hover:text-lime hover:bg-forest-50 dark:hover:bg-gray-750"
          }`}
        >
          {showGlobalLatin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>Latin</span>
        </button>

        {/* Toggle Terjemahan */}
        <button
          type="button"
          onClick={() => setShowGlobalTranslation(!showGlobalTranslation)}
          aria-pressed={showGlobalTranslation}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition-all duration-200 shadow-sm border-2 cursor-pointer motion-safe:hover:scale-105 active:scale-95 ${
            showGlobalTranslation
              ? "bg-forest-600 dark:bg-forest-700 hover:bg-forest-800 text-white border-forest-600 dark:border-lime hover:border-lime dark:hover:border-lime"
              : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-forest-600 dark:border-lime hover:border-lime dark:hover:border-lime hover:text-forest-700 dark:hover:text-lime hover:bg-forest-50 dark:hover:bg-gray-750"
          }`}
        >
          {showGlobalTranslation ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>Terjemahan</span>
        </button>
      </div>

      {/* Verses List - uses content-visibility: auto so off-screen verses skip layout & paint */}
      <div className="space-y-6">
        {ayatList.map((ayat) => (
          <div
            key={ayat.nomorAyat}
            style={{ contentVisibility: "auto", containIntrinsicSize: "auto 260px" }}
          >
            <AyatCard
              nomorAyat={ayat.nomorAyat}
              teksArab={ayat.teksArab}
              teksLatin={ayat.teksLatin}
              teksIndonesia={ayat.teksIndonesia}
              showLatin={showGlobalLatin}
              showTranslation={showGlobalTranslation}
              isBookmarked={bookmarkedAyat === ayat.nomorAyat}
              onToggleBookmark={() => toggleBookmark(ayat.nomorAyat)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
