import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import CurrentCompare, { type ComparePlayer } from "@/components/live/CurrentCompare";
import { FreshnessNote, LiveUnavailable } from "@/components/live/parts";
import { playerLines } from "@/lib/live/derive";
import { historicalLink } from "@/lib/live/identity";
import { parsePlayerKey } from "@/lib/live/ids";
import { loadLive } from "@/lib/live/page";
import { liveEnabled } from "@/lib/live/snapshot";
import { freshnessView, seasonText, teamView } from "@/lib/live/view";

export function generateMetadata(): Metadata {
  if (!liveEnabled()) return { title: "Page not found — COURT DNA" };
  return {
    title: "Compare this season — COURT DNA",
    description: "Two current NBA players side by side on the same box-score metrics, windows and definitions.",
    alternates: { canonical: "/compare/current" },
  };
}

/**
 * Current-season comparison. Its own route and parameter namespace (?a=<NBA id>&b=<NBA id>), separate from
 * the historical /compare?a=<id>_<season>&b=… links, which are unchanged.
 */
export default async function CompareCurrentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!liveEnabled()) notFound(); // current-season pages are off on this deployment
  const sp = await searchParams;
  const a = typeof sp.a === "string" ? parsePlayerKey(sp.a) : null;
  const b = typeof sp.b === "string" ? parsePlayerKey(sp.b) : null;
  const live = await loadLive();
  if (!live.ok) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 pt-10 sm:px-6 md:px-8">
        <h1 className="font-display text-4xl text-ink">Compare this season</h1>
        <div className="mt-6"><LiveUnavailable reason={live.reason} /></div>
      </div>
    );
  }
  const s = live.season;
  // Only the two selected players' game lines are sent to the browser; the picker gets names only.
  const options: Array<{ id: string; name: string; team: string; games: number }> = [];
  for (const [id, p] of s.players) {
    const lines = playerLines(s, id);
    if (lines.length) options.push({ id, name: p.name, team: teamView(s.teams, lines[lines.length - 1].teamId).abbrev, games: lines.length });
  }
  options.sort((x, y) => x.name.localeCompare(y.name));
  const pick = (id: string | null): ComparePlayer | null => {
    if (!id) return null;
    const lines = playerLines(s, id);
    const name = s.players.get(id)?.name;
    if (!lines.length || !name) return null;
    const link = historicalLink(id, name);
    return { id, name, team: teamView(s.teams, lines[lines.length - 1].teamId).abbrev, lines, historicalId: link.status === "linked" ? link.courtDnaId : null };
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-8 pt-8 sm:px-6 md:px-8 md:pt-10">
      <header className="border-b border-line pb-5">
        <p className="text-sm text-stone">{seasonText(s.season)} regular season · same definitions for both players</p>
        <h1 className="font-display mt-1 text-4xl leading-none text-ink sm:text-5xl">Compare this season</h1>
        <p className="mt-3 max-w-prose text-sm text-stone">
          Box-score metrics only. For style similarity across 30 seasons, use the{" "}
          <Link href="/compare" className="link-accent">historical Compare</Link>; the historical Style Match isn&rsquo;t computed for current-season data.
        </p>
      </header>
      <CurrentCompare options={options} a={pick(a)} b={pick(b)} />
      <FreshnessNote f={freshnessView(s.freshness)} className="mt-10" />
    </div>
  );
}
