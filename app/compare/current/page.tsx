import { SEASON_MAX } from "@/lib/config";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "@/components/AppLink";
import CurrentCompare, { type ComparePlayer } from "@/components/live/CurrentCompare";
import { FreshnessNote, LiveUnavailable } from "@/components/live/parts";
import { playerLines } from "@/lib/live/derive";
import { historicalLink } from "@/lib/live/identity";
import { parsePlayerKey } from "@/lib/live/ids";
import { loadLive } from "@/lib/live/page";
import { liveEnabled } from "@/lib/live/snapshot";
import { freshnessView, seasonText, teamView } from "@/lib/live/view";
import PlayerViews from "@/components/nav/PlayerViews";
import SearchContext from "@/components/nav/SearchContext";
import LATEST_PROFILE_JSON from "@/lib/live/data/latest-profile-season.json";
import { surname } from "@/lib/names";
const LATEST_PROFILE = LATEST_PROFILE_JSON as Record<string, number>;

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
  // For the header search: which players with games this season also have a COURT DNA history (id -> NBA id).
  const searchable: Record<string, string> = {};
  for (const o of options) {
    const l = historicalLink(o.id, o.name);
    if (l.status === "linked") searchable[l.courtDnaId] = o.id;
  }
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
        <p className="text-sm text-stone">{seasonText(s.season)} regular season</p>
        <h1 className="font-display mt-1 text-4xl leading-none text-ink sm:text-5xl">Compare this season</h1>
        <p className="mt-3 max-w-prose text-sm text-stone">
          Two current players, stat by stat, over the same stretch of games. For NBA history, open a player&rsquo;s page or the{" "}
          <Link href="/compare" className="link-accent">historical Compare</Link>.
        </p>
      </header>
      <SearchContext currentCompare={{ a: pick(a)?.id ?? null, b: pick(b)?.id ?? null, players: searchable }} />
      {/* Each selected player's other views (players with a COURT DNA history), labelled by player; Compare omitted. */}
      {[pick(a), pick(b)].some((p) => p?.historicalId && LATEST_PROFILE[p.historicalId]) && (
        <div className="mt-4 grid gap-1 sm:grid-cols-2 sm:gap-6" data-compare-views>
          {[pick(a), pick(b)].map((p, i) => p?.historicalId && LATEST_PROFILE[p.historicalId] ? (
            <div key={i} className="min-w-0" data-compare-views-side={i ? "b" : "a"}>
              {/* This season's comparison: Career Explorer and the Shot Chart open on 2026-27, Player DNA on his latest completed
                  season, as from Player Evolution (Dec 17 navigation audit). */}
              <PlayerViews playerId={p.historicalId} name={p.name} season={SEASON_MAX + 1} latestSeason={LATEST_PROFILE[p.historicalId]} current={null} live omit={["compare"]} label={`${surname(p.name)}:`} />
            </div>
          ) : <div key={i} />)}
        </div>
      )}
      <CurrentCompare options={options} a={pick(a)} b={pick(b)} />
      <FreshnessNote f={freshnessView(s.freshness)} className="mt-10" />
    </div>
  );
}
