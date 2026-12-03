import { buildPageMetadata } from "@/lib/page-metadata";
import { loadMantuba } from "@/lib/content";
import { PageHero } from "@/components/layout/PageHero";
import { MantubaClient } from "@/components/islamic/MantubaClient";

export const metadata = buildPageMetadata({
  title: "Mantuba (Manhaj Tugas Baca)",
  description:
    "Peta perjalanan belajar dan daftar referensi bacaan bertahap JN UKMI UNS untuk memperkuat fondasi keislaman, ruhiyah, wawasan, dan kapasitas dakwah.",
  path: "/mantuba",
  tags: [
    "Mantuba JN UKMI",
    "Manhaj Tugas Baca",
    "Referensi Buku Islam Mahasiswa",
    "Kurikulum Bacaan LDK",
  ],
});

export default async function MantubaPage() {
  const data = await loadMantuba();

  return (
    <div className="min-h-screen bg-transparent transition-colors duration-300">
      <PageHero
        badge={data.subtitle}
        title={data.title}
        subtitle={data.tagline}
      />

      <div className="px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <MantubaClient data={data} />
      </div>
    </div>
  );
}
