"use client";

import { useState } from "react";
import { MapPin, ExternalLink } from "lucide-react";
import contactData from "@/content/kontak/main.json";

/**
 * MapEmbed - Click-to-load facade for Google Maps in the global Footer.
 * Avoids downloading ~450KB+ of Google Maps scripts & 16 third-party requests
 * on every single page load until the visitor explicitly clicks to load the map.
 */
export function MapEmbed() {
  const [loaded, setLoaded] = useState(false);

  if (loaded) {
    return (
      <div className="relative w-full h-36 md:h-44 rounded-lg overflow-hidden">
        <iframe
          src={contactData.map_embed_url}
          width="100%"
          height="100%"
          style={{ border: 0, position: "absolute", inset: 0 }}
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          title="Lokasi UNS"
        />
      </div>
    );
  }

  return (
    <div className="relative w-full h-36 md:h-44 rounded-lg overflow-hidden border border-white/15 bg-forest-950/60 flex flex-col items-center justify-center p-4 text-center gap-2.5">
      <div className="flex items-center gap-2 text-lime font-bold text-xs">
        <MapPin className="w-4 h-4 shrink-0" />
        <span>Masjid Nurul Huda UNS, Surakarta</span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setLoaded(true)}
          className="px-3.5 py-1.5 rounded-lg bg-lime text-forest-950 text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
        >
          Muat Peta Interaktif
        </button>
        <a
          href="https://maps.google.com/?q=Masjid+Nurul+Huda+UNS+Surakarta"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/25 text-white/90 hover:border-lime hover:text-lime text-xs font-semibold transition-colors"
        >
          <span>Google Maps</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}
