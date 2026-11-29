import PlayerPhoto from "@/components/PlayerPhoto";
import ResponsivePhoto from "@/components/ResponsivePhoto";
import { photoIdFor } from "@/lib/live/identity";
import { teamColors } from "@/lib/teamColors";
import Link from "next/link";
import Scoreboard from "./Scoreboard";
import PointsSeries from "./PointsSeries";
import { FreshnessNote, HistoricalDiscovery, RuleNote, SectionHeading } from "./parts";
import { formatLeagueDate, formatTipTime } from "@/lib/live/dates";
import { featuredStory, gamesOn, latestCompletedDate, MIN_BASELINE_GAMES, scheduleDates, standoutsOn, teamFormBefore, TREND_ACTIVE_DAYS, TREND_MIN_PRIOR, TREND_RECENT, trendingAsOf, type TeamForm } from "@/lib/live/derive";
import { freshnessView, gameRow, seasonText, teamView } from "@/lib/live/view";
import type { AssembledSeason } from "@/lib/live/assemble";
import type { LiveGame } from "@/lib/live/types";

/**
 * One edition of DNA Daily for a league date. The scoreboard is that date's games; the story, standouts and
 * trends come from that date's final games, or, before tonight's games finish, from the most recent date
 * with final games (and say which date). Nothing here is written by hand: every sentence is filled in from
 * verified numbers by a disclosed rule.
 */
export default function DailyEdition({ s, date, today }: { s: AssembledSeason; date: string; today: string }) {
  const games = gamesOn(s, date);
  const storyDate = latestCompletedDate(s, date);
  const story = storyDate ? featuredStory(s, storyDate) : null;
  const standouts = storyDate ? standoutsOn(s, storyDate, 5) : [];
  const trends = storyDate ? trendingAsOf(s, storyDate, 5) : { risers: [], fallers: [] };
  const upcoming = games.filter((g) => g.status === "scheduled");
  const dates = scheduleDates(s);
  const prev = [...dates].reverse().find((d) => d < date) ?? null;
  const next = dates.find((d) => d > date) ?? null;
  const isToday = date === today;
  const name = (id: string) => s.players.get(id)?.name ?? `Player ${id}`;
  const abbrev = (id: string | null) => teamView(s.teams, id).abbrev;
  const fresh = freshnessView(s.freshness);
  const storyFromEarlier = storyDate && storyDate !== date;

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-8 pt-8 sm:px-6 md:px-8 md:pt-10">
      {/* Edition header */}
      <header className="flex flex-col gap-4 border-b border-line pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-court-orange-bright">DNA Daily · {seasonText(s.season)} season</p>
          <h1 className="font-display mt-1 text-4xl leading-none text-ink sm:text-5xl">{formatLeagueDate(date, { year: true })}</h1>
        </div>
        <nav aria-label="Edition date" className="flex items-center gap-1">
          <DateLink date={prev} label="Previous" dir="prev" />
          {isToday ? (
            <span className="seg seg-on" aria-current="date">Today</span>
          ) : (
            <Link href="/" className="seg">Today</Link>
          )}
          <DateLink date={next} label="Next" dir="next" />
        </nav>
      </header>

      <div className="mt-6 min-w-0">
          <Scoreboard
            games={games.map((g) => gameRow(s, g))}
            caption={isToday ? "Today's games" : `Games on ${formatLeagueDate(date, { weekday: false })}`}
            emptyMessage={emptyDateMessage(s, date, dates)}
            emptyAction={next ? { href: `/daily/${next}`, label: `Next game day, ${formatLeagueDate(next)}` } : prev ? { href: `/daily/${prev}`, label: `Latest results, ${formatLeagueDate(prev)}` } : null}
          />
          <FreshnessNote f={fresh} className="mt-3" />
      </div>

      <section className="mt-10 min-w-0" aria-labelledby="story-h">
          {story ? (
            <article className="relative overflow-hidden rounded-3xl border border-line bg-arena-panel/70" style={{ boxShadow: `inset 6px 0 0 ${teamColors(abbrev(story.performance.line.teamId))[0]}` }}>
              <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-10">
                <ResponsivePhoto playerId={photoIdFor(story.performance.line.playerId, name(story.performance.line.playerId))} name={name(story.performance.line.playerId)} team={abbrev(story.performance.line.teamId)} mobile={88} desktop={148} priority />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-court-orange-bright">
                    {story.kind === "above_average" ? "Biggest night above his average" : "Top scorer"}
                    {storyFromEarlier ? <span className="text-stone"> · {formatLeagueDate(storyDate!, { weekday: true })}</span> : null}
                  </p>
                  <h2 id="story-h" className="font-display mt-2 text-5xl leading-[0.95] text-ink sm:text-6xl">
                    <Link href={`/players/${story.performance.line.playerId}/current`} className="hover:text-court-orange-bright">{name(story.performance.line.playerId)}</Link>
                  </h2>
                  <p className="mt-4 flex items-baseline gap-3">
                    <span className="font-display text-7xl leading-none text-court-orange-bright tabular">{story.performance.line.pts}</span>
                    <span className="text-base text-stone">points<br />{abbrev(story.performance.line.teamId)} {story.performance.line.home ? "vs" : "at"} {abbrev(story.performance.line.oppTeamId)}, {resultText(story.performance.game, story.performance.line.teamId)}</span>
                  </p>
                  <p className="mt-3 text-ink-light">
                    {story.kind === "above_average" && story.delta != null && story.baseline.values.pts != null ? (
                      <><strong className="text-ink">{story.delta.toFixed(1)} more</strong> than his {story.baseline.values.pts.toFixed(1)}-point average from {story.baseline.games} earlier games.</>
                    ) : (
                      <>Most points on the slate. Averages start after {MIN_BASELINE_GAMES} games.</>
                    )}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3 text-sm">
                    <Link href={`/game/${story.performance.game.id}`} className="btn btn-primary inline-flex min-h-11 items-center px-5">Game DNA <span aria-hidden="true" className="ml-1">→</span></Link>
                    <Link href={`/players/${story.performance.line.playerId}/current`} className="btn btn-secondary inline-flex min-h-11 items-center px-5">His season</Link>
                  </div>
                </div>
                <div className="min-w-0">
                  <PointsSeries series={story.series} average={story.baseline.values.pts ?? null} playerName={name(story.performance.line.playerId)} />
                </div>
              </div>
              <div className="border-t border-line px-5 pb-3 sm:px-8">
                <RuleNote>
                  Among final games that day, the most points above the player&rsquo;s own average from earlier games (at least {MIN_BASELINE_GAMES}). Ties go to more points, then the player id.
                </RuleNote>
              </div>
            </article>
          ) : (
            <div className="border-y border-line py-6">
              <h2 id="story-h" className="text-lg font-semibold text-ink">No completed games yet</h2>
              <p className="mt-1 text-sm text-stone">The featured story starts with the season&rsquo;s first final score.</p>
            </div>
          )}
      </section>

      {/* Standouts and trends */}
      {storyDate && (
        <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:gap-12">
          <section aria-labelledby="standouts-h" className="min-w-0">
            <SectionHeading id="standouts-h" aside={<span className="text-sm text-stone">{formatLeagueDate(storyDate, { weekday: true })}</span>}>Standout performances</SectionHeading>
            <div className="table-scroll mt-3" role="region" aria-label="Standout performances" tabIndex={0}>
              <table className="data-table">
                <thead>
                  <tr><th scope="col">Player</th><th scope="col">Game</th><th scope="col" className="num">PTS</th><th scope="col" className="num">REB</th><th scope="col" className="num">AST</th><th scope="col" className="num">MIN</th></tr>
                </thead>
                <tbody>
                  {standouts.map((p) => (
                    <tr key={p.line.gameId + p.line.playerId}>
                      <th scope="row"><Link href={`/players/${p.line.playerId}/current`} className="hover:text-court-orange-bright">{name(p.line.playerId)}</Link></th>
                      <td><Link href={`/game/${p.game.id}`} className="text-stone hover:text-ink">{abbrev(p.line.teamId)} {p.line.home ? "vs" : "@"} {abbrev(p.line.oppTeamId)}</Link></td>
                      <td className="num font-semibold text-ink">{p.line.pts ?? "—"}</td>
                      <td className="num">{p.line.reb ?? "—"}</td>
                      <td className="num">{p.line.ast ?? "—"}</td>
                      <td className="num">{p.line.min != null ? Math.round(p.line.min) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <RuleNote>Final games that day, ranked by points; ties go to more assists, then the player id.</RuleNote>
          </section>

          <section aria-labelledby="trends-h" className="min-w-0">
            <SectionHeading id="trends-h">Trending scorers</SectionHeading>
            <div className="mt-3 grid gap-6 sm:grid-cols-2">
              <TrendList title="Scoring more" rows={trends.risers} name={name} abbrev={abbrev} direction="up" />
              <TrendList title="Scoring less" rows={trends.fallers} name={name} abbrev={abbrev} direction="down" />
            </div>
            <RuleNote>
              Regular-season games through {formatLeagueDate(storyDate, { weekday: false })}. Each player&rsquo;s last {TREND_RECENT} games are compared with all of their earlier games (at least {TREND_MIN_PRIOR}), so the two samples never overlap. Players whose latest game is more than {TREND_ACTIVE_DAYS} days old are left out. Ties go to more recent minutes, then the player id.
            </RuleNote>
          </section>
        </div>
      )}

      {/* Tonight's matchups */}
      {upcoming.length > 0 && (
        <section aria-labelledby="matchups-h" className="mt-12">
          <SectionHeading id="matchups-h" aside={<span className="text-sm text-stone">Records before tip-off</span>}>{isToday ? "Tonight's matchups" : "Matchups"}</SectionHeading>
          <ul className="mt-3 grid gap-x-10 border-t border-line md:grid-cols-2">
            {upcoming.map((g) => (
              <li key={g.id} className="min-w-0 border-b border-line py-3">
                <Matchup s={s} g={g} />
              </li>
            ))}
          </ul>
          <RuleNote>Regular-season final games before this date. &ldquo;Last 10&rdquo; is each team&rsquo;s ten most recent of those, newest on the right, with their average scoring margin. The Cup final doesn&rsquo;t count in records.</RuleNote>
        </section>
      )}

      <HistoricalDiscovery />
    </div>
  );
}

function DateLink({ date, label, dir }: { date: string | null; label: string; dir: "prev" | "next" }) {
  const text = dir === "prev" ? <><span aria-hidden="true">‹ </span>{label}</> : <>{label}<span aria-hidden="true"> ›</span></>;
  if (!date) return <span className="seg opacity-40" aria-disabled="true">{text}</span>;
  return <Link href={`/daily/${date}`} className="seg" aria-label={`${label} game day: ${formatLeagueDate(date)}`}>{text}</Link>;
}

function resultText(g: LiveGame, teamId: string): string {
  if (g.homeScore == null || g.awayScore == null) return "final";
  const mine = g.homeTeamId === teamId ? g.homeScore : g.awayScore;
  const theirs = g.homeTeamId === teamId ? g.awayScore : g.homeScore;
  return `${mine > theirs ? "won" : "lost"} ${mine}–${theirs}`;
}

function emptyDateMessage(s: AssembledSeason, date: string, dates: string[]): string {
  if (!dates.length) return "The data source hasn't published this season's schedule yet.";
  if (date < dates[0]) return `The ${seasonText(s.season)} schedule starts on ${formatLeagueDate(dates[0], { weekday: false })}.`;
  if (date > dates[dates.length - 1]) return "This date is beyond the schedule the data source has published so far.";
  return "No NBA games are scheduled on this date.";
}

function TrendList({ title, rows, name, abbrev, direction }: { title: string; rows: ReturnType<typeof trendingAsOf>["risers"]; name: (id: string) => string; abbrev: (id: string | null) => string; direction: "up" | "down" }) {
  return (
    <div>
      <h3 className="text-sm font-medium text-stone">
        <span aria-hidden="true" className="mr-1">{direction === "up" ? "▲" : "▼"}</span>
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-stone-light">Not enough games yet.</p>
      ) : (
        <ol className="mt-2 divide-y divide-line border-y border-line">
          {rows.map((r) => (
            <li key={r.playerId} className="flex items-center justify-between gap-3 py-2.5">
              <PlayerPhoto playerId={photoIdFor(r.playerId, name(r.playerId))} name={name(r.playerId)} team={abbrev(r.teamId)} size={44} rounded="lg" decorative />
              <span className="min-w-0 flex-1">
                <Link href={`/players/${r.playerId}/current`} className="block truncate text-ink hover:text-court-orange-bright">{name(r.playerId)}</Link>
                <span className="text-xs text-stone tabular">{abbrev(r.teamId)} · {r.recent.ppg.toFixed(1)} vs {r.prior.ppg.toFixed(1)} ppg ({r.prior.games} earlier games)</span>
              </span>
              <span className={`shrink-0 font-semibold tabular ${direction === "up" ? "text-ink" : "text-ink-light"}`}>
                {r.delta > 0 ? "+" : "−"}
                {Math.abs(r.delta).toFixed(1)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Matchup({ s, g }: { s: AssembledSeason; g: LiveGame }) {
  const away = teamView(s.teams, g.awayTeamId);
  const home = teamView(s.teams, g.homeTeamId);
  const af = g.awayTeamId ? teamFormBefore(s, g.awayTeamId, g.date) : null;
  const hf = g.homeTeamId ? teamFormBefore(s, g.homeTeamId, g.date) : null;
  return (
    <Link href={`/game/${g.id}`} className="group block">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium text-ink group-hover:text-court-orange-bright">
          {away.abbrev} at {home.abbrev}
          {g.neutralSite && <span className="text-stone"> · neutral site</span>}
        </span>
        <span className="text-sm text-stone tabular">{g.status === "scheduled" ? formatTipTime(g.startTime) : ""}</span>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-3 text-xs text-stone">
        <FormLine team={away.abbrev} f={af} side="away" />
        <FormLine team={home.abbrev} f={hf} side="home" />
      </div>
    </Link>
  );
}

function FormLine({ team, f, side }: { team: string; f: TeamForm | null; side: "home" | "away" }) {
  if (!f) return <span>{team}: to be determined</span>;
  const split = side === "home" ? f.home : f.away;
  const margin = f.last10Margin.value;
  return (
    <span className="tabular">
      <span className="text-ink-light">{team} {f.wins}–{f.losses}</span> · {side} {split.wins}–{split.losses}
      <br />
      Last {f.last10.length}: {f.last10.slice().reverse().map((x) => (x.win ? "W" : "L")).join("") || "—"}
      {margin != null && <> · {margin > 0 ? "+" : margin < 0 ? "−" : "±"}{Math.abs(margin).toFixed(1)}</>}
    </span>
  );
}
