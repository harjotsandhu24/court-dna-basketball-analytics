import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DailyEdition from "@/components/live/DailyEdition";
import { LiveUnavailable } from "@/components/live/parts";
import HistoricalShowcases from "@/components/home/HistoricalShowcases";
import { formatLeagueDate, leagueDateOf, parseLeagueDate, seasonForDate } from "@/lib/live/dates";
import { scheduleDates } from "@/lib/live/derive";
import { loadLive } from "@/lib/live/page";
import { liveEnabled } from "@/lib/live/snapshot";

export const revalidate = false; // Jan 2027 (Hobby budget): rebuilt only when the source publishes (lib/live/refreshTag.ts, app/api/cron/refresh); completed seasons stay cached.

/** No pages are built ahead of time; each is rendered on first request and then regenerated like a static page. */
export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ date: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  if (!liveEnabled()) return { title: "Page not found — COURT DNA" };
  const { date } = await params;
  const d = parseLeagueDate(date);
  if (!d) return { title: "Edition not found — COURT DNA" };
  return {
    title: `DNA Daily, ${formatLeagueDate(d, { year: true })} — COURT DNA`,
    description: `NBA games, results and standout performances for ${formatLeagueDate(d, { year: true })}.`,
    alternates: { canonical: `/daily/${d}` },
  };
}

/** Archived (or upcoming) edition for one league date. Dates outside the season's schedule are a 404. */
export default async function DailyPage({ params }: { params: Params }) {
  if (!liveEnabled()) notFound(); // current-season pages are off on this deployment
  const { date: raw } = await params;
  const date = parseLeagueDate(raw);
  if (!date) notFound();
  const live = await loadLive(seasonForDate(date));
  if (!live.ok) {
    return (
      <div className="mx-auto max-w-[1400px] px-4 pt-10 sm:px-6 md:px-8">
        <h1 className="font-display text-4xl text-ink">{formatLeagueDate(date, { year: true })}</h1>
        <div className="mt-6"><LiveUnavailable reason={live.reason} /></div>
        <HistoricalShowcases />
      </div>
    );
  }
  const dates = scheduleDates(live.season);
  // Allow a week either side of the published schedule (to say "beyond the schedule"), nothing further.
  if (!dates.length || date < shift(dates[0], -7) || date > shift(dates[dates.length - 1], 7)) notFound();
  return <DailyEdition s={live.season} date={date} today={leagueDateOf(new Date())} />;
}

function shift(d: string, n: number) {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
}
