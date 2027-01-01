import TeamLogo from "@/components/TeamLogo";
import { Fragment } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import { historicalLink, photoIdFor } from "@/lib/live/identity";
import SearchContext from "@/components/nav/SearchContext";
import { teamColors } from "@/lib/teamColors";
import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { notFound } from "next/navigation";
import GamePlayedLike, { type GameMatchEntry } from "@/components/live/GamePlayedLike";
import GameShootingDna, { type GameShooter } from "@/components/live/GameShootingDna";
import { MIN_GAME_SHOTS } from "@/lib/gameShooting";
import { liveGameMatch } from "@/lib/gameMatch/live";
import { leagueDateOf } from "@/lib/live/dates";
import { shiftDate } from "@/lib/live/calendar";
import PregameTrends from "@/components/live/PregameTrends";
import { teamTrendsBefore } from "@/lib/live/pregameTrends";
import BoxScoreTable, { type BoxRow } from "@/components/live/BoxScoreTable";
import { FreshnessNote, LiveUnavailable, RuleNote, SectionHeading } from "@/components/live/parts";
import { formatLeagueDate, formatTipTime } from "@/lib/live/dates";
import { MIN_BASELINE_GAMES, pregameBaseline, seasonIndex, teamFormBefore, last10Record, type TeamForm } from "@/lib/live/derive";
import { gamePeriodScores } from "@/lib/live/events";
import { parseGameId } from "@/lib/live/ids";
import { loadLive } from "@/lib/live/page";
import { liveEnabled } from "@/lib/live/snapshot";
import { periodLabel } from "@/lib/live/pbp";
import { freshnessView, gameRow, seasonText, teamView, tipOffPassed } from "@/lib/live/view";
import type { AssembledSeason } from "@/lib/live/assemble";
import type { LiveGame, PeriodScore, TeamGameLine } from "@/lib/live/types";
import FitName from "@/components/FitName";
import { SEASON_MIN, seasonLabel } from "@/lib/config";

export const revalidate = false; // Jan 2027 (Hobby budget): rebuilt only when the source publishes (lib/live/refreshTag.ts, app/api/cron/refresh); completed seasons stay cached.

/** No pages are built ahead of time; each is rendered on first request and then regenerated like a static page. */
export async function generateStaticParams() {
  return [];
}

type Params = Promise<{ gameId: string }>;

const TYPE_LABEL: Record<string, string> = { regular_season: "Regular season", preseason: "Preseason", playoffs: "Playoffs", play_in: "Play-In", cup_final: "NBA Cup final", all_star: "All-Star", unknown: "" };

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  if (!liveEnabled()) return { title: "Page not found — COURT DNA" };
  const { gameId } = await params;
  const p = parseGameId(gameId);
  if (!p) return { title: "Game not found — COURT DNA" };
  const live = await loadLive(p.season).catch(() => null);
  const g = live && live.ok ? live.season.gamesById.get(p.id) : null;
  if (!live || !live.ok || !g) return { title: "Game DNA — COURT DNA", alternates: { canonical: `/game/${p.id}` } };
  const a = teamView(live.season.teams, g.awayTeamId);
  const h = teamView(live.season.teams, g.homeTeamId);
  const score = g.homeScore != null && g.awayScore != null ? ` ${g.awayScore}–${g.homeScore}` : "";
  return {
    title: `${a.abbrev} at ${h.abbrev}${score}, ${formatLeagueDate(g.date, { weekday: false, year: true })} — Game DNA`,
    description: `${a.name} at ${h.name}: box score, leaders and how each player compared with their own average.`,
    alternates: { canonical: `/game/${p.id}` },
  };
}

export default async function GamePage({ params }: { params: Params }) {
  if (!liveEnabled()) notFound(); // current-season pages are off on this deployment
  const { gameId } = await params;
  const p = parseGameId(gameId);
  if (!p) notFound();
  const live = await loadLive(p.season);
  if (!live.ok) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 pt-10 sm:px-6 md:px-8">
        <h1 className="font-display text-4xl text-ink">Game DNA</h1>
        <div className="mt-6"><LiveUnavailable reason={live.reason} /></div>
      </div>
    );
  }
  const s = live.season;
  const g = s.gamesById.get(p.id);
  if (!g) notFound();
  const row = gameRow(s, g);
  const final = row.homeScore != null && row.awayScore != null;
  const periods = final && s.capabilities.playByPlay ? await gamePeriodScores(s.season, g.id, { home: row.homeScore!, away: row.awayScore! }) : null;
  // For the global search: a player picked here opens his line in this same game when he played in it.
  const gamePlayers: Record<string, string> = {};
  for (const l of seasonIndex(s).linesByGame.get(g.id) ?? []) {
    const h = historicalLink(l.playerId, s.players.get(l.playerId)?.name ?? null);
    if (h.status === "linked") gamePlayers[l.playerId] = h.courtDnaId;
  }

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-8 pt-6 sm:px-6 md:px-8 md:pt-8">
      <SearchContext game={{ id: g.id, players: gamePlayers }} />
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href={`/daily/${g.date}`} className="link-quiet inline-flex min-h-11 items-center"><span aria-hidden="true" className="mr-1">‹</span>DNA Daily, {formatLeagueDate(g.date)}</Link>
      </nav>

      {/* Score header: away left, home right, one baseline */}
      <header className="pb-2">
        <p className="text-sm text-stone">
          {[TYPE_LABEL[g.type], g.label, g.subLabel].filter(Boolean).join(" · ")} · {seasonText(s.season)}
        </p>
        <h1 className="sr-only">{row.away.name} at {row.home.name}</h1>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-6">
          <TeamScore team={row.away} score={row.awayScore} won={row.winner === "away"} side="Away" />
          <div className="max-w-[6.5rem] pb-1 text-center sm:max-w-none">
            <p className={`text-sm font-semibold ${g.status === "in_progress" ? "text-court-orange-bright" : "text-ink-light"}`}>{row.statusLabel}</p>
            <p className="mt-1 text-xs text-stone">{formatLeagueDate(g.date, { year: true })}</p>
          </div>
          <TeamScore team={row.home} score={row.homeScore} won={row.winner === "home"} side={g.neutralSite ? "Neutral site" : "Home"} alignEnd />
        </div>
        <p className="mt-4 text-sm text-stone">
          {g.status === "scheduled" ? (tipOffPassed(g, s.freshness.checkedAt) ? <>Tipped off {formatTipTime(g.startTime)}. The box score appears here once the data source publishes the result (usually within a few hours of the final buzzer). </> : <>Tip-off {formatTipTime(g.startTime)}. </>) : null}
          {g.arena ? <>{g.arena}.</> : null}
        </p>
      </header>

      {final ? <FinalGame s={s} g={g} periods={periods} /> : <Pregame s={s} g={g} />}

      <FreshnessNote f={freshnessView(s.freshness)} className="mt-10" />
    </div>
  );
}

function TeamScore({ team, score, won, side, alignEnd }: { team: ReturnType<typeof teamView>; score: number | null; won: boolean; side: string; alignEnd?: boolean }) {
  const [c1, c2] = teamColors(team.abbrev);
  const stripe = c1 === "#000000" ? c2 : c1;
  // One compact row per team -- name on the outside, score toward the middle -- so the header is a scoreboard, not two
  // big color panels. The team color is a stripe on the outer edge.
  return (
    <div
      className={`flex min-w-0 flex-col gap-1 rounded-2xl px-3 py-3 sm:px-6 sm:py-4 min-[1100px]:items-center min-[1100px]:gap-5 ${alignEnd ? "items-end text-right min-[1100px]:flex-row-reverse" : "items-start min-[1100px]:flex-row"}`}
      style={{
        background: `linear-gradient(${alignEnd ? "270deg" : "90deg"}, color-mix(in srgb, ${c1 === "#000000" ? "#4a505e" : c1} 30%, var(--arena-panel)) 0%, var(--arena-panel) 70%)`,
        boxShadow: `inset ${alignEnd ? "-5px" : "5px"} 0 0 ${stripe}`,
      }}
    >
      {/* Full team names ("Minnesota Timberwolves") don't fit beside a score on tablets, so below 1100px the name sits
          above the score and may wrap to two lines instead of being cut to "MINNES…". Phones show the abbreviation. */}
      <div className="min-w-0 max-w-full min-[1100px]:flex-1">
        <p className="text-xs text-stone">{side}</p>
        <p className="font-display truncate text-2xl leading-none text-ink sm:whitespace-normal sm:text-3xl sm:[overflow-wrap:break-word] sm:[text-wrap:balance] min-[1100px]:truncate"><span className="sm:hidden">{team.abbrev}</span><span className="hidden sm:inline">{team.name}</span></p>
      </div>
      {/* Capped by the screen width too, so larger text settings never push the score out of its box onto the date. */}
      <p className={`font-display max-w-full text-[min(3rem,12.5vw)] leading-none tabular sm:text-7xl ${score == null ? "text-stone-light" : won ? "text-ink" : "text-stone"}`}>
        {score == null ? team.abbrev : score}
        {won && <span className="sr-only"> (winner)</span>}
      </p>
    </div>
  );
}

async function FinalGame({ s, g, periods }: { s: AssembledSeason; g: LiveGame; periods: PeriodScore[] | null }) {
  const idx = seasonIndex(s);
  const teamLines = idx.teamLinesByGame.get(g.id) ?? [];
  const away = teamLines.find((t) => t.teamId === g.awayTeamId);
  const home = teamLines.find((t) => t.teamId === g.homeTeamId);
  const lines = idx.linesByGame.get(g.id) ?? [];
  const incomplete = s.incompleteGames.has(g.id);
  const name = (id: string) => s.players.get(id)?.name ?? `Player ${id}`;
  const rows = (teamId: string | null): BoxRow[] =>
    lines.filter((l) => l.teamId === teamId).map((l) => {
      const base = pregameBaseline(s, l.playerId, g.date, l.type, ["pts"]);
      const avg = base.values.pts;
      return {
        playerId: l.playerId, name: name(l.playerId), min: l.min, pts: l.pts, reb: l.reb, ast: l.ast, fgm: l.fgm, fga: l.fga, fg3m: l.fg3m, fg3a: l.fg3a,
        ftm: l.ftm, fta: l.fta, tov: l.tov, stl: l.stl, blk: l.blk, plusMinus: l.plusMinus,
        vsAvg: base.games >= MIN_BASELINE_GAMES && avg != null && l.pts != null ? { delta: l.pts - avg, games: base.games, avg } : null,
      };
    });
  const awayRows = rows(g.awayTeamId);
  const homeRows = rows(g.homeTeamId);
  const all = [...awayRows, ...homeRows];
  const leader = (k: "pts" | "reb" | "ast") => all.filter((r) => r[k] != null).sort((a, b) => (b[k]! - a[k]!) || a.playerId.localeCompare(b.playerId))[0];
  const biggest = all.filter((r) => r.vsAvg).sort((a, b) => (b.vsAvg!.delta - a.vsAvg!.delta) || a.playerId.localeCompare(b.playerId))[0];
  const aV = teamView(s.teams, g.awayTeamId);
  const hV = teamView(s.teams, g.homeTeamId);

  const edge = away && home && g.awayScore != null && g.homeScore != null && g.awayScore !== g.homeScore ? biggestEdge(g.awayScore > g.homeScore ? away : home, g.awayScore > g.homeScore ? home : away) : null;
  const winner = g.awayScore != null && g.homeScore != null ? (g.awayScore > g.homeScore ? aV : hV) : null;

  const perf = (["pts", "reb", "ast"] as const).map((k) => ({ k, r: leader(k) })).filter((x): x is { k: "pts" | "reb" | "ast"; r: BoxRow } => !!x.r);
  const teamOf = (pid: string) => teamView(s.teams, lines.find((l) => l.playerId === pid)?.teamId ?? null).abbrev;
  const LABEL = { pts: "points", reb: "rebounds", ast: "assists" } as const;
  // Daily DNA Match for the game's players with a large enough sample (most points first, at most eight).
  const linkedId = (id: string) => { const h = historicalLink(id, s.players.get(id)?.name ?? null); return h.status === "linked" ? h.courtDnaId : null; };
  const shooters: GameShooter[] = lines
    .filter((l) => l.type === "regular_season" && (l.fga ?? 0) >= MIN_GAME_SHOTS)
    .sort((a, b) => (b.fga ?? 0) - (a.fga ?? 0) || a.playerId.localeCompare(b.playerId))
    .map((l) => ({ playerId: l.playerId, name: name(l.playerId), team: teamOf(l.playerId), fga: l.fga ?? 0, courtDnaId: linkedId(l.playerId) }));
  const matchEntries: GameMatchEntry[] = [];
  if (!incomplete) {
    for (const l of [...lines].filter((l) => l.min != null && l.min >= 20).sort((a, b) => (b.pts ?? 0) - (a.pts ?? 0) || a.playerId.localeCompare(b.playerId)).slice(0, 10)) {
      const view = await liveGameMatch(s, l);
      // Up to eight qualifying matches as before; eligible players whose closest season isn't a close match are added
      // too (marked as such) without taking a qualifying player's place.
      if (view.status === "ok" && matchEntries.filter((e) => e.view.status === "ok").length < 8) matchEntries.push({ playerId: l.playerId, name: name(l.playerId), team: teamOf(l.playerId), pts: l.pts, view });
      else if (view.status === "nearest") matchEntries.push({ playerId: l.playerId, name: name(l.playerId), team: teamOf(l.playerId), pts: l.pts, view });
    }
  }

  return (
    <>
      {edge && winner && (
        <div className="mt-6" data-testid="game-edge">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Biggest gap in the box score</p>
          <p className="masthead font-display mt-1 max-w-4xl text-3xl leading-[0.95] text-ink sm:text-5xl">{winner.name} {edge}</p>
        </div>
      )}

      <section aria-labelledby="summary-h" className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-10">
        {/* Top performers: the points leader is the featured card. The photo column is capped in px so larger text settings
            widen the text column, not the photo. */}
        <div className="min-w-0">
          <SectionHeading id="summary-h">Top performers</SectionHeading>
          <ul className="mt-3 grid grid-cols-2 gap-3 [@media(max-width:17.5em)]:grid-cols-1">
            {perf.map(({ k, r }, i) => {
              const team = teamOf(r.playerId);
              const teamId = lines.find((l) => l.playerId === r.playerId)?.teamId ?? null;
              const featured = i === 0;
              return (
                <li key={k} className={`min-w-0 rounded-2xl bg-arena-panel/70 ${featured ? "col-span-2 grid grid-cols-[minmax(0,min(10rem,160px))_minmax(0,1fr)] items-end overflow-hidden sm:grid-cols-[minmax(0,min(13rem,208px))_minmax(0,1fr)]" : "flex items-center gap-3 p-3 max-sm:col-span-2 max-sm:py-2 [@media(max-width:17.5em)]:col-span-1"}`}>
                  {featured ? (
                    <>
                      <div className="stand-always pl-3 pt-3"><PlayerPhoto playerId={photoIdFor(r.playerId, r.name)} name={r.name} team={team} season="current" size={208} shape="wide" rounded="lg" decorative fluid /></div>
                      <div className="min-w-0 p-4 sm:p-5">
                        <Link href={`/players/${r.playerId}/current?game=${g.id}`} className="name-fit-box tap-target-44 masthead block font-display text-2xl leading-[0.95] text-ink hover:text-court-orange-bright sm:text-3xl"><FitName name={r.name} /></Link>
                        <p className="mt-2 flex flex-wrap items-baseline gap-x-2"><span className="font-display text-6xl leading-none text-court-orange-bright tabular">{r[k]}</span><span className="text-sm text-stone">{LABEL[k]} · <TeamLogo abbrev={team} teamId={teamId} size={16} className="mr-1 align-[-3px]" />{team}</span></p>
                        <p className="mt-2 text-sm text-stone tabular">{r.reb ?? "—"} reb · {r.ast ?? "—"} ast · {r.min != null ? `${Math.round(r.min)} min` : "—"}</p>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Phones: full-width slim rows, so name, number and team stay on their own lines (Dec 16 audit, finding 6). */}
                      <PlayerPhoto playerId={photoIdFor(r.playerId, r.name)} name={r.name} team={team} season="current" size={56} rounded="lg" decorative />
                      <div className="min-w-0">
                        <Link href={`/players/${r.playerId}/current?game=${g.id}`} className="tap-target-44 block text-sm font-semibold leading-tight text-ink [overflow-wrap:anywhere] hover:text-court-orange-bright" data-top-name>{r.name}</Link>
                        <p className="flex flex-wrap items-baseline gap-x-1.5"><span className="font-display text-3xl leading-none text-court-orange-bright tabular">{r[k]}</span><span className="text-xs text-stone max-sm:whitespace-nowrap">{LABEL[k]} · <TeamLogo abbrev={team} teamId={teamId} size={14} className="mr-0.5 align-[-2px]" />{team}</span></p>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {biggest && biggest.vsAvg && biggest.vsAvg.delta > 0 && (
            <p className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="text-stone">Furthest above his own average</span>
              <span className="text-right">
                <Link href={`/players/${biggest.playerId}/current?game=${g.id}`} className="hit-y text-ink hover:text-court-orange-bright">{biggest.name}</Link>{" "}
                <span className="tabular text-ink">+{biggest.vsAvg.delta.toFixed(1)} pts</span>
                <span className="block text-xs text-stone">{biggest.pts} vs {biggest.vsAvg.avg.toFixed(1)} average in {biggest.vsAvg.games} earlier games</span>
              </span>
            </p>
          )}
        </div>
        {away && home && <TeamComparison away={away} home={home} awayAbbrev={aV.abbrev} homeAbbrev={hV.abbrev} />}
      </section>

      {!incomplete && (
        <section aria-labelledby="played-like" className="mt-12 max-w-5xl">
          <SectionHeading id="played-like">Who did they play like?</SectionHeading>
          <p className="mt-1 text-sm text-stone">Which past NBA season each player&rsquo;s game looked most like, since {seasonLabel(SEASON_MIN)}. Based on this one game.</p>
          <GamePlayedLike gameId={g.id} entries={matchEntries} />
        </section>
      )}

      {/* Game Shooting DNA (Phase C): tonight's shots against each player's own season, under the unchanged overall match.
          Players with at least MIN_GAME_SHOTS field-goal attempts in the box score, most attempts first. */}
      {s.capabilities.shots && shooters.length > 0 && (
        <section aria-labelledby="game-shooting-h" className="mt-12 max-w-5xl" data-game-shooting-section>
          <SectionHeading id="game-shooting-h">Shooting: tonight vs his season</SectionHeading>
          <p className="mt-1 text-sm text-stone">Where each player shot in this game, against his own shot mix this season. Not compared with past players.</p>
          <GameShootingDna gameId={g.id} players={shooters} />
        </section>
      )}

      {periods && (
        <section aria-labelledby="periods-h" className="mt-10 max-w-3xl">
          <SectionHeading id="periods-h">Score by period</SectionHeading>
          <div className="table-scroll mt-3" role="region" aria-label="Score by period" tabIndex={0}>
            <table className="data-table">
              <thead><tr><th scope="col">Team</th>{periods.map((p) => <th key={p.period} scope="col" className="num">{periodLabel(p.period)}</th>)}<th scope="col" className="num">Final</th></tr></thead>
              <tbody>
                <tr><th scope="row">{aV.abbrev}</th>{periods.map((p) => <td key={p.period} className="num">{p.away}</td>)}<td className="num font-semibold text-ink">{g.awayScore}</td></tr>
                <tr><th scope="row">{hV.abbrev}</th>{periods.map((p) => <td key={p.period} className="num">{p.home}</td>)}<td className="num font-semibold text-ink">{g.homeScore}</td></tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-stone-light">From the play-by-play; shown only because it adds up to the final score.</p>
        </section>
      )}

      <section id="box-score" aria-labelledby="box-h" className="mt-12 scroll-mt-20">
        <SectionHeading id="box-h">Box score</SectionHeading>
        <div className="mt-4 space-y-8">
          <div>
            <h3 className="mb-2 font-medium text-ink-light">{aV.name}</h3>
            <BoxScoreTable caption={`${aV.name} box score`} rows={awayRows} incomplete={incomplete} gameId={g.id} />
          </div>
          <div>
            <h3 className="mb-2 font-medium text-ink-light">{hV.name}</h3>
            <BoxScoreTable caption={`${hV.name} box score`} rows={homeRows} incomplete={incomplete} gameId={g.id} />
          </div>
        </div>
        <RuleNote>
          &ldquo;PTS vs avg&rdquo; compares each player&rsquo;s points with their average from earlier games of the same type this season, with the number of those games in brackets. It&rsquo;s shown once a player has {MIN_BASELINE_GAMES} earlier games. Players who didn&rsquo;t record a box-score line aren&rsquo;t listed, and nothing is assumed about why.
        </RuleNote>
      </section>
    </>
  );
}

function TeamComparison({ away, home, awayAbbrev, homeAbbrev }: { away: TeamGameLine; home: TeamGameLine; awayAbbrev: string; homeAbbrev: string }) {
  const pct = (m: number | null, a: number | null) => (m == null || !a ? null : m / a);
  const P = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`);
  const N = (v: number | null) => (v == null ? "—" : String(Math.round(v)));
  const rows: Array<{ label: string; a: number | null; h: number | null; fmt: (v: number | null) => string; isPct?: boolean; higherIsBetter?: boolean }> = [
    { label: "Field goals", a: pct(away.fgm, away.fga), h: pct(home.fgm, home.fga), fmt: P, isPct: true },
    { label: "Three-pointers", a: pct(away.fg3m, away.fg3a), h: pct(home.fg3m, home.fg3a), fmt: P, isPct: true },
    { label: "Free throws", a: pct(away.ftm, away.fta), h: pct(home.ftm, home.fta), fmt: P, isPct: true },
    { label: "Rebounds", a: away.reb, h: home.reb, fmt: N },
    { label: "Assists", a: away.ast, h: home.ast, fmt: N },
    { label: "Turnovers", a: away.tov, h: home.tov, fmt: N, higherIsBetter: false },
    { label: "Possessions", a: away.poss, h: home.poss, fmt: N },
  ];
  return (
    <div className="min-w-0 rounded-3xl bg-arena-panel/60 px-4 py-5 sm:px-7 sm:py-6">
      <SectionHeading id="teams-h" aside={<span className="flex gap-3 text-xs"><span className="text-court-orange-bright">■ {awayAbbrev}</span><span className="text-[var(--series-b)]">▨ {homeAbbrev}</span></span>}>Team comparison</SectionHeading>
      <p className="mt-1 text-xs text-stone">Shooting as a percentage of 100; counts against the larger of the two. Every bar starts at zero.</p>
      <table className="mt-4 w-full border-separate border-spacing-y-2 text-sm">
        <caption className="sr-only">Team comparison: {awayAbbrev} and {homeAbbrev}</caption>
        <thead className="sr-only"><tr><th scope="col">{awayAbbrev}</th><th scope="col">Stat</th><th scope="col">{homeAbbrev}</th></tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const primary = !!r.isPct;
            const groupHead = i === 0 ? "Shooting" : i === 3 ? "Other numbers" : null;
            const better = r.a == null || r.h == null || r.a === r.h || r.label === "Possessions" ? null : (r.a > r.h) === (r.higherIsBetter !== false) ? "a" : "h";
            const scale = r.isPct ? 1 : Math.max(r.a ?? 0, r.h ?? 0) || 1;
            const wa = r.a == null ? 0 : (r.a / scale) * 100;
            const wh = r.h == null ? 0 : (r.h / scale) * 100;
            return (
              <Fragment key={r.label}>
              {groupHead && (
                <tr aria-hidden="true"><td colSpan={3} className={`pb-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone ${i ? "pt-4" : ""}`}>{groupHead}</td></tr>
              )}
              <tr>
                <td className={`w-16 text-right tabular ${primary ? "text-base" : "text-sm"} ${better === "a" ? "font-semibold text-ink" : "text-ink-light"}`}>{r.fmt(r.a)}</td>
                <th scope="row" className="px-3 font-normal">
                  <span className={`mb-1 block text-center ${primary ? "text-sm text-ink-light" : "text-xs text-stone"}`}>{r.label}</span>
                  <span aria-hidden="true" className={`flex gap-1 ${primary ? "h-3" : "h-1.5"}`}>
                    <span className="flex flex-1 justify-end overflow-hidden rounded-l-full bg-arena-panel-strong"><span className="h-full rounded-l-full bg-court-orange-bright" style={{ width: `${wa}%` }} /></span>
                    <span className="flex-1 overflow-hidden rounded-r-full bg-arena-panel-strong"><span className="compare-bar-b block h-full rounded-r-full" style={{ width: `${wh}%` }} /></span>
                  </span>
                </th>
                <td className={`w-16 tabular ${primary ? "text-base" : "text-sm"} ${better === "h" ? "font-semibold text-ink" : "text-ink-light"}`}>{r.fmt(r.h)}</td>
              </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-stone-light">Possessions are counted from the play-by-play by the data source.</p>
    </div>
  );
}

function Pregame({ s, g }: { s: AssembledSeason; g: LiveGame }) {
  const aV = teamView(s.teams, g.awayTeamId);
  const hV = teamView(s.teams, g.homeTeamId);
  const af = g.awayTeamId ? teamFormBefore(s, g.awayTeamId, g.date) : null;
  const hf = g.homeTeamId ? teamFormBefore(s, g.homeTeamId, g.date) : null;
  if (g.status === "final" && g.date < shiftDate(leagueDateOf(new Date()), -1)) {
    // An older, settled game (owner, Dec 29): the source never published its box score, so don't promise it.
    return (
      <section className="mt-8 border-y border-line py-6" role="status">
        <h2 className="text-lg font-semibold text-ink">Final: box score unavailable</h2>
        <p className="mt-1 max-w-prose text-stone">The data source has the final score for this game but never published its box score, so there are no player stats or comparisons for it. Nothing is estimated.</p>
      </section>
    );
  }
  if (g.status === "final") {
    return (
      <section className="mt-8 border-y border-line py-6" role="status">
        <h2 className="text-lg font-semibold text-ink">Final: box score pending</h2>
        <p className="mt-1 max-w-prose text-stone">The data source lists this game as final but hasn&rsquo;t published its box score yet (usually within a few hours of the end of a late game). The score, box score and player comparisons appear here once it does; nothing is estimated in the meantime.</p>
      </section>
    );
  }
  const statusNote = g.status === "postponed" ? "This game was postponed." : g.status === "cancelled" ? "This game was cancelled." : g.status === "in_progress" ? "This game is in progress. The data source publishes box scores after games end, so the final score and box score will appear here then." : null;
  return (
    <section aria-labelledby="pregame-h" className="mt-8">
      {statusNote && <p className="mb-6 text-ink-light">{statusNote}</p>}
      <SectionHeading id="pregame-h" aside={<span className="text-sm text-stone">Regular season, before {formatLeagueDate(g.date, { weekday: false })}</span>}>Pregame context</SectionHeading>
      <div className="mt-4 grid gap-8 sm:grid-cols-2">
        <FormBlock name={aV.name} f={af} side="away" />
        <FormBlock name={hV.name} f={hf} side="home" />
      </div>
      <RuleNote>Records and form use only regular-season games that finished before this date, so the game being previewed is never counted. No predictions, betting lines or projected lineups are shown.</RuleNote>
      {g.status !== "cancelled" && g.awayTeamId && g.homeTeamId && (
        <>
          <PregameTrends
            name={(id) => s.players.get(id)?.name ?? `Player ${id}`}
            teams={[
              { trends: teamTrendsBefore(s, g.awayTeamId, g.date), abbrev: aV.abbrev, teamName: aV.name, side: "Away" },
              { trends: teamTrendsBefore(s, g.homeTeamId, g.date), abbrev: hV.abbrev, teamName: hV.name, side: g.neutralSite ? "Neutral site" : "Home" },
            ]}
          />
          <RuleNote>
            Regular-season games before {formatLeagueDate(g.date, { weekday: false })} only. A player is listed with the team he last played for, if that game was within the last 7 days, and needs at least 15 games, averaging 15+ minutes in both his last 5 and the games before. Each percentage is (last-5 average − earlier average) ÷ earlier average; when the earlier average is under 3 points, 1 rebound or 1 assist the percentage isn&rsquo;t shown, only both averages. Players are ranked by the combined change in points, rebounds and assists, each scaled by the square root of the earlier average so small numbers can&rsquo;t dominate; a player needs a clear combined change to be listed, so a list can have fewer than two. Each stat shows its own direction.
          </RuleNote>
        </>
      )}
    </section>
  );
}

function FormBlock({ name, f, side }: { name: string; f: TeamForm | null; side: "home" | "away" }) {
  if (!f) return <div><h3 className="font-medium text-ink">{name}</h3><p className="text-sm text-stone">Team to be determined.</p></div>;
  const split = side === "home" ? f.home : f.away;
  return (
    <div>
      <h3 className="font-medium text-ink">{name}</h3>
      <dl className="mt-2 divide-y divide-line border-y border-line text-sm">
        <div className="flex justify-between py-2"><dt className="text-stone">Record</dt><dd className="tabular text-ink">{f.wins}–{f.losses}</dd></div>
        <div className="flex justify-between py-2"><dt className="text-stone">{side === "home" ? "At home" : "On the road"}</dt><dd className="tabular text-ink">{split.wins}–{split.losses}</dd></div>
        <div className="flex justify-between py-2">
          <dt className="text-stone">Last {f.last10.length || 10}</dt>
          <dd className="tabular text-ink">{last10Record(f)}</dd>
        </div>
        <div className="flex justify-between py-2">
          <dt className="text-stone">Average margin, last {f.last10Margin.games}</dt>
          <dd className="tabular text-ink">{f.last10Margin.value == null ? "—" : `${f.last10Margin.value > 0 ? "+" : f.last10Margin.value < 0 ? "−" : "±"}${Math.abs(f.last10Margin.value).toFixed(1)}`}</dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * The winner's largest edge among five box-score counts, as one plain sentence. Edges are ranked by the gap
 * relative to the two teams' average for that stat, so 9 more threes outranks 3 more rebounds. Wording only;
 * every number is the box score's.
 */
function biggestEdge(w: TeamGameLine, l: TeamGameLine): string | null {
  const cands: { gap: number; rel: number; text: string }[] = [];
  const add = (wv: number | null, lv: number | null, text: (d: number) => string, fewerIsBetter = false) => {
    if (wv == null || lv == null) return;
    const d = fewerIsBetter ? lv - wv : wv - lv;
    const avg = (wv + lv) / 2;
    if (d > 0 && avg > 0) cands.push({ gap: d, rel: d / avg, text: text(d) });
  };
  // Plain description of one gap -- "recorded four more assists" -- never wording that implies it decided the game.
  const n = (d: number) => (d <= 10 ? ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][d] : String(d));
  const pl = (d: number, word: string) => `${n(d)} ${word}${d === 1 ? "" : "s"}`;
  add(w.fg3m, l.fg3m, (d) => `made ${pl(d, "more three")} (${w.fg3m} to ${l.fg3m}).`);
  add(w.ftm, l.ftm, (d) => `made ${pl(d, "more free throw")} (${w.ftm} to ${l.ftm}).`);
  add(w.reb, l.reb, (d) => `recorded ${pl(d, "more rebound")} (${w.reb} to ${l.reb}).`);
  add(w.ast, l.ast, (d) => `recorded ${pl(d, "more assist")} (${w.ast} to ${l.ast}).`);
  add(w.tov, l.tov, (d) => `committed ${pl(d, "fewer turnover")} (${w.tov} to ${l.tov}).`, true);
  const best = cands.filter((c) => c.gap >= 2).sort((a, b) => b.rel - a.rel)[0];
  return best ? best.text : null;
}
