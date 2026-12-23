import { buildPageMetadata } from "@/lib/page-metadata";
import { loadWejanganGrafis } from "@/lib/content";
import { PageHero } from "@/components/layout/PageHero";
import { WejanganGrafisClient } from "@/components/islamic/WejanganGrafisClient";

export const revalidate = 300;

export const metadata = buildPageMetadata({
  title: "Wejangan Grafis",
  description:
    "Kumpulan poster dakwah dan pengingat kebaikan berformat Story karya Bidang Media JN UKMI UNS. Siap dibagikan langsung ke Story WhatsApp.",
  path: "/wejangan-grafis",
  tags: [
    "Wejangan Grafis JN UKMI",
    "Poster Dakwah Story WA",
    "Quote Islami UNS",
    "Bidang Media JN UKMI",
  ],
});

const INITIAL_LQIP_COUNT = 12;

export default async function WejanganGrafisPage() {
  const rawItems = await loadWejanganGrafis();
  // Keep inline base64 LQIP only for the first above-the-fold batch so SSR/RSC
  // HTML stays lean even with 90+ posters in Sanity.
  const items = rawItems.map((item, idx) =>
    idx < INITIAL_LQIP_COUNT ? item : { ...item, lqip: undefined }
  );

  return (
    <div className="min-h-screen bg-transparent transition-colors duration-300">
      <PageHero
        title="Wejangan Grafis"
        subtitle="Koleksi poster pengingat kebaikan karya Bidang Media JN UKMI. Klik gambar untuk melihat detail dan bagikan langsung ke Story WA."
      />

      <div className="px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <WejanganGrafisClient items={items} />
      </div>
    </div>
  );
}
