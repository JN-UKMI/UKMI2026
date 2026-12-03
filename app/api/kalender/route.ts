import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { loadEvents } from "@/lib/content";

export const revalidate = 300;

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
};

/**
 * GET /api/kalender - Public active events from Supabase with fallback to local JSON
 */
export async function GET() {
  const supabase = getSupabaseClient();

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("kalender_events")
        .select("id, title, date, time, location, type, bidang, description")
        .order("date", { ascending: true });

      if (!error && data && data.length > 0) {
        return NextResponse.json(
          { success: true, data, source: "supabase" },
          { headers: CACHE_HEADERS }
        );
      }
    } catch {
      // Fall through to local JSON fallback
    }
  }

  const localData = await loadEvents();
  return NextResponse.json(
    {
      success: true,
      data: localData.events || [],
      source: supabase ? "local-fallback" : "local",
    },
    { headers: CACHE_HEADERS }
  );
}
