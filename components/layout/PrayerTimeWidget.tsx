"use client";

import { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { Clock, Sun, Sunrise, Sunset, Moon } from "lucide-react";
import type { PrayerData } from "@/lib/prayer-times";
import { getNextPrayer } from "@/lib/prayer-times";

const PrayerScheduleModal = dynamic(
  () => import("./PrayerScheduleModal").then((m) => m.PrayerScheduleModal),
  { ssr: false }
);

const PRAYER_ICONS: Record<string, typeof Sun> = {
  Imsak: Moon,
  Subuh: Sunrise,
  Terbit: Sun,
  Dzuhur: Sun,
  Ashar: Sun,
  Maghrib: Sunset,
  Isya: Moon,
};

function getCacheKey(lat?: number, lng?: number): string {
  const today = new Date().toISOString().slice(0, 10);
  const coordPart =
    lat !== undefined && lng !== undefined
      ? `${lat.toFixed(2)},${lng.toFixed(2)}`
      : "default";
  return `ukmi_prayer_v1_${today}_${coordPart}`;
}

export function PrayerTimeWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [prayerData, setPrayerData] = useState<PrayerData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  // Keep live time updated every 30s for widget display
  useEffect(() => {
    const initId = requestAnimationFrame(() => setNow(new Date()));
    const interval = setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => {
      cancelAnimationFrame(initId);
      clearInterval(interval);
    };
  }, []);

  const fetchTimings = useCallback(async (lat?: number, lng?: number, city?: string, skipCache = false) => {
    const cacheKey = getCacheKey(lat, lng);
    if (!skipCache) {
      try {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as PrayerData;
          if (parsed && parsed.timings) {
            setPrayerData(parsed);
            setIsLoading(false);
            return;
          }
        }
      } catch {
        // Ignore sessionStorage errors
      }
    }

    setIsLoading(true);
    try {
      let url = "/api/jadwal-sholat";
      const params = new URLSearchParams();
      if (lat !== undefined && lng !== undefined) {
        params.set("lat", lat.toString());
        params.set("lng", lng.toString());
      }
      if (city) {
        params.set("city", city);
      }
      if (params.toString()) {
        url += `?${params.toString()}`;
      }

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (data.ok) {
          setPrayerData(data);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify(data));
          } catch {
            // Ignore quota errors
          }
        }
      }
    } catch (err) {
      console.error("[PrayerTimeWidget] Failed to fetch prayer times:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial fetch (cached in sessionStorage per day + coords)
  useEffect(() => {
    let lat: number | undefined;
    let lng: number | undefined;
    let city: string | undefined;

    try {
      const savedCoords = sessionStorage.getItem("user_coords");
      if (savedCoords) {
        const parsed = JSON.parse(savedCoords);
        if (parsed.lat && parsed.lng) {
          lat = parsed.lat;
          lng = parsed.lng;
          city = parsed.city;
        }
      }
    } catch {
      // Ignore storage errors
    }

    const timer = setTimeout(() => {
      void fetchTimings(lat, lng, city);
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchTimings]);

  // Handle GPS location detection
  const handleDetectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      alert("Geolokasi tidak didukung oleh browser Anda.");
      return;
    }

    setIsDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          sessionStorage.setItem(
            "user_coords",
            JSON.stringify({ lat, lng, city: "Lokasi Anda" })
          );
        } catch {}
        await fetchTimings(lat, lng, "Lokasi Anda", true);
        setIsDetectingLocation(false);
      },
      (err) => {
        console.warn("Geolocation permission denied or failed:", err);
        setIsDetectingLocation(false);
        void fetchTimings(undefined, undefined, undefined, true);
      },
      { timeout: 8000, maximumAge: 300000 }
    );
  }, [fetchTimings]);

  const timings = prayerData?.timings;
  const nextPrayer = timings && now ? getNextPrayer(timings, now) : null;
  const NextIcon = nextPrayer ? PRAYER_ICONS[nextPrayer.name] || Clock : Clock;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Lihat jadwal sholat lengkap"
        title="Klik untuk melihat Jadwal Sholat Lengkap"
        className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-transparent hover:bg-forest-50/80 dark:hover:bg-forest-950/60 text-forest-900 dark:text-gray-100 border border-gray-300/80 dark:border-lime/40 hover:border-forest-600 dark:hover:border-lime transition-all duration-200 motion-safe:hover:-translate-y-0.5 active:scale-95 cursor-pointer group"
      >
        <div className="flex items-center justify-center w-6 h-6 rounded-md bg-forest-600/10 dark:bg-lime/10 border border-forest-600/20 dark:border-lime/30 text-forest-600 dark:text-lime shrink-0 group-hover:border-lime/60 transition-colors">
          <NextIcon className="w-3.5 h-3.5" />
        </div>

        <div className="flex flex-col text-left leading-none gap-0.5">
          {isLoading || !nextPrayer ? (
            <>
              <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                SHOLAT
              </span>
              <span className="text-xs font-mono font-black text-forest-600 dark:text-lime">
                --:--
              </span>
            </>
          ) : (
            <>
              <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 group-hover:text-forest-600 dark:group-hover:text-lime transition-colors">
                {nextPrayer.name}
              </span>
              <span className="text-xs font-mono font-black text-forest-950 dark:text-lime tracking-tight">
                {nextPrayer.time}
              </span>
            </>
          )}
        </div>
      </button>

      {isOpen && (
        <PrayerScheduleModal
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          prayerData={prayerData}
          isLoading={isLoading}
          onRefreshLocation={handleDetectLocation}
          isDetectingLocation={isDetectingLocation}
        />
      )}
    </>
  );
}
