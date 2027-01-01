import type { Metadata } from "next";
import { SEASON_COUNT, SEASON_RANGE } from "@/lib/config";
import DailyEdition from "@/components/live/DailyEdition";
import { LiveUnavailable } from "@/components/live/parts";
import { leagueDateOf } from "@/lib/live/dates";
import { loadLive } from "@/lib/live/page";
import { liveEnabled } from "@/lib/live/snapshot";
import HistoricalHome from "@/components/HistoricalHome";
import HistoricalShowcases from "@/components/home/HistoricalShowcases";

export const revalidate = 3600; // Jan 2027 (Hobby budget): hourly, so the date rolls over promptly; one page only. Segment config must be a literal.

export function generateMetadata(): Metadata {
  if (!liveEnabled()) {
    return {
      title: "COURT DNA — Basketball Player Style Explorer",
      description: `Compare NBA players by how they play: style, similarity, shot profiles, career evolution and lineups, ${SEASON_RANGE}.`,
      alternates: { canonical: "/" },
    };
  }
  return {
    title: "DNA Daily — COURT DNA",
    description: `Today's NBA games, last night's results, the night's most impressive and rarest performances, and ${SEASON_COUNT} completed seasons of player style comparisons.`,
    alternates: { canonical: "/" },
  };
}

/** DNA Daily, today's edition (league date in US Eastern time). */
export default async function HomePage() {
  if (!liveEnabled()) return <HistoricalHome />;
  const today = leagueDateOf(new Date());
  const live = await loadLive();
  if (!live.ok) {
    return (
      <div className="mx-auto max-w-[1400px] px-4 pt-10 sm:px-6 md:px-8">
        <p className="text-sm font-medium text-court-orange-bright">DNA Daily</p>
        <h1 className="font-display mt-1 text-4xl text-ink sm:text-5xl">Today in the NBA</h1>
        <div className="mt-6">
          <LiveUnavailable reason={live.reason} />
        </div>
        <HistoricalShowcases />
      </div>
    );
  }
  return <DailyEdition s={live.season} date={today} today={today} home />;
}
