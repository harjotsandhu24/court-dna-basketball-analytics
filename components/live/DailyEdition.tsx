import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import TeamWatermark from "./TeamWatermark";
import FitName from "@/components/FitName";
import PlayedLike from "./PlayedLike";
import { liveGameMatch } from "@/lib/gameMatch/live";
import { matchStrength, NOT_CLOSE_HEADING, ordinal, playedLikeUnavailable, STRENGTH_LABEL } from "@/lib/gameMatch/strength";
import { photoIdFor } from "@/lib/live/identity";
import { teamColors } from "@/lib/teamColors";
import Link from "next/link";
import Scoreboard from "./Scoreboard";
import PageHeader from "@/components/PageHeader";
import PointsSeries from "./PointsSeries";
import { FreshnessNote, RuleNote, SectionHeading } from "./parts";
import HistoricalShowcases from "@/components/home/HistoricalShowcases";
import { formatLeagueDate, formatTipTime } from "@/lib/live/dates";
import { FEATURED_RULE, featuredPerformances, featuredWhy, gamesOn, latestCompletedDate, scheduleDates, slateProgress, standoutPerformancesOn, standoutRarityShort, standoutReason, standoutStatLine, teamFormBefore, last10Record, TREND_ACTIVE_DAYS, TREND_MIN_PRIOR, TREND_RECENT, trendingAsOf, type TeamForm } from "@/lib/live/derive";
import { freshnessView, gameRow, seasonText, teamView } from "@/lib/live/view";
import type { AssembledSeason } from "@/lib/live/assemble";
import type { LiveGame } from "@/lib/live/types";
import type { FeaturedStory } from "@/lib/live/derive";
import { surname } from "@/lib/names";

/**
 * One edition of DNA Daily for a league date. The scoreboard is that date's games; the story, standouts and
 * trends come from that date's final games, or, before tonight's games finish, from the most recent date
 * with final games (and say which date). Nothing here is written by hand: every sentence is filled in from
 * verified numbers by a disclosed rule.
 */
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default async function DailyEdition({ s, date, today, home = false }: { s: AssembledSeason; date: string; today: string; home?: boolean }) {
  const games = gamesOn(s, date);
  const storyDate = latestCompletedDate(s, date);
  const stories = storyDate ? featuredPerformances(s, storyDate) : [];
  const trends = storyDate ? trendingAsOf(s, storyDate, 5) : { risers: [], fallers: [] };
  const upcoming = games.filter((g) => g.status === "scheduled");
  const dates = scheduleDates(s);
  const prev = [...dates].reverse().find((d) => d < date) ?? null;
  const next = dates.find((d) => d > date) ?? null;
  const isToday = date === today;
  const name = (id: string) => s.players.get(id)?.name ?? `Player ${id}`;
  const abbrev = (id: string | null) => teamView(s.teams, id).abbrev;
  const fresh = freshnessView(s.freshness);

  // Featured players stay eligible for Standouts (owner, Dec 14): the two sections are complementary.
  const standouts = storyDate ? standoutPerformancesOn(s, storyDate, 5) : [];
  const slate = storyDate ? slateProgress(s, storyDate) : null;
  const incomplete = !!slate && slate.final < slate.total;
  const standoutMatches = await Promise.all(standouts.map((p) => liveGameMatch(s, p.line).catch(() => null)));

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-8 pt-7 sm:px-6 md:px-8 md:pt-9">
      <PageHeader
        title="DNA Daily"
        sub={<>Today&rsquo;s NBA action, through the COURT DNA lens.</>}
        aside={
          <>
            <p className="mr-2 font-display text-2xl leading-none text-ink tabular sm:text-3xl">{formatLeagueDate(date, { year: true })}</p>
            <nav aria-label="Edition date" className="flex flex-wrap items-center gap-1">
              <DateLink date={prev} label="Previous" dir="prev" />
              {/* "Today" is the current page only on / itself. Dated pages are cached (ISR) and may have been rendered
                  before midnight ET, so a date comparison there could leave no way back to the new day (Dec 2026). */}
              {home ? (
                <span className="seg seg-on" aria-current="date">Today</span>
              ) : (
                <Link href="/" className="seg">Today</Link>
              )}
              <DateLink date={next} label="Next" dir="next" />
            </nav>
          </>
        }
      />
      <p className="sr-only">{seasonText(s.season)} season</p>

      <div className="min-w-0">
        <Scoreboard
          games={games.map((g) => gameRow(s, g))}
          caption={isToday ? "Today's games" : `Games on ${formatLeagueDate(date, { weekday: false })}`}
          emptyMessage={emptyDateMessage(s, date, dates)}
          emptyAction={next ? { href: `/daily/${next}`, label: `Next game day, ${formatLeagueDate(next)}` } : prev ? { href: `/daily/${prev}`, label: `Latest results, ${formatLeagueDate(prev)}` } : null}
        />
        <FreshnessNote f={fresh} className="mt-2" />
      </div>

      {/* The featured story: the one thing on the page. Photo, headline and number on the left, his season on the right. */}
      <section className="mt-6 min-w-0" aria-label="Featured performances">
        {stories.length > 0 && storyDate ? (
          <>
            {/* Same incomplete-night status as Standouts: featured cards come from finished games only and may change. */}
            {incomplete && slate && (
              <p className="mb-3 rounded-lg border border-court-orange/40 bg-court-orange/10 px-3 py-2 text-sm text-ink-light" data-featured-incomplete>
                <strong className="font-semibold text-ink tabular">{slate.final} of {plural(slate.total, "game")} final.</strong>{" "}
                {stories.length === 1 ? "This featured performance may change" : "These featured performances may change"} as the remaining games{slate.awaitingBox > 0 ? " and box scores" : ""} come in; only finished games are included.
              </p>
            )}
            {stories.length > 1 && (
              <nav aria-label="Featured performances" className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-stone" data-featured-list>
                <span>{stories.length} featured performances{incomplete ? " so far" : ""}:</span>
                {stories.map((f, i) => (
                  <span key={f.performance.line.gameId + f.performance.line.playerId} className="inline-flex items-baseline gap-x-2">
                    {i > 0 && <span aria-hidden="true">·</span>}
                    <a href={`#featured-${i + 1}`} className="inline-flex min-h-9 items-center font-semibold text-ink underline decoration-white/25 underline-offset-4 hover:text-court-orange-bright">{lastName(name(f.performance.line.playerId))}</a>
                  </span>
                ))}
              </nav>
            )}
            <div className="space-y-6">
              {stories.map((f, i) => (
                <FeaturedCard key={f.performance.line.gameId + f.performance.line.playerId} s={s} story={f} index={i} storyDate={storyDate} name={name} />
              ))}
            </div>
            <RuleNote>
              Featured performances use Game Score, a standard box-score formula that adds up points, rebounds, assists, steals and blocks and subtracts missed shots, missed free throws, turnovers and fouls. A performance is featured when its Game Score is in the top 0.5% of this season&rsquo;s player games, or in the top 2.5% with a stat line that no more than 0.1% of this season&rsquo;s player games have reached (the Standout count below). Up to {FEATURED_RULE.maxCards}, highest Game Score first. When nobody qualifies, or early in the season, the night&rsquo;s highest Game Score is featured alone. Points above his average are shown for context and don&rsquo;t affect the choice.
            </RuleNote>
          </>
        ) : (
          <div className="rounded-3xl bg-arena-panel/60 px-6 py-8">
            <h2 className="section-label">No completed games yet</h2>
            <p className="mt-2 text-sm text-stone">The featured story starts with the season&rsquo;s first final score.</p>
          </div>
        )}
      </section>

      {/* Trending players: faces first, the change in one number */}
      {storyDate && (
        <section aria-labelledby="trends-h" className="mt-10 min-w-0">
          <SectionHeading id="trends-h" aside={<span className="text-xs text-stone">Last {TREND_RECENT} games vs. all earlier games</span>}>Trending players</SectionHeading>
          <TrendRow rows={trends.risers} name={name} abbrev={abbrev} direction="up" />
          {trends.fallers.length > 0 && (
            <>
              <h3 className="mt-5 text-xs font-semibold uppercase tracking-[0.08em] text-stone">Scoring less</h3>
              <TrendRow rows={trends.fallers} name={name} abbrev={abbrev} direction="down" />
            </>
          )}
          <RuleNote>
            Regular-season games through {formatLeagueDate(storyDate, { weekday: false })}. Each player&rsquo;s last {TREND_RECENT} games are compared with all of their earlier games (at least {TREND_MIN_PRIOR}), so the two samples never overlap. Players whose latest game is more than {TREND_ACTIVE_DAYS} days old are left out. Ties go to more recent minutes, then the player id.
          </RuleNote>
        </section>
      )}

      {/* Standouts: the full night's leaderboard, kept compact */}
      {storyDate && (
        <section aria-labelledby="standouts-h" className="mt-10 min-w-0 max-w-4xl">
          <SectionHeading id="standouts-h" aside={<span className="text-sm text-stone">{formatLeagueDate(storyDate, { weekday: true })}</span>}>{incomplete ? "Standouts so far" : "Standout performances"}</SectionHeading>
          {incomplete && slate && (
            <p className="mt-2 rounded-lg border border-court-orange/40 bg-court-orange/10 px-3 py-2 text-sm text-ink-light" data-standouts-incomplete>
              <strong className="font-semibold text-ink tabular">{slate.final} of {plural(slate.total, "game")} final.</strong>{" "}
              These rankings may change as the remaining games{slate.awaitingBox > 0 ? " and box scores" : ""} come in; only finished games are included.
            </p>
          )}
          {/* "relative" here and the row transform below: WebKit (iPhone Safari) doesn't let a table row contain the row link's
              full-row hit area, which then covered the whole page, game cards included (Dec 3 2026). */}
          {/* overflow-x-auto: with larger text settings the table can be wider than a phone; it scrolls instead of the page. */}
          {standouts.length === 0 ? (
            <p className="mt-3 text-sm text-stone-light" data-standouts-empty>No performance from these games has qualified yet.</p>
          ) : (
          <>
          {/* Phones: one stacked entry per player (name, matchup, stat line, rarity, Played like). The table below is
              unchanged from 640px up. Same performances, order and Game DNA links. */}
          <ul className="mt-3 border-t border-line sm:hidden" data-standout-cards>
            {standouts.map((p, i) => {
              const m = standoutMatches[i];
              const top = m && (m.status === "ok" || m.status === "nearest") ? m.matches[0] : null;
              const weak = m?.status === "nearest"; // closest season past the quality bound: shown, never as a close match
              const pn = name(p.line.playerId);
              const game = `${abbrev(p.line.teamId)} ${p.line.home ? "vs" : "@"} ${abbrev(p.line.oppTeamId)}`;
              return (
                <li key={p.line.gameId + p.line.playerId} className="ix-row group relative border-b border-line px-1 py-4 [transform:translateZ(0)]" data-standout-card>
                  <Link href={`/game/${p.game.id}?player=${p.line.playerId}#played-like`} className="ix-hit flex items-center justify-between gap-3 text-base font-semibold text-ink" aria-label={`${pn}, ${game}. ${standoutReason(p)}${top ? (weak ? ` Closest historical season, not a close match: ${top.name} ${top.seasonLabel}.` : ` Played most like ${top.name} ${top.seasonLabel}.`) : ""} Open his game in Game DNA.`}>
                    <span className="ix-title min-w-0 truncate">{pn}</span><span aria-hidden="true" className="ix-arrow shrink-0 text-stone">→</span>
                  </Link>
                  <p className="mt-0.5 text-sm text-stone">{game}</p>
                  <p className="mt-2 text-lg font-semibold leading-snug tabular" data-standout-statline>
                    {standoutStatLine(p).map((x, j) => (
                      <span key={x.key} className={x.selected ? "text-ink" : "text-ink-light font-normal"} data-stat={x.key}>
                        {j > 0 && <span aria-hidden="true" className="px-1.5 font-normal text-stone">·</span>}
                        <span className="whitespace-nowrap">{x.value ?? "—"} {x.label}</span>
                      </span>
                    ))}
                  </p>
                  <p className="mt-1 text-sm text-ink-light" data-standout-rarity>{standoutRarityShort(p)}</p>
                  {!top && <p className="mt-2 text-sm text-stone" data-standout-match-none>Played like: <span className="text-ink-light">{playedLikeUnavailable(m)}</span></p>}
                  {top && <p className="mt-2 text-sm text-stone" data-standout-match-card data-standout-weak={weak ? "true" : undefined}>{weak ? `${NOT_CLOSE_HEADING}: ` : "Played like "}<span className="text-ink-light">{top.name}</span> <span className="whitespace-nowrap tabular">{top.seasonLabel}</span>{top.resemblance != null && <> · <span className="tabular" data-standout-pct={top.resemblance}>match strength <span className="whitespace-nowrap">{ordinal(top.resemblance)} percentile</span></span></>}</p>}
                </li>
              );
            })}
          </ul>
          <div className="relative mt-3 hidden overflow-x-auto sm:block" data-standouts>
            <table className="data-table standout-table w-full">
              <thead>
                <tr><th scope="col">Player</th><th scope="col" className="hidden md:table-cell">Played like</th><th scope="col" className="hidden sm:table-cell">Game</th><th scope="col" className="num">PTS</th><th scope="col" className="num">REB</th><th scope="col" className="num">AST</th><th scope="col" className="num hidden sm:table-cell">MIN</th></tr>
              </thead>
              <tbody>
                {standouts.map((p, i) => {
                  const m = standoutMatches[i];
                  const top = m && (m.status === "ok" || m.status === "nearest") ? m.matches[0] : null;
                  const weak = m?.status === "nearest";
                  const pn = name(p.line.playerId);
                  const game = `${abbrev(p.line.teamId)} ${p.line.home ? "vs" : "@"} ${abbrev(p.line.oppTeamId)}`;
                  const none = playedLikeUnavailable(m);
                  return (
                    <tr key={p.line.gameId + p.line.playerId} className="ix-row group relative [transform:translateZ(0)]" data-standout-row>
                      <th scope="row" className="min-w-0">
                        <Link href={`/game/${p.game.id}?player=${p.line.playerId}#played-like`} className="ix-hit flex items-center gap-1.5 font-semibold text-ink" aria-label={`${pn}, ${game}. ${standoutReason(p)}${top ? (weak ? ` Closest historical season, not a close match: ${top.name} ${top.seasonLabel}.` : ` Played most like ${top.name} ${top.seasonLabel}.`) : ""} Open his game in Game DNA.`}>
                          <span className="ix-title group-hover:text-white">{pn}</span><span aria-hidden="true" className="ix-arrow ml-1.5 text-stone">→</span>
                        </Link>
                        <span className="mt-0.5 block text-xs font-normal text-stone sm:hidden">{game}</span>
                        <span className="mt-1 block max-w-[34rem] text-xs font-normal leading-snug text-ink-light" data-standout-reason>{standoutReason(p)}</span>
                        {!top && <span className="mt-1 block text-xs font-normal text-stone md:hidden" data-standout-match-none>Played like: {none}</span>}
                        {top && <span className="mt-1 block text-xs font-normal text-stone md:hidden" data-standout-match-mobile data-standout-weak={weak ? "true" : undefined}>{weak ? `${NOT_CLOSE_HEADING}: ` : "Played like "}<span className="text-ink-light">{top.name}</span> <span className="whitespace-nowrap tabular">{top.seasonLabel}</span>{top.resemblance != null && <span className="tabular" data-standout-pct={top.resemblance}> · match strength <span className="whitespace-nowrap">{ordinal(top.resemblance)} percentile</span></span>}</span>}
                      </th>
                      <td className="hidden max-w-[16rem] md:table-cell">
                        {top ? (
                          <span className="flex min-w-0 items-center gap-2" data-standout-match data-standout-weak={weak ? "true" : undefined}>
                            <span className="w-7 shrink-0"><PlayerPhoto playerId={top.id} name={top.name} team={top.team} season={top.season} size={28} rounded="lg" decorative fluid /></span>
                            <span className="min-w-0">
                              <span className="block truncate text-ink-light">{top.name} <span className="tabular text-stone"><TeamLogo abbrev={top.team} season={top.season} size={13} className="mr-0.5 align-[-2px]" />{top.seasonLabel}</span></span>
                              {weak ? (
                                <span className="block whitespace-normal text-xs tabular text-stone" data-standout-pct={top.resemblance ?? undefined}>{NOT_CLOSE_HEADING}{top.resemblance != null && <> · match strength {ordinal(top.resemblance)} percentile</>}</span>
                              ) : top.resemblance != null && <span className="block whitespace-normal text-xs tabular text-stone" data-standout-pct={top.resemblance}>Match strength {ordinal(top.resemblance)} percentile · {STRENGTH_LABEL[matchStrength(top.resemblance)!]}</span>}
                            </span>
                          </span>
                        ) : (
                          <span className="block whitespace-normal text-stone" data-standout-match-none-desktop>{none}</span>
                        )}
                      </td>
                      <td className="hidden text-stone sm:table-cell">{game}</td>
                      <td className="num font-semibold text-ink">{p.line.pts ?? "—"}</td>
                      <td className="num">{p.line.reb ?? "—"}</td>
                      <td className="num">{p.line.ast ?? "—"}</td>
                      <td className="num hidden sm:table-cell">{p.line.min != null ? Math.round(p.line.min) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
          )}
          <RuleNote>Final games that day. A performance qualifies with 10 or more points, rebounds or assists, or 5 or more steals or blocks. Each is ranked by how rare it is: how many player games this season, through that day, reached all of its qualifying numbers at once. Fewer is rarer, and no category counts more than another. Ties go to more qualifying categories, then the larger total of those numbers. The featured performance above isn&rsquo;t repeated here. &ldquo;Played like&rdquo; is the past NBA season (1996-97 to 2025-26) that this one game looked most like, matched the same way as the featured story; its percentile is match strength (how similar the game was), not a rating of the performance. It needs at least 20 minutes and 8 shots.</RuleNote>
        </section>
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

      {/* The same feature previews on every edition, however it was reached (/, Previous/Next, Back/Forward, a dated link,
          reload). They show fixed historical examples, so nothing about them depends on the edition's date. Home used to
          pass them in while /daily/<date> fell back to plain link cards, so they seemed to vanish and return (Dec 2026). */}
      <HistoricalShowcases />
    </div>
  );
}

function DateLink({ date, label, dir }: { date: string | null; label: string; dir: "prev" | "next" }) {
  const text = dir === "prev" ? <><span aria-hidden="true">‹ </span>{label}</> : <>{label}<span aria-hidden="true"> ›</span></>;
  if (!date) return <span className="seg opacity-40" aria-disabled="true">{text}</span>;
  return <Link href={`/daily/${date}`} className="seg" aria-label={`${label} game day: ${formatLeagueDate(date)}`}>{text}</Link>;
}

function emptyDateMessage(s: AssembledSeason, date: string, dates: string[]): string {
  if (!dates.length) return "The data source hasn't published this season's schedule yet.";
  if (date < dates[0]) return `The ${seasonText(s.season)} schedule starts on ${formatLeagueDate(dates[0], { weekday: false })}.`;
  if (date > dates[dates.length - 1]) return "This date is beyond the schedule the data source has published so far.";
  return "No NBA games are scheduled on this date.";
}

function TrendRow({ rows, name, abbrev, direction }: { rows: ReturnType<typeof trendingAsOf>["risers"]; name: (id: string) => string; abbrev: (id: string | null) => string; direction: "up" | "down" }) {
  if (rows.length === 0) return <p className="mt-3 text-sm text-stone-light">Not enough games yet.</p>;
  return (
    <ol className="relative mt-3 grid auto-cols-[16.5rem] grid-flow-col gap-3 overflow-x-auto px-0.5 pb-2 pt-1 xl:auto-cols-auto xl:grid-flow-row xl:grid-cols-5 xl:overflow-visible" tabIndex={0} aria-label={direction === "up" ? "Scoring more" : "Scoring less"}>
      {rows.map((r) => {
        const n = name(r.playerId);
        const ab = abbrev(r.teamId);
        return (
          <li key={r.playerId} className="min-w-0">
            {/* Name on its own line; team and the two averages on one unbroken line under it (spanning under the change
                value); the change value pinned right. The whole card is the link. */}
            <Link
              href={`/players/${r.playerId}/current`}
              className="ix-card group grid h-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-2xl bg-arena-panel/70 p-2.5 pr-3 xl:gap-x-2.5 xl:pr-2.5 2xl:gap-x-3 2xl:pr-3"
              aria-label={`${n}, ${ab}: ${r.recent.ppg.toFixed(1)} points per game in his last ${TREND_RECENT}, was ${r.prior.ppg.toFixed(1)} (${direction === "up" ? "up" : "down"} ${Math.abs(r.delta).toFixed(1)}). Open his current season.`}
              data-trend-card
            >
              {/* Team badge beside the team line (no logo behind the small photo). */}
              <span className="relative row-span-2 w-12 xl:w-10 2xl:w-12">
                <PlayerPhoto playerId={photoIdFor(r.playerId, n)} name={n} team={ab} teamId={r.teamId} season="current" size={48} rounded="lg" decorative fluid />
              </span>
              <span className="ix-title line-clamp-2 self-end text-[15px] font-semibold leading-tight text-ink 2xl:text-base" data-trend-name>{n}</span>
              <span className={`self-end text-right font-display text-lg leading-none tabular 2xl:text-xl ${direction === "up" ? "text-court-orange-bright" : "text-stone-light"}`} aria-hidden="true" data-trend-delta>
                <span className="mr-0.5 font-sans text-sm">{direction === "up" ? "↑" : "↓"}</span>
                {Math.abs(r.delta).toFixed(1)}
              </span>
              <span className="col-span-2 min-w-0 self-start whitespace-nowrap text-xs text-stone tabular xl:text-[11.5px] 2xl:text-xs" aria-hidden="true" data-trend-sub>
                <TeamLogo abbrev={ab} teamId={r.teamId} size={14} className="mr-1 align-[-2px]" />{ab} · {r.recent.ppg.toFixed(1)} PPG, was {r.prior.ppg.toFixed(1)}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

const lastName = surname;

/** One featured card: the approved story treatment, repeated for each featured performance (owner, Dec 14). */
async function FeaturedCard({ s, story, index, storyDate, name }: { s: AssembledSeason; story: FeaturedStory; index: number; storyDate: string; name: (id: string) => string }) {
  const sp = story.performance;
  const spName = name(sp.line.playerId);
  const spTeam = teamView(s.teams, sp.line.teamId);
  const spOpp = teamView(s.teams, sp.line.oppTeamId);
  const match = await liveGameMatch(s, sp.line);
  // Steals and blocks join the stat line when they helped the line reach a Standout threshold (as in Standouts).
  const extra = (story.standout?.reached ?? []).filter((r) => r.key === "stl" || r.key === "blk").map((r) => ({ key: r.key, value: r.value, label: r.key === "stl" ? "STL" : "BLK" }));
  return (
          <article id={`featured-${index + 1}`} aria-labelledby={`story-h-${index}`} className="story relative scroll-mt-24 overflow-hidden rounded-3xl bg-arena-panel/80" style={{ ["--team" as string]: teamColors(spTeam.abbrev)[0] }} data-story data-featured-kind={story.kind}>
            <div className="grid xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <div className="order-1 flex min-w-0 flex-col">
              <div
                className="story-main relative grid grid-cols-[minmax(0,1fr)] sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]"
                style={{ background: "linear-gradient(90deg, color-mix(in srgb, var(--team) 42%, transparent) 0%, color-mix(in srgb, var(--team) 14%, transparent) 45%, transparent 75%)" }}
              >
                {/* Phones (approved framing): the headshot at the column's width, its lower edge faded into the card, badge in
                    the stat line. Wider screens (owner, Dec 8 2026, approved ESPN-style mockups): the column is a stage -- a
                    team-colour wash and diagonal stripe, a large clear logo in the upper left, and the headshot drawn 1.32x the
                    column's width (head higher, never taller than the column), standing on the card's edge and shifted 16% of the
                    column toward the text so the logo stays in open space. 16% is the most that keeps even very wide hair (half
                    the photo's width) inside the column; only the outer shoulder passes its edge. */}
                <div className="story-photo relative flex h-[15rem] items-end justify-center overflow-hidden px-5 pt-4 sm:h-auto sm:min-h-[20rem] sm:justify-start sm:px-0 sm:pt-5 sm:[container-type:size] sm:[mask-image:linear-gradient(to_right,#000_90%,transparent)]">
                  <span aria-hidden="true" className="portrait-stage pointer-events-none absolute inset-0" style={{ background: `linear-gradient(115deg, transparent 54%, color-mix(in srgb, ${teamColors(spTeam.abbrev)[1]} 22%, transparent) 54%, color-mix(in srgb, ${teamColors(spTeam.abbrev)[1]} 22%, transparent) 61%, transparent 61%), linear-gradient(90deg, color-mix(in srgb, ${teamColors(spTeam.abbrev)[0]} 55%, transparent) 0%, transparent 70%)` }} data-portrait-stage="" />
                  <TeamWatermark teamId={spTeam.id} abbrev={spTeam.abbrev} className="left-[3%] top-[5%] aspect-square w-[50%]" />
                  <div className="absolute bottom-0 left-1/2 z-10 aspect-[1040/760] max-h-full w-full max-w-[19rem] -translate-x-1/2 sm:w-[min(132%,calc((100cqh-0.5rem)*1040/760))] sm:max-h-none sm:max-w-none sm:translate-x-[calc(-50%+16cqi)]" data-story-scale="1.32">
                    <PlayerPhoto playerId={photoIdFor(sp.line.playerId, spName)} name={spName} team={spTeam.abbrev} size={400} shape="wide" rounded="lg" priority={index === 0} bare fill /></div>
                </div>
                <div className="min-w-0 self-center px-5 pb-6 pt-4 sm:py-9 sm:pr-6 sm:pl-4">
                  {/* No label above the headline (owner, Dec 8: redundant); the game's date sits quietly in the matchup line. */}
                  <h2 id={`story-h-${index}`} className="name-fit-box masthead font-display text-[2.8rem] leading-[0.9] text-ink sm:text-6xl">
                    {/* Fits its line: a long surname (Antetokounmpo, Porziņģis) scales down rather than overflowing. */}
                    <FitName name={lastName(spName)} fitText={`${lastName(spName)} scores ${sp.line.pts}`}>
                      <Link href={`/players/${sp.line.playerId}/current?game=${sp.line.gameId}`} className="ix-above transition-colors duration-150 hover:text-court-orange-bright">{lastName(spName)}</Link> scores{" "}
                      <span className="text-court-orange-bright tabular">{sp.line.pts}</span>
                    </FitName>
                  </h2>
                  <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 font-display text-lg leading-none tracking-wide text-ink tabular sm:text-xl" data-statline>
                    {/* One unbreakable group, and the matchup on its own line on phones: the line count can't change when the display font arrives. */}
                    <span className="inline-flex items-center gap-x-2 whitespace-nowrap">
                      <span>{sp.line.pts} PTS</span>
                      {sp.line.reb != null && <><span aria-hidden="true" className="text-stone">·</span><span>{sp.line.reb} REB</span></>}
                      {sp.line.ast != null && <><span aria-hidden="true" className="text-stone">·</span><span>{sp.line.ast} AST</span></>}
                      {extra.map((x) => <span key={x.key} className="contents"><span aria-hidden="true" className="text-stone">·</span><span>{x.value} {x.label}</span></span>)}
                    </span>
                    <span className="inline-flex w-full sm:ml-1 sm:w-auto items-center gap-1.5 font-sans text-sm font-medium tracking-normal text-stone-light"><TeamLogo abbrev={spTeam.abbrev} teamId={spTeam.id} size={20} />{spTeam.abbrev} {sp.line.home ? "vs" : "at"} {spOpp.abbrev}<span aria-hidden="true" className="text-stone">·</span><span className="font-normal text-stone" data-story-date>{formatLeagueDate(storyDate!, { weekday: true })}</span></span>
                  </p>
                  <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-light">
                    {spName} had {plural(sp.line.pts ?? 0, "point")}{sp.line.reb != null ? `, ${plural(sp.line.reb, "rebound")}` : ""}{sp.line.ast != null ? ` and ${plural(sp.line.ast, "assist")}` : ""} in a {resultPhrase(sp.game, sp.line.teamId)} {sp.line.home ? "against" : "at"} {spOpp.name}.
                  </p>
                  <p className="mt-3 text-sm text-ink-light" data-featured-why>{featuredWhy(story)}</p>
                  {story.delta != null && story.delta > 0 && story.baseline.values.pts != null && (
                    <p className="mt-1.5 text-sm text-stone" data-featured-delta>
                      <strong className="font-semibold text-ink tabular">+{story.delta.toFixed(1)} points</strong> over his {story.baseline.values.pts.toFixed(1)}-point average from {story.baseline.games} earlier games
                    </p>
                  )}
                  <div className="mt-5 flex flex-wrap gap-2 text-sm">
                    <Link href={`/game/${sp.game.id}?player=${sp.line.playerId}`} className="ix-above story-cta btn btn-primary inline-flex min-h-11 items-center px-5">Game DNA <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>
                    <Link href={`/players/${sp.line.playerId}/current?game=${sp.line.gameId}`} className="ix-above btn btn-secondary inline-flex min-h-11 items-center px-5">His season</Link>
                  </div>
                </div>
                {/* This performance region (portrait, headline, text) opens the exact game in Game DNA with his line
                    marked. The chart and the historical matches are outside it; the buttons and his name sit above it. */}
                <Link href={`/game/${sp.game.id}?player=${sp.line.playerId}`} className="ix-hit" aria-label={`Open ${spName}'s ${sp.line.pts}-point game in Game DNA`} tabIndex={-1} data-story-hit />
              </div>
              </div>
              {/* The historical match sits under the headline on phones and runs the full width under the story on desktop. */}
              {/* A season past the quality bound is shown as "Closest historical season — not a close match" (as in Game DNA and Standouts). */}
              {match && (match.status === "ok" || match.status === "nearest") && <div className="order-2 min-w-0 xl:order-3 xl:col-span-2"><PlayedLike allowNearest view={match} gameId={sp.game.id} playerNbaId={sp.line.playerId} playerName={spName} /></div>}
              <div className="order-3 min-w-0 border-t border-white/5 px-5 pb-4 pt-5 sm:px-8 xl:order-2 xl:border-l xl:border-t-0 xl:py-7" data-story-chart>
                {/* Cards 2 and 3 on phones and tablets: the chart starts collapsed to keep the page short. On wide screens it sits
                    beside the story and adds no length, so it is always shown there. */}
                <div className={index === 0 ? undefined : "hidden xl:block"}>
                  <p className="text-sm font-semibold text-ink">Points, game by game</p>
                <p className="text-xs text-stone">{seasonText(s.season)} season so far</p>
                <div className="mt-3 max-w-2xl xl:max-w-none">
                  <PointsSeries series={story.series.map((g) => ({ ...g, opp: g.oppTeamId && s.teams.get(g.oppTeamId) ? teamView(s.teams, g.oppTeamId).name : null }))} average={story.baseline.values.pts ?? null} playerName={spName} />
                </div>
                </div>
                {index > 0 && (
                  <details className="group xl:hidden" data-story-chart-toggle>
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink">
                      <span>Points, game by game</span>
                      <span className="text-xs font-normal text-stone group-open:hidden">Show chart</span>
                      <span className="hidden text-xs font-normal text-stone group-open:inline">Hide chart</span>
                    </summary>
                    <p className="text-xs text-stone">{seasonText(s.season)} season so far</p>
                <div className="mt-3 max-w-2xl xl:max-w-none">
                  <PointsSeries series={story.series.map((g) => ({ ...g, opp: g.oppTeamId && s.teams.get(g.oppTeamId) ? teamView(s.teams, g.oppTeamId).name : null }))} average={story.baseline.values.pts ?? null} playerName={spName} />
                </div>
                  </details>
                )}
              </div>
            </div>
          </article>
  );
}


function resultPhrase(g: LiveGame, teamId: string): string {
  if (g.homeScore == null || g.awayScore == null) return "final";
  const mine = g.homeTeamId === teamId ? g.homeScore : g.awayScore;
  const theirs = g.homeTeamId === teamId ? g.awayScore : g.homeScore;
  return `${Math.max(mine, theirs)}–${Math.min(mine, theirs)} ${mine > theirs ? "win" : "loss"}`;
}

function Matchup({ s, g }: { s: AssembledSeason; g: LiveGame }) {
  const away = teamView(s.teams, g.awayTeamId);
  const home = teamView(s.teams, g.homeTeamId);
  const af = g.awayTeamId ? teamFormBefore(s, g.awayTeamId, g.date) : null;
  const hf = g.homeTeamId ? teamFormBefore(s, g.homeTeamId, g.date) : null;
  return (
    <Link href={`/game/${g.id}`} className="ix-row group -mx-2 block rounded-xl px-2 py-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
          <TeamLogo abbrev={away.abbrev} teamId={g.awayTeamId} size={18} className="self-center" />{away.abbrev} at <TeamLogo abbrev={home.abbrev} teamId={g.homeTeamId} size={18} className="self-center" />{home.abbrev}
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
      Last {f.last10.length || 10}: {last10Record(f)}
      {margin != null && <> · {margin > 0 ? "+" : margin < 0 ? "−" : "±"}{Math.abs(margin).toFixed(1)}</>}
    </span>
  );
}

