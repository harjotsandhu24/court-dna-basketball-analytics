import TeamLogo from "@/components/TeamLogo";
import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { teamColors } from "@/lib/teamColors";
import { notFound } from "next/navigation";
import PlayerEvolution, { type EvolutionLine } from "@/components/live/PlayerEvolution";
import FavoritePlayerButton from "@/components/live/FavoritePlayerButton";
import { FreshnessNote, LiveUnavailable } from "@/components/live/parts";
import { formatLeagueDate } from "@/lib/live/dates";
import { playerLines } from "@/lib/live/derive";
import { historicalLink, photoIdFor } from "@/lib/live/identity";
import ResponsivePhoto from "@/components/ResponsivePhoto";
import { parsePlayerKey } from "@/lib/live/ids";
import { formatMetric, metricOver } from "@/lib/live/metrics";
import { loadLive } from "@/lib/live/page";
import { liveEnabled } from "@/lib/live/snapshot";
import { loadStyle } from "@/lib/live/style";
import { playerStyleState } from "@/lib/style/season";
import StyleMatches from "@/components/live/StyleMatches";
import { freshnessView, seasonText, teamView } from "@/lib/live/view";
import FitName from "@/components/FitName";
import PlayerViews from "@/components/nav/PlayerViews";
import SearchContext from "@/components/nav/SearchContext";
import { SEASON_MAX, seasonLabel } from "@/lib/config";
import latestProfile from "@/lib/live/data/latest-profile-season.json";

/** "Taylor Hendricks’", "Stephen Curry’s". */
function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}\u2019` : `${name}\u2019s`;
}

/** Each linked player's latest season with a COURT DNA profile (scripts/build_latest_profile_seasons.py). */
const LATEST_PROFILE = latestProfile as Record<string, number>;

export const revalidate = false; // Jan 2027 (Hobby budget): rebuilt only when the source publishes (lib/live/refreshTag.ts, app/api/cron/refresh); completed seasons stay cached.

/** No pages are built ahead of time; each is rendered on first request and then regenerated like a static page. */
export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ playerKey: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  if (!liveEnabled()) return { title: "Page not found — COURT DNA" };
  const { playerKey } = await params;
  const id = parsePlayerKey(playerKey);
  if (!id) return { title: "Player not found — COURT DNA" };
  const live = await loadLive().catch(() => null);
  const name = live && live.ok ? live.season.players.get(id)?.name : null;
  return {
    title: name ? `${name}, this season — Player Evolution — COURT DNA` : "Player Evolution — COURT DNA",
    description: name ? `How ${name}'s scoring, efficiency, playmaking and shot selection are changing this season, game by game.` : undefined,
    alternates: { canonical: `/players/${id}/current` },
  };
}

export default async function PlayerCurrentPage({ params }: { params: Params }) {
  if (!liveEnabled()) notFound(); // current-season pages are off on this deployment
  const { playerKey } = await params;
  const id = parsePlayerKey(playerKey);
  if (!id) notFound();
  const live = await loadLive();
  if (!live.ok) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 pt-10 sm:px-6 md:px-8">
        <h1 className="font-display text-4xl text-ink">Player Evolution</h1>
        <div className="mt-6"><LiveUnavailable reason={live.reason} /></div>
      </div>
    );
  }
  const s = live.season;
  const player = s.players.get(id);
  const regular = playerLines(s, id);
  if (!player && !regular.length) notFound();
  const name = player?.name ?? `Player ${id}`;
  const lastTeam = regular.length ? teamView(s.teams, regular[regular.length - 1].teamId) : null;
  const teamsPlayedFor = [...new Set(regular.map((l) => l.teamId))].map((t) => teamView(s.teams, t).abbrev);
  const link = historicalLink(id, player?.name ?? null);
  const lines: EvolutionLine[] = regular.map((l) => {
    const g = s.gamesById.get(l.gameId);
    const mine = g ? (g.homeTeamId === l.teamId ? g.homeScore : g.awayScore) : null;
    const theirs = g ? (g.homeTeamId === l.teamId ? g.awayScore : g.homeScore) : null;
    return { ...l, oppAbbrev: teamView(s.teams, l.oppTeamId).abbrev, result: mine != null && theirs != null ? `${l.win ? "W" : "L"} ${mine}–${theirs}` : l.win == null ? "—" : l.win ? "W" : "L" };
  });
  const totalMin = regular.reduce((a, l) => a + (l.min ?? 0), 0);
  const style = await loadStyle(s.season);
  const styleState = playerStyleState(style.ok ? style.style : null, id);

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-8 pt-7 sm:px-6 md:px-8 md:pt-9">
      {/* Who and when, compactly: the timeline below is the page. */}
      <header
        className="relative overflow-hidden rounded-3xl bg-arena-panel/70"
        style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${teamColors(lastTeam?.abbrev ?? null)[0]} 26%, var(--arena-panel)) 0%, var(--arena-panel) 55%)` }}
      >
        {/* Phase 2 refinement (owner's iPhone): on phones the season line runs across the top, the portrait sits beside
            the name (fully framed, not standing on the stats), and Follow / Compare share one row below, so the
            analysis starts sooner. From 640px up the portrait stands on the stats with the text beside it, as before. */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-end [grid-template-areas:'eye_eye''photo_name''ctl_ctl''stats_stats'] [@media(max-width:17.5em)]:grid-cols-1 [@media(max-width:17.5em)]:[grid-template-areas:'eye''photo''name''ctl''stats'] sm:[grid-template-areas:'photo_eye''photo_name''photo_ctl''stats_stats']" data-evo-hero>
          <p className="px-4 pt-4 text-xs text-stone [grid-area:eye] sm:px-6 sm:pt-6 sm:text-sm lg:pt-8" data-evo-eyebrow>
            Player Evolution · {seasonText(s.season)} regular season
            {lastTeam ? <> · <TeamLogo abbrev={lastTeam.abbrev} teamId={lastTeam.id} size={16} className="mr-1 align-[-3px]" />{lastTeam.name}</> : null}
            {teamsPlayedFor.length > 1 ? <> (also {teamsPlayedFor.slice(0, -1).join(", ")})</> : null}
          </p>
          <div className="stand-sm self-end pl-4 pt-3 [grid-area:photo] sm:pl-5 sm:pt-5" data-evo-photo>
            <ResponsivePhoto playerId={photoIdFor(id, player?.name ?? null)} name={name} team={lastTeam?.abbrev ?? null} teamId={lastTeam?.id ?? null} season="current" mobile={112} desktop={248} shape="wide" priority />
          </div>
          <h1 className="name-fit-box masthead font-display min-w-0 self-end px-4 pt-3 text-[2rem] leading-[0.92] text-ink [grid-area:name] sm:mt-3 sm:px-6 sm:pt-0 sm:text-6xl xl:text-7xl" data-evo-name><FitName name={name} /></h1>
          {/* The follow button sits on its own row: beside the name it moved when the display font loaded (CLS). */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pb-3 pt-2 text-sm [grid-area:ctl] sm:mt-1 sm:gap-x-5 sm:px-6 sm:pb-4 lg:pb-6" data-evo-controls>
            <FavoritePlayerButton playerId={id} name={name} />
            <Link href={`/compare/current?a=${id}`} className="link-accent inline-flex min-h-11 items-center" aria-label="Compare this season">{/* One inline span: in the flex link, a space at the start of a separate item would be dropped ("Comparethis"). */}
              <span>Compare<span className="max-[374px]:hidden"> this season</span></span>
              <span aria-hidden="true" className="ml-1">→</span></Link>
          </div>
          {regular.length > 0 && (
            <dl className="grid grid-cols-3 gap-x-4 gap-y-3 border-t border-white/5 px-4 py-4 [grid-area:stats] sm:grid-cols-6 sm:gap-x-6 sm:px-6" data-season-overview>
              <Stat label="Games" value={String(regular.length)} note={`through ${formatLeagueDate(regular[regular.length - 1].date, { weekday: false })}`} />
              <Stat label="Points" value={formatMetric("pts", metricOver("pts", regular))} note="per game" />
              <Stat label="Rebounds" value={formatMetric("reb", metricOver("reb", regular))} note="per game" />
              <Stat label="Assists" value={formatMetric("ast", metricOver("ast", regular))} note="per game" />
              <Stat label="True shooting" value={formatMetric("ts_pct", metricOver("ts_pct", regular))} note="efficiency" />
              <Stat label="Minutes" value={formatMetric("min", metricOver("min", regular))} note={`per game · ${Math.round(totalMin).toLocaleString()} total`} />
            </dl>
          )}
        </div>
      </header>
      <div className="mt-3 text-sm">
        {link.status === "linked" ? (
          <>
            {LATEST_PROFILE[link.courtDnaId] ? (
              // The same player's other views (his latest COURT DNA season), replacing the single profile link.
              <span className="block" data-evo-views>
                {/* Career Explorer and the Shot Chart open on this season (owner, Dec 15, 2026: Phase A); Player DNA on his latest completed one. */}
                <PlayerViews playerId={link.courtDnaId} name={name} season={SEASON_MAX + 1} latestSeason={LATEST_PROFILE[link.courtDnaId]} current="games" live selfHref={`/players/${id}/current`} />
                <SearchContext current={{ id: link.courtDnaId, season: LATEST_PROFILE[link.courtDnaId] }} />
              </span>
            ) : (
              <Link href={`/career/${link.courtDnaId}?season=${SEASON_MAX + 1}`} className="link-accent inline-flex min-h-11 items-center" data-evo-profile-link>View {possessive(name)} COURT DNA career <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>
            )}
            {/* Phase 2 refinement: this page's numbers are this season's; Playing Style is only built for completed seasons. */}
            <span className="block text-xs text-stone" data-current-style-note>{seasonText(s.season)} stats are shown above. Playing Style and archetypes use completed seasons through {seasonLabel(SEASON_MAX)}.</span>
          </>
        ) : (
          <span className="inline-flex min-h-11 items-center text-stone-light">{link.status === "none" ? "No historical COURT DNA profile (first season, or before the map was built)." : "Historical profile link withheld: names didn't match in the identity check."}</span>
        )}
      </div>

      <div className="mt-4">
        <PlayerEvolution playerId={id} playerName={name} lines={lines} shotsAvailable={s.capabilities.shots} historicalShotsHref={link.status === "linked" ? `/shots?player=${link.courtDnaId}` : null} />
      </div>

      <div className="mt-12">
        <StyleMatches season={s.season} seasonText={seasonText(s.season)} nbaId={id} name={name} historicalId={link.status === "linked" ? link.courtDnaId : null} state={styleState} team={lastTeam?.abbrev ?? null} />
      </div>

      <p className="mt-10 max-w-prose text-xs leading-relaxed text-stone-light">
        Regular season only. &ldquo;Last 10&rdquo; means the last 10 games he played, ending at the selected game; percentages add up the totals first. The page opens on his latest game (or the game in the link) with the longest window that can be compared with the games before it.{" "}
        <Link href="/methodology#current-season" className="underline underline-offset-2 hover:text-ink">Details</Link>
      </p>
      <FreshnessNote f={freshnessView(s.freshness)} className="mt-3" />
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-[11px] text-stone sm:text-xs">{label}</dt>
      <dd className="mt-0.5">
        <span className="font-display text-2xl leading-none tabular text-ink sm:text-3xl xl:text-4xl">{value}</span>
        {note && <span className="block text-xs text-stone-light">{note}</span>}
      </dd>
    </div>
  );
}
