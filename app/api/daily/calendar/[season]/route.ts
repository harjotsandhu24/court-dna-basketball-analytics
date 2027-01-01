import { NextResponse } from "next/server";
import { seasonCalendar } from "@/lib/live/calendar";
import { calendarRange } from "@/lib/live/calendarRange";
import { leagueDateOf } from "@/lib/live/dates";
import { loadLive } from "@/lib/live/page";
import { liveEnabled } from "@/lib/live/snapshot";

export const revalidate = false; // Jan 2027 (Hobby budget): rebuilt only when the source publishes (lib/live/refreshTag.ts, app/api/cron/refresh); completed seasons stay cached.

/** No seasons are built ahead of time; each is rendered on first request and then regenerated like a static page. */
export async function generateStaticParams() {
  return [];
}

const noStore = { "cache-control": "no-store" };

/**
 * DNA Daily calendar for one season (season = the year it ends, e.g. 2027 for 2026-27): each game day's status and the
 * supported range. Read-only. Uses the same season data as the edition pages. A failed refresh keeps the last good one.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ season: string }> }) {
  if (!liveEnabled()) return NextResponse.json({ error: "unavailable", reason: "disabled" }, { status: 404, headers: noStore });
  const { season: raw } = await params;
  const season = /^\d{4}$/.test(raw) ? Number(raw) : NaN;
  const range = await calendarRange();
  if (!range) throw new Error("calendar: source range unavailable");
  if (!Number.isFinite(season) || season < range.firstSeason || season > range.lastSeason) {
    return NextResponse.json({ error: "out_of_range", range }, { status: 404, headers: noStore });
  }
  const live = await loadLive(season);
  if (!live.ok) {
    if (process.env.NEXT_PHASE !== "phase-production-build") throw new Error(`calendar: ${live.reason}`);
    return NextResponse.json({ error: "unavailable", reason: live.reason, range }, { status: 503, headers: noStore });
  }
  return NextResponse.json({ ...seasonCalendar(live.season, leagueDateOf(new Date())), range });
}
