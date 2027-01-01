import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { notFound } from "next/navigation";
import CompareHistory from "@/components/live/CompareHistory";
import { parsePlayerKey } from "@/lib/live/ids";
import { historicalLink } from "@/lib/live/identity";
import { loadLive } from "@/lib/live/page";
import { currentSeason, liveEnabled } from "@/lib/live/snapshot";
import { loadStyle, styleReplayEnabled } from "@/lib/live/style";
import { parsePlayerSeasonKey } from "@/lib/similarity";
import { playerStyleState } from "@/lib/style/season";
import { parseLeagueDate } from "@/lib/live/dates";
import { seasonText, teamView } from "@/lib/live/view";
import { playerLines } from "@/lib/live/derive";
import { SEASON_MIN } from "@/lib/config";

/**
 * This season vs history: one current player's provisional Style Match profile against one historical
 * player-season. The original /compare (two historical player-seasons, `?a=<id>_<season>&b=…`) is unchanged.
 *   /compare/history?a=<NBA person id>&b=<COURT DNA id>_<season>[&at=<snapshot date>]
 */
export const metadata: Metadata = { title: "This season vs history — Compare — COURT DNA" };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

export default async function CompareHistoryPage({ searchParams }: { searchParams: Search }) {
  if (!liveEnabled()) notFound();
  const sp = await searchParams;
  const nbaId = parsePlayerKey(one(sp.a) ?? "");
  const hist = parsePlayerSeasonKey(one(sp.b));
  const at = parseLeagueDate(one(sp.at) ?? "");
  const replay = Number(one(sp.season));
  const season = Number.isInteger(replay) && replay >= SEASON_MIN && replay < currentSeason() && styleReplayEnabled() ? replay : currentSeason();
  if (!nbaId) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 md:px-8">
        <h1 className="font-display text-4xl text-ink">This season vs history</h1>
        <p className="mt-3 text-stone">Open a current player&rsquo;s Player Evolution page and choose a historical match to compare.</p>
        <p className="mt-4 text-sm"><Link href="/compare" className="link-accent">Compare two historical player-seasons instead</Link></p>
      </div>
    );
  }
  const [live, style] = await Promise.all([loadLive(season), loadStyle(season)]);
  const name = (live.ok ? live.season.players.get(nbaId)?.name : null) ?? `Player ${nbaId}`;
  const link = historicalLink(nbaId, live.ok ? live.season.players.get(nbaId)?.name ?? null : null);
  const state = playerStyleState(style.ok ? style.style : null, nbaId);
  const snapshots = state.kind === "open" ? state.snapshots : [];
  const snap = (at && snapshots.find((s) => s.through === at)) || snapshots[snapshots.length - 1] || null;
  // The current team, for the faded logo behind the current player's portrait (same rule as Player Evolution).
  const lines = live.ok ? playerLines(live.season, nbaId) : [];
  const team = live.ok && lines.length ? teamView(live.season.teams, lines[lines.length - 1].teamId) : null;
  return (
    <CompareHistory
      season={season}
      seasonText={seasonText(season)}
      nbaId={nbaId}
      name={name}
      team={team?.abbrev ?? null}
      teamId={team?.id ?? null}
      historicalId={link.status === "linked" ? link.courtDnaId : null}
      snapshot={snap}
      closedState={state.kind === "open" ? null : state}
      hist={hist}
      replay={season !== currentSeason()}
      evolutionHref={season === currentSeason() ? `/players/${nbaId}/current` : `/qa/style/${season}/${nbaId}`}
    />
  );
}
