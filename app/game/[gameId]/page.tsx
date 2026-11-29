import PlayerPhoto from "@/components/PlayerPhoto";
import { photoIdFor } from "@/lib/live/identity";
import { teamColors } from "@/lib/teamColors";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BoxScoreTable, { type BoxRow } from "@/components/live/BoxScoreTable";
import { FreshnessNote, LiveUnavailable, RuleNote, SectionHeading } from "@/components/live/parts";
import { formatLeagueDate, formatTipTime } from "@/lib/live/dates";
import { MIN_BASELINE_GAMES, pregameBaseline, seasonIndex, teamFormBefore, last10Record, type TeamForm } from "@/lib/live/derive";
import { gamePeriodScores } from "@/lib/live/events";
import { parseGameId } from "@/lib/live/ids";
import { loadLive } from "@/lib/live/page";
import { liveEnabled } from "@/lib/live/snapshot";
import { periodLabel } from "@/lib/live/pbp";
import { freshnessView, gameRow, seasonText, teamView } from "@/lib/live/view";
import type { AssembledSeason } from "@/lib/live/assemble";
import type { LiveGame, PeriodScore, TeamGameLine } from "@/lib/live/types";

export const revalidate = 900;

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

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-8 pt-8 sm:px-6 md:px-8 md:pt-10">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href={`/daily/${g.date}`} className="link-quiet inline-flex min-h-11 items-center"><span aria-hidden="true" className="mr-1">‹</span>DNA Daily, {formatLeagueDate(g.date)}</Link>
      </nav>

      {/* Score header: away left, home right, one baseline */}
      <header className="border-b border-line pb-6">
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
          {g.status === "scheduled" ? <>Tip-off {formatTipTime(g.startTime)}. </> : null}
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
      className={`flex min-w-0 flex-col gap-1 rounded-2xl border border-line bg-arena-panel/60 px-3 py-3 sm:items-center sm:gap-5 sm:px-5 ${alignEnd ? "items-end text-right sm:flex-row-reverse" : "items-start sm:flex-row"}`}
      style={{ [alignEnd ? "borderRightWidth" : "borderLeftWidth"]: 6, [alignEnd ? "borderRightColor" : "borderLeftColor"]: stripe }}
    >
      <div className="min-w-0 max-w-full sm:flex-1">
        <p className="text-xs text-stone">{side}</p>
        <p className="font-display truncate text-2xl leading-none text-ink sm:text-3xl"><span className="sm:hidden">{team.abbrev}</span><span className="hidden sm:inline">{team.name}</span></p>
      </div>
      <p className={`font-display text-5xl leading-none tabular sm:text-7xl ${score == null ? "text-stone-light" : won ? "text-ink" : "text-stone"}`}>
        {score == null ? team.abbrev : score}
        {won && <span className="sr-only"> (winner)</span>}
      </p>
    </div>
  );
}

function FinalGame({ s, g, periods }: { s: AssembledSeason; g: LiveGame; periods: PeriodScore[] | null }) {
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

  return (
    <>
      {edge && winner && (
        <div className="mt-8" data-testid="game-edge">
          <p className="text-sm font-medium text-court-orange-bright">Biggest gap in the box score</p>
          <p className="font-display mt-1 max-w-3xl text-3xl leading-tight text-ink sm:text-4xl">{winner.name} {edge}</p>
        </div>
      )}
      {periods && (
        <section aria-labelledby="periods-h" className="mt-8">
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

      <section aria-labelledby="summary-h" className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <SectionHeading id="summary-h">Top performers</SectionHeading>
          <ul className="mt-3 grid gap-3 sm:grid-cols-3">
            {(["pts", "reb", "ast"] as const).map((k) => {
              const r = leader(k);
              if (!r) return null;
              const team = teamView(s.teams, lines.find((l) => l.playerId === r.playerId)?.teamId ?? null).abbrev;
              return (
                <li key={k} className="flex items-center gap-3 rounded-2xl border border-line bg-arena-panel/60 p-3 sm:flex-col sm:items-start">
                  <PlayerPhoto playerId={photoIdFor(r.playerId, r.name)} name={r.name} team={team} size={64} rounded="lg" decorative current />
                  <div className="min-w-0">
                    <Link href={`/players/${r.playerId}/current`} className="block truncate font-semibold text-ink hover:text-court-orange-bright">{r.name}</Link>
                    <p className="flex items-baseline gap-1.5"><span className="font-display text-4xl leading-none text-court-orange-bright tabular">{r[k]}</span><span className="text-sm text-stone">{k === "pts" ? "points" : k === "reb" ? "rebounds" : "assists"} · {team}</span></p>
                  </div>
                </li>
              );
            })}
          </ul>
          <dl className="mt-3 divide-y divide-line">
            {biggest && biggest.vsAvg && biggest.vsAvg.delta > 0 && (
              <div className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-sm text-stone">Furthest above own average</dt>
                <dd className="text-right">
                  <Link href={`/players/${biggest.playerId}/current`} className="hit-y text-ink hover:text-court-orange-bright">{biggest.name}</Link>{" "}
                  <span className="tabular text-ink">+{biggest.vsAvg.delta.toFixed(1)} pts</span>
                  <span className="block text-xs text-stone">{biggest.pts} vs {biggest.vsAvg.avg.toFixed(1)} average in {biggest.vsAvg.games} earlier games</span>
                </dd>
              </div>
            )}
          </dl>
        </div>
        {away && home && <TeamComparison away={away} home={home} awayAbbrev={aV.abbrev} homeAbbrev={hV.abbrev} />}
      </section>

      <section aria-labelledby="box-h" className="mt-12">
        <SectionHeading id="box-h">Box score</SectionHeading>
        <div className="mt-4 space-y-8">
          <div>
            <h3 className="mb-2 font-medium text-ink-light">{aV.name}</h3>
            <BoxScoreTable caption={`${aV.name} box score`} rows={awayRows} incomplete={incomplete} />
          </div>
          <div>
            <h3 className="mb-2 font-medium text-ink-light">{hV.name}</h3>
            <BoxScoreTable caption={`${hV.name} box score`} rows={homeRows} incomplete={incomplete} />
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
  const rows: Array<{ label: string; a: number | null; h: number | null; fmt: (v: number | null) => string; higherIsBetter?: boolean }> = [
    { label: "Field goals", a: pct(away.fgm, away.fga), h: pct(home.fgm, home.fga), fmt: (v) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`) },
    { label: "Three-pointers", a: pct(away.fg3m, away.fg3a), h: pct(home.fg3m, home.fg3a), fmt: (v) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`) },
    { label: "Free throws", a: pct(away.ftm, away.fta), h: pct(home.ftm, home.fta), fmt: (v) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`) },
    { label: "Rebounds", a: away.reb, h: home.reb, fmt: (v) => (v == null ? "—" : String(v)) },
    { label: "Assists", a: away.ast, h: home.ast, fmt: (v) => (v == null ? "—" : String(v)) },
    { label: "Turnovers", a: away.tov, h: home.tov, fmt: (v) => (v == null ? "—" : String(v)), higherIsBetter: false },
    { label: "Possessions", a: away.poss, h: home.poss, fmt: (v) => (v == null ? "—" : String(Math.round(v))) },
  ];
  return (
    <div className="min-w-0">
      <SectionHeading id="teams-h">Team comparison</SectionHeading>
      <table className="data-table mt-3">
        <thead><tr><th scope="col" className="num">{awayAbbrev}</th><th scope="col" className="text-center">Stat</th><th scope="col" className="num">{homeAbbrev}</th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const better = r.a == null || r.h == null || r.a === r.h || r.label === "Possessions" ? null : (r.a > r.h) === (r.higherIsBetter !== false) ? "a" : "h";
            return (
              <tr key={r.label}>
                <td className={`num ${better === "a" ? "font-semibold text-ink" : ""}`}>{r.fmt(r.a)}</td>
                <th scope="row" className="text-center text-sm font-normal text-stone">{r.label}</th>
                <td className={`num ${better === "h" ? "font-semibold text-ink" : ""}`}>{r.fmt(r.h)}</td>
              </tr>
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
