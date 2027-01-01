import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import TeamWatermark from "./TeamWatermark";
import { liveGameMatch } from "@/lib/gameMatch/live";
import { matchStrength, NO_CONVINCING_MATCH, NOT_CLOSE_SHORT, ordinal, playedLikeUnavailable, STRENGTH_LABEL } from "@/lib/gameMatch/strength";
import { SEASON_MAX, SEASON_RANGE } from "@/lib/config";
import { historicalLink, photoIdFor } from "@/lib/live/identity";
import { teamColors } from "@/lib/teamColors";
import Link from "@/components/AppLink";
import Scoreboard from "./Scoreboard";
import DateCalendar from "./DateCalendar";
import { shiftDate } from "@/lib/live/calendar";
import PageHeader from "@/components/PageHeader";
import { FreshnessNote, RuleNote, SectionHeading } from "./parts";
import HistoricalShowcases from "@/components/home/HistoricalShowcases";
import FitName from "@/components/FitName";
import PlayedLike, { PlayedLikeStrip } from "./PlayedLike";
import PointsSeries from "./PointsSeries";
import { surname } from "@/lib/names";
import { formatLeagueDate, formatTipTime } from "@/lib/live/dates";
import { FEATURED_RULE, featuredHeadline, featuredInsights, featuredReasonLine, featuredReasonTag, GAME_SCORE_PLAIN, featuredIntro, featuredPerformances, featuredTakeaway, featuredWhy, gamesOn, latestCompletedDate, scheduleDates, slateProgress, standoutPerformancesOn, standoutReachedList, standoutReason, standoutStatLine, teamFormBefore, last10Record, TREND_ACTIVE_DAYS, TREND_MIN_PRIOR, TREND_RECENT, trendingAsOf, type TeamForm } from "@/lib/live/derive";
import { freshnessView, gameRow, seasonText, teamView } from "@/lib/live/view";
import type { AssembledSeason } from "@/lib/live/assemble";
import type { LiveGame } from "@/lib/live/types";
import type { FeaturedStory } from "@/lib/live/derive";

/**
 * One edition of DNA Daily for a league date. The scoreboard is that date's games; the story, standouts and
 * trends come from that date's final games, or, before tonight's games finish, from the most recent date
 * with final games (and say which date). Nothing here is written by hand: every sentence is filled in from
 * verified numbers by a disclosed rule.
 */
const STANDOUTS_SHOWN = 5;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default async function DailyEdition({ s, date, today, home = false }: { s: AssembledSeason; date: string; today: string; home?: boolean }) {
  const games = gamesOn(s, date);
  const storyDate = latestCompletedDate(s, date);
  // Nights before yesterday are settled: the source won't complete a box score it hasn't by now (same rule as the calendar).
  const settled = !!storyDate && storyDate < shiftDate(today, -1);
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

  // Ten ranked lines; five shown at first, the rest one tap away (owner, Dec 14). Ranking unchanged.
  // Featured performances aren't repeated in Standouts (owner, Dec 15); the next-rarest qualifying lines fill the list.
  const featuredLines = stories.map((f) => ({ gameId: f.performance.line.gameId, playerId: f.performance.line.playerId }));
  const standouts = storyDate ? standoutPerformancesOn(s, storyDate, 10, featuredLines) : [];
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
            {/* The date opens the calendar (owner, Dec 29): jump to any day; Previous / Today / Next stay beside it. */}
            <DateCalendar date={date} today={today} />
            {/* One row at every width, 320px phones and the portfolio embed on them (~256px) included (owner, Dec 29): slimmer
                padding on narrow screens. Enlarged text may still wrap the row (globals.css), so nothing runs off. */}
            <nav aria-label="Edition date" className="flex flex-nowrap items-center gap-1 whitespace-nowrap" data-date-links>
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

      {/* A compact jump bar (owner, Dec 28): plain links to the sections this edition has; not sticky, so it never covers
          content, and it scrolls sideways on narrow phones instead of wrapping into a second block. */}
      <nav aria-label="On this page" className="mt-4 -mx-1 flex gap-1.5 overflow-x-auto px-1 pr-6 [mask-image:linear-gradient(to_right,#000_85%,transparent)] [scrollbar-width:none] sm:pr-1 sm:[mask-image:none]" data-jump-bar>
        {[
          { href: "#featured", label: "Featured", on: true },
          { href: "#trending", label: "Trending", on: !!storyDate },
          { href: "#standouts", label: "Standouts", on: !!storyDate },
          { href: "#matchups", label: "Matchups", on: upcoming.length > 0 },
          { href: "#explore", label: "Explore", on: true },
        ].filter((x) => x.on).map((x) => (
          <a key={x.href} href={x.href} className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-white/10 px-3 text-[13px] font-semibold text-ink-light transition-colors hover:border-court-orange/60 hover:text-ink sm:px-3.5" data-jump={x.href.slice(1)}>{x.label}</a>
        ))}
      </nav>

      {/* Featured performances (owner, Dec 15): one spread. The strongest is the lead story in the approved editorial
          treatment; the others follow beneath it as smaller versions of the same story. Order is the visual hierarchy. */}
      <section id="featured" className="mt-6 min-w-0 scroll-mt-20" aria-labelledby="featured-h" data-featured>
        <SectionHeading
          id="featured-h"
          aside={incomplete && slate && stories.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-court-orange/15 px-2.5 py-1 text-xs font-semibold text-court-orange-bright" data-featured-provisional>
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-court-orange" />Provisional
            </span>
          ) : storyDate ? <span className="text-sm text-stone">{formatLeagueDate(storyDate, { weekday: true })}</span> : null}
        >
          Featured performances
        </SectionHeading>
        {stories.length > 0 && storyDate ? (
          <>
            {/* Same incomplete-night status as Standouts: featured cards come from finished games only and may change. */}
            {incomplete && slate && (
              <details className="group/inc mt-2 rounded-lg border border-court-orange/40 bg-court-orange/10 px-3 text-sm text-ink-light" data-featured-incomplete>
                {/* One short line (owner, Dec 28); the full qualification is one tap away, never removed. */}
                <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                  <strong className="font-semibold text-ink tabular">{slate.final} of {plural(slate.total, "game")} final</strong><span aria-hidden="true" className="text-stone">·</span><span>{stories.length === 1 ? "This pick may change" : "Rankings may change"}</span>
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="ml-auto h-4 w-4 shrink-0 text-stone-light transition-transform group-open/inc:rotate-180" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
                </summary>
                <p className="pb-2">{stories.length === 1 ? "This featured performance may change" : "These featured performances may change"} as the remaining games{slate.awaitingBox > 0 ? " and box scores" : ""} come in; only finished games are included.</p>
              </details>
            )}
            <p className="mt-1 text-sm text-stone" data-featured-count>
              {featuredIntro(stories, incomplete)}
            </p>
            <div className="mt-3 overflow-hidden rounded-3xl bg-arena-panel/80 ring-1 ring-white/5" data-featured-grid={stories.length}>
              <LeadStory s={s} story={stories[0]} storyDate={storyDate} settled={settled} name={name} />
              {stories.length > 1 && (
                <div className={`grid divide-y-[6px] divide-arena-bg border-t-[6px] border-arena-bg ${stories.length === 3 ? "lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:divide-x-[6px] lg:divide-y-0" : ""}`} data-featured-supporting={stories.length - 1}>
                  {stories.slice(1).map((f, i) => (
                    <SupportingStory key={f.performance.line.gameId + f.performance.line.playerId} s={s} story={f} index={i + 1} storyDate={storyDate} settled={settled} wide={stories.length === 2} name={name} />
                  ))}
                </div>
              )}
            </div>
            <RuleNote>
              Featured performances use Game Score, a standard box-score formula that adds up points, rebounds, assists, steals and blocks and subtracts missed shots, missed free throws, turnovers and fouls. A performance is featured when its Game Score is in the top 0.5% of this season&rsquo;s player games, or in the top 2.5% with a stat line that no more than 0.1% of this season&rsquo;s player games have reached (the Standout count below). Up to {FEATURED_RULE.maxCards}, highest Game Score first; an open slot can go to a rebounding, playmaking, defensive or efficient-scoring line no more than {FEATURED_RULE.skillShare * 100}% of this season&rsquo;s player games have reached. When nobody qualifies, or early in the season, the night&rsquo;s highest Game Score is featured alone. Points above his average are shown for context and don&rsquo;t affect the choice.
            </RuleNote>
          </>
        ) : (
          <div className="mt-3 rounded-2xl bg-arena-panel/60 px-6 py-8">
            <p className="section-label">No completed games yet</p>
            <p className="mt-2 text-sm text-stone">Featured performances start with the season&rsquo;s first final score.</p>
          </div>
        )}
      </section>

      {/* Trending players: faces first, the change in one number */}
      {storyDate && (
        <section id="trending" aria-labelledby="trends-h" className="mt-12 min-w-0 scroll-mt-20 border-t border-white/[0.06] pt-8">
          <SectionHeading id="trends-h" aside={<span className="text-sm text-stone">Last {TREND_RECENT} games vs. all earlier games</span>}>Trending players</SectionHeading>
          {/* Phones show both groups as compact grids, so the first one gets its own label too (owner, Dec 16 audit). */}
          {trends.fallers.length > 0 && <h3 className="mt-4 text-xs font-semibold uppercase tracking-[0.08em] text-stone sm:hidden">Scoring more</h3>}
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
        <section id="standouts" aria-labelledby="standouts-h" className="group/so mt-12 min-w-0 scroll-mt-20 border-t border-white/[0.06] pt-8">
          <SectionHeading id="standouts-h" aside={<span className="text-sm text-stone">{formatLeagueDate(storyDate, { weekday: true })}</span>}>{incomplete ? "Standouts so far" : "Standout performances"}</SectionHeading>
          <p className="mt-1 text-sm text-stone" data-standouts-intro>The night&rsquo;s other standout stat lines, ranked by how few performances this season recorded at least the same numbers.</p>
          {incomplete && slate && (
            <details className="group/sinc mt-2 rounded-lg border border-court-orange/40 bg-court-orange/10 px-3 text-sm text-ink-light" data-standouts-incomplete>
              <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                <strong className="font-semibold text-ink tabular">{slate.final} of {plural(slate.total, "game")} final</strong><span aria-hidden="true" className="text-stone">·</span><span>Rankings may change</span>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="ml-auto h-4 w-4 shrink-0 text-stone-light transition-transform group-open/sinc:rotate-180" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
              </summary>
              <p className="pb-2">These rankings may change as the remaining games{slate.awaitingBox > 0 ? " and box scores" : ""} come in; only finished games are included.</p>
            </details>
          )}
          {standouts.length === 0 ? (
            <p className="mt-3 text-sm text-stone-light" data-standouts-empty>No other performance from these games has qualified yet.</p>
          ) : (
          <>
          {/* One compact list at every width (owner, Dec 15): portrait, name and matchup, stat line, one rarity line and
              the closest historical season. The whole row opens the game in Game DNA. The full reason for each line is
              one tap away ("Show stat details"). "relative" and the row transform: WebKit keeps the row link's hit
              area inside the row (Dec 3 2026). */}
          <ol className="mt-3 space-y-2.5 md:space-y-0 md:border-t md:border-line" data-standouts data-standout-list>
            {standouts.map((p, i) => {
              const m = standoutMatches[i];
              const top = m && (m.status === "ok" || m.status === "nearest") ? m.matches[0] : null;
              const weak = m?.status === "nearest"; // closest season past the quality bound: shown, never as a close match
              const pn = name(p.line.playerId);
              const game = `${abbrev(p.line.teamId)} ${p.line.home ? "vs" : "@"} ${abbrev(p.line.oppTeamId)}`;
              const n = p.matching.toLocaleString("en-US");
              const s = top?.resemblance != null ? matchStrength(top.resemblance) : null;
              const short = m?.status === "ineligible" && m.reason !== NO_CONVINCING_MATCH;
              return (
                <li key={p.line.gameId + p.line.playerId} className={`${i >= STANDOUTS_SHOWN ? "hidden group-has-[#standouts-more:checked]/so:grid " : "grid "}ix-row group relative grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 rounded-2xl bg-arena-panel/50 p-3 ring-1 ring-white/5 [transform:translateZ(0)] md:grid-cols-[3.5rem_minmax(0,11rem)_minmax(0,12rem)_minmax(0,0.75fr)_minmax(0,1fr)_1rem] md:gap-x-5 lg:grid-cols-[3.5rem_minmax(0,12rem)_minmax(0,13.5rem)_minmax(0,0.75fr)_minmax(0,1fr)_1rem] md:rounded-none md:bg-transparent md:px-2 md:py-3 md:ring-0 md:border-b md:border-line`} data-standout-row>
                  {/* Small portrait: square head-and-shoulders crop, no box, only the last strip faded. */}
                  <span className="photo-fade-edge self-center" data-portrait="small"><PlayerPhoto playerId={photoIdFor(p.line.playerId, pn)} name={pn} team={abbrev(p.line.teamId)} size={64} rounded="lg" decorative fluid bare /></span>
                  <div className="min-w-0">
                    <Link href={`/game/${p.game.id}?player=${p.line.playerId}#played-like`} className="ix-hit ix-title masthead block font-display text-lg leading-none text-ink sm:text-xl" aria-label={`${pn}, ${game}. ${standoutReason(p)}${top ? (weak ? ` Closest historical season, not a close match: ${top.name} ${top.seasonLabel}.` : ` Played most like ${top.name} ${top.seasonLabel}.`) : ""} Open his game in Game DNA.`}>{pn}</Link>
                    <span className="mt-1 block text-xs text-stone" data-standout-game>{game}</span>
                    <p className="mt-1 font-display text-[15px] leading-tight tracking-wide tabular md:hidden" data-standout-statline-phone>
                      {standoutStatLine(p).map((x, j) => <span key={x.key} className={x.selected ? "text-ink" : "text-stone-light"}>{j > 0 && <span aria-hidden="true" className="px-1 text-stone">·</span>}<span className="whitespace-nowrap">{x.value ?? "—"} {x.label}</span></span>)}
                    </p>
                  </div>
                  <span aria-hidden="true" className="ix-arrow self-center text-stone md:order-last">→</span>
                  <p className="hidden font-display text-base leading-tight tracking-wide tabular md:block" data-standout-statline>
                    {standoutStatLine(p).map((x, j) => (
                      <span key={x.key} className={x.selected ? "text-ink" : "text-stone-light"} data-stat={x.key}>
                        {j > 0 && <span aria-hidden="true" className="px-1 text-stone">·</span>}
                        <span className="whitespace-nowrap">{x.value ?? "—"} {x.label}</span>
                      </span>
                    ))}
                  </p>
                  {/* p.matching counts this season's player games that reached every qualifying number in this line (this one
                      included), not identical lines. Owner, Dec 28: "Only" in orange only where the existing rarity rule
                      for a rare line holds (at most FEATURED_RULE.rareShare of the season's games); otherwise a plain count. */}
                  {(() => {
                    const rare = p.matching / p.pool <= FEATURED_RULE.rareShare;
                    const what = standoutReachedList(p);
                    return (
                      <p className="col-span-3 text-[13px] leading-snug text-stone-light md:col-span-1" data-standout-rarity={rare ? "rare" : "count"}>
                        {rare ? (
                          <><span className="mr-1 font-display text-xl leading-none text-court-orange-bright tabular">{p.matching === 1 ? "Only one" : `Only ${n}`}</span> {p.matching === 1 ? "performance" : "performances"} this season recorded at least {what}.</>
                        ) : (
                          <><span className="mr-1 font-semibold text-ink tabular">{n}</span>{p.matching === 1 ? "performance" : "performances"} this season recorded at least {what}.</>
                        )}
                      </p>
                    );
                  })()}
                  {top ? (
                    <div className="col-span-3 grid min-h-[3.75rem] grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-x-3 overflow-hidden rounded-xl pl-1.5 pr-3 md:col-span-1" style={{ backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${teamColors(top.team)[0]} ${weak ? 14 : 30}%, transparent) 0%, transparent 85%)` }} data-standout-match data-standout-weak={weak ? "true" : undefined}>
                      <span className="photo-fade-edge self-end" data-portrait="small"><PlayerPhoto playerId={top.id} name={top.name} team={top.team} season={top.season} size={64} shape="wide" rounded="lg" decorative fluid bare preferCutout /></span>
                      <p className="min-w-0 py-1.5">
                        <span className={`block text-[10.5px] font-semibold uppercase tracking-[0.08em] ${weak ? "text-stone-light" : "text-court-orange-bright"}`}>{weak ? "No close match \u00b7 closest season" : "Played like"}</span>
                        <span className="block font-display text-base leading-tight text-ink">{top.name}</span>
                        <span className="block text-xs text-stone-light tabular">{top.seasonLabel} · {top.team}</span>
                      </p>
                      {top.resemblance != null && s ? (
                        <span className="flex flex-col items-end text-right" data-standout-pct={top.resemblance}>
                          <span className={`font-display text-2xl uppercase italic leading-none tabular ${weak ? "text-ink-light" : "text-court-orange-bright"}`}>{ordinal(top.resemblance)}</span>
                          <span className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink">percentile</span>
                          <span className={`whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-[0.04em] ${weak ? "text-stone" : "text-court-orange-bright"}`}>{weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[s]}</span>
                        </span>
                      ) : <span />}
                    </div>
                  ) : (
                    <p className="col-span-3 text-[13px] leading-snug text-stone md:col-span-1" data-standout-match-none>{short ? "Not enough data for a historical match." : playedLikeUnavailable(m, settled)}</p>
                  )}
                  <p className="col-span-3 hidden text-xs leading-snug text-ink-light group-has-[#standouts-detail:checked]/so:block md:col-span-5 md:col-start-2" data-standout-reason>{standoutReason(p)}{short ? " Historical matches need at least 20 minutes and 8 shots." : ""}</p>
                </li>
              );
            })}
          </ol>
          <div className="mt-2 flex flex-wrap items-center gap-x-3">
            {standouts.length > STANDOUTS_SHOWN && (
              <label className="inline-flex min-h-11 cursor-pointer select-none items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-court-orange-bright hover:bg-white/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-court-orange" data-standouts-more>
                <input id="standouts-more" type="checkbox" className="sr-only" aria-label={`Show all ${standouts.length} standout performances`} />
                <span className="group-has-[#standouts-more:checked]/so:hidden">Show {standouts.length - STANDOUTS_SHOWN} more</span>
                <span className="hidden group-has-[#standouts-more:checked]/so:inline">Show fewer</span>
                <span aria-hidden="true" className="transition-transform group-has-[#standouts-more:checked]/so:rotate-180">⌄</span>
              </label>
            )}
            <label className="inline-flex min-h-11 cursor-pointer select-none items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-stone-light hover:bg-white/5 hover:text-ink has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-court-orange" data-standouts-detail>
              <input id="standouts-detail" type="checkbox" className="sr-only" aria-label="Show the full stat details for each standout" />
              <span className="group-has-[#standouts-detail:checked]/so:hidden">Show stat details</span>
              <span className="hidden group-has-[#standouts-detail:checked]/so:inline">Hide stat details</span>
            </label>
          </div>
          </>
          )}
          <RuleNote>Final games that day. A performance qualifies with 10 or more points, rebounds or assists, or 5 or more steals or blocks. Each is ranked by how rare it is: how many player games this season, through that day, reached all of its qualifying numbers at once. Fewer is rarer, and no category counts more than another. Ties go to more qualifying categories, then the larger total of those numbers. Featured performances above aren&rsquo;t repeated here; the next-rarest qualifying lines take their places. &ldquo;Played like&rdquo; is the completed NBA season ({SEASON_RANGE}) that this one game looked most like, matched the same way as the featured cards; its percentile is match strength (how similar the game was), not a rating of the performance. It needs at least 20 minutes and 8 shots.</RuleNote>
        </section>
      )}


      {/* Tonight's matchups */}
      {upcoming.length > 0 && (
        <section id="matchups" aria-labelledby="matchups-h" className="mt-12 scroll-mt-20 border-t border-white/[0.06] pt-8">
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
          reload). They show fixed historical examples, so nothing about them depends on the edition's date. */}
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
    <>
    {/* Phones (owner, Dec 28): one compact row per player, the whole row the link into his Player Evolution, so no card
        sits alone in a two-column grid. Same players, order, numbers and links as the cards from 640 px. */}
    <ol className="mt-2 border-t border-white/[0.06] sm:hidden" aria-label={direction === "up" ? "Scoring more" : "Scoring less"} data-trend-rows>
      {rows.map((r) => {
        const n = name(r.playerId);
        const ab = abbrev(r.teamId);
        const sign = direction === "up" ? "+" : "\u2212";
        return (
          <li key={r.playerId} className="border-b border-white/[0.06]">
            <Link href={`/players/${r.playerId}/current`} className="group grid min-h-14 grid-cols-[2.75rem_minmax(0,1fr)_auto_auto] items-center gap-x-3 py-2" aria-label={`${n}, ${ab}: ${r.prior.ppg.toFixed(1)} to ${r.recent.ppg.toFixed(1)} points per game, ${direction === "up" ? "up" : "down"} ${Math.abs(r.delta).toFixed(1)}. Open his Player Evolution.`} data-trend-row>
              <span className="photo-fade-edge self-end" aria-hidden="true"><PlayerPhoto playerId={photoIdFor(r.playerId, n)} name={n} team={ab} teamId={r.teamId} season="current" size={48} rounded="lg" decorative fluid bare preferCutout /></span>
              <span className="min-w-0" aria-hidden="true">
                <span className="block text-[15px] font-semibold leading-tight text-ink [overflow-wrap:anywhere] group-hover:text-court-orange-bright" data-trend-name>{n}</span>
                <span className="mt-0.5 block text-[12.5px] text-stone-light tabular"><TeamLogo abbrev={ab} teamId={r.teamId} size={13} className="mr-1 align-[-2px]" />{ab} · {r.prior.ppg.toFixed(1)} <span className="text-stone">→</span> {r.recent.ppg.toFixed(1)} PPG</span>
              </span>
              <span className={`text-right font-display text-2xl leading-none tabular ${direction === "up" ? "text-court-orange-bright" : "text-stone-light"}`} aria-hidden="true" data-trend-delta>{sign}{Math.abs(r.delta).toFixed(1)}<span className="ml-0.5 font-sans text-[10px] font-semibold tracking-[0.08em] text-stone-light">PPG</span></span>
              <span aria-hidden="true" className="text-lg text-stone">›</span>
            </Link>
          </li>
        );
      })}
    </ol>
    <ol className="relative mt-3 grid auto-cols-[16.5rem] grid-flow-col gap-3 overflow-x-auto px-0.5 pb-2 pt-1 max-sm:hidden xl:auto-cols-auto xl:grid-flow-row xl:grid-cols-5 xl:overflow-visible" tabIndex={0} aria-label={direction === "up" ? "Scoring more" : "Scoring less"}>
      {rows.map((r) => {
        const n = name(r.playerId);
        const ab = abbrev(r.teamId);
        return (
          <li key={r.playerId} className="min-w-0">
            {/* Name on its own line; team and the two averages on one unbroken line under it (spanning under the change
                value); the change value pinned right. The whole card is the link. */}
            <Link
              href={`/players/${r.playerId}/current`}
              className="ix-card group grid h-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-2xl bg-arena-panel/70 p-2.5 pr-3 max-sm:gap-x-2 max-sm:p-2 max-sm:pr-2.5 xl:gap-x-2.5 xl:pr-2.5 2xl:gap-x-3 2xl:pr-3"
              aria-label={`${n}, ${ab}: ${r.recent.ppg.toFixed(1)} points per game in his last ${TREND_RECENT}, was ${r.prior.ppg.toFixed(1)} (${direction === "up" ? "up" : "down"} ${Math.abs(r.delta).toFixed(1)}). Open his current season.`}
              data-trend-card
            >
              {/* Team badge beside the team line (no logo behind the small photo). */}
              <span className="relative row-span-2 w-12 max-sm:w-9 max-sm:self-start xl:w-10 2xl:w-12">
                <PlayerPhoto playerId={photoIdFor(r.playerId, n)} name={n} team={ab} teamId={r.teamId} season="current" size={48} rounded="lg" decorative fluid />
              </span>
              <span className="ix-title line-clamp-2 self-end text-[15px] font-semibold leading-tight text-ink max-sm:col-span-2 max-sm:text-[13.5px] 2xl:text-base" data-trend-name>{n}</span>
              {/* The change with its unit under it, so the name keeps its line. */}
              <span className={`flex flex-col items-end self-end text-right font-display text-lg leading-none tabular max-sm:col-span-2 max-sm:mt-1 max-sm:flex-row max-sm:items-baseline max-sm:gap-1 max-sm:self-start max-sm:text-left 2xl:text-xl ${direction === "up" ? "text-court-orange-bright" : "text-stone-light"}`} aria-hidden="true" data-trend-delta>
                <span><span className="mr-0.5 font-sans text-sm">{direction === "up" ? "↑" : "↓"}</span>{Math.abs(r.delta).toFixed(1)}</span>
                <span className="mt-0.5 font-sans text-[10px] font-semibold tracking-[0.08em] text-stone-light max-sm:mt-0">PPG</span>
              </span>
              <span className="col-span-2 min-w-0 self-start whitespace-nowrap text-xs text-stone tabular max-sm:col-span-3 max-sm:mt-1 max-sm:whitespace-normal max-sm:text-[11px] max-sm:leading-snug [@media(max-width:22.4em)]:whitespace-nowrap xl:whitespace-normal xl:text-[11.5px] 2xl:text-xs" aria-hidden="true" data-trend-sub>
                <TeamLogo abbrev={ab} teamId={r.teamId} size={14} className="mr-1 align-[-2px]" />{ab} · <span className="whitespace-nowrap">{r.recent.ppg.toFixed(1)} PPG,</span> <span className="whitespace-nowrap">was {r.prior.ppg.toFixed(1)}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
    </>
  );
}


const lastName = surname;

/** Steals and blocks join the stat line when they helped the line reach a Standout threshold (as in Standouts). */
function extraStats(story: FeaturedStory) {
  return (story.standout?.reached ?? []).filter((r) => r.key === "stl" || r.key === "blk").map((r) => ({ key: r.key, value: r.value, label: r.key === "stl" ? "STL" : "BLK" }));
}

function chartSeries(s: AssembledSeason, story: FeaturedStory) {
  return story.series.map((g) => ({ ...g, opp: g.oppTeamId && s.teams.get(g.oppTeamId) ? teamView(s.teams, g.oppTeamId).name : null }));
}

/**
 * One action group for every story (owner, Dec 15): Game DNA is the one orange action; This season and Career are quiet
 * buttons of the same height; "Why featured?" is a disclosure (chevron, no box), so links and expanders look different.
 * Inside it: Game Score, its definition and points over his average (context only).
 */
function StoryActions({ story, sp, playerName, className = "" }: { story: FeaturedStory; sp: FeaturedStory["performance"]; playerName: string; className?: string }) {
  const hist = historicalLink(sp.line.playerId, playerName);
  return (
    <div className={`ix-above min-w-0 ${className}`} data-featured-actions>
      {/* Phones: one row from 380px (Game DNA, then two equal quiet buttons); narrower, Game DNA takes its own row. */}
      <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] sm:flex sm:flex-wrap sm:items-center" data-featured-secondary>
        <Link href={`/game/${sp.game.id}?player=${sp.line.playerId}`} className="story-cta btn btn-primary col-span-2 inline-flex min-h-11 items-center px-4 text-sm min-[380px]:col-span-1 sm:px-5" data-featured-primary>Game DNA <span aria-hidden="true" className="hidden sm:inline"><span className="ix-arrow">→</span></span></Link>
        <Link href={`/players/${sp.line.playerId}/current?game=${sp.line.gameId}`} className={`btn-quiet ${hist.status === "linked" ? "" : "col-span-2"}`} data-featured-season>This season</Link>
        {hist.status === "linked" && <Link href={`/career/${hist.courtDnaId}?season=${SEASON_MAX + 1}`} className="btn-quiet" data-featured-career>Career</Link>}
      </div>
      {/* "What made this special?" (owner, Dec 15): the reason as two or three short figures. The exact Game Score, the
          rules and the sample sit one level further down ("How we rate performances"). The scoring jump is labelled as
          context: it never decides what is featured. */}
      <details className="group/why mt-2 max-w-xl" data-featured-details>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-lg bg-white/[0.04] px-3 text-sm font-semibold text-ink ring-1 ring-white/10 transition-colors hover:bg-white/[0.07] [&::-webkit-details-marker]:hidden" data-featured-special>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-court-orange-bright" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" /></svg>
          <span className="flex-1">What made this special?</span>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-stone-light transition-transform group-open/why:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </summary>
        <div className="px-1 pb-1 pt-3">
          {/* Owner, Dec 16: the figures follow the rule that chose this card (best of the night / top of the season / rare
              line plus rating); points above his average is context, never the reason. One plain sentence on Game Score;
              the exact numbers and rules one level further down. */}
          <dl className="grid grid-cols-2 gap-x-5 gap-y-3" data-featured-insights data-featured-kind-insights={story.kind}>
            {featuredInsights(story).map((x) => <Insight key={x.kind} figure={x.figure} label={x.label} kind={x.kind} />)}
          </dl>
          {featuredReasonLine(story) && <p className="mt-2.5 text-[13px] leading-snug text-ink-light" data-featured-reason>{featuredReasonLine(story)}</p>}
          <p className="mt-2 text-xs leading-relaxed text-stone-light" data-featured-plain>{GAME_SCORE_PLAIN}</p>
          <details className="group/how mt-2 border-t border-white/10 pt-1 text-xs leading-relaxed text-stone-light" data-featured-method>
            <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 font-semibold text-stone-light hover:text-ink [&::-webkit-details-marker]:hidden">
              Exact rules and numbers
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 transition-transform group-open/how:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
            </summary>
            <p className="text-ink-light">{featuredWhy(story)}</p>
            <p className="mt-1.5">Game Score adds points, rebounds, assists, steals and blocks, and subtracts missed shots, missed free throws, turnovers and fouls. A performance is featured when its Game Score is higher than {FEATURED_RULE.exceptionalPercentile}% of the season&rsquo;s player games, or higher than {FEATURED_RULE.strongPercentile}% with a stat line that {FEATURED_RULE.rareShare * 100}% of player games or fewer reached; up to {FEATURED_RULE.maxCards} a night. Any slot left goes to a rare rebounding, playmaking, defensive (steals plus blocks) or efficient-scoring line (points over par) that {FEATURED_RULE.skillShare * 100}% of player games or fewer reached. If none qualifies, the night&rsquo;s highest Game Score is featured.</p>
            {story.delta != null && story.delta > 0 && story.baseline.values.pts != null && (
              <p className="mt-1.5" data-featured-delta>Compared with his usual scoring: +{story.delta.toFixed(1)} points over his {story.baseline.values.pts.toFixed(1)}-point average from {story.baseline.games} earlier games. It&rsquo;s extra context, not a featuring requirement.</p>
            )}
          </details>
        </div>
      </details>
    </div>
  );
}

/** The takeaway with its rarity number set apart ("Only 18", "Only one", "The highest-rated"): same words, stronger emphasis. */
function RarityText({ text }: { text: string }) {
  const m = text.match(/^(Only (?:one|[\d,]+)|The only|The highest-rated)/);
  if (!m) return <>{text}</>;
  return <><span className="font-display text-[1.2em] leading-none tracking-wide text-court-orange-bright tabular" data-rarity-figure>{m[1]}</span>{text.slice(m[1].length)}</>;
}

/** One figure in "What made this special?": the number large, what it measures under it. */
function Insight({ figure, label, kind }: { figure: string; label: string; kind: "pick" | "rarity" | "rating" | "context" }) {
  return (
    <div className="min-w-0" data-insight={kind}>
      <dt className={`font-display text-2xl uppercase italic leading-none tabular ${kind === "context" ? "text-ink" : "text-court-orange-bright"}`}>{figure}</dt>
      <dd className="mt-1 text-xs leading-snug text-stone-light">{label}</dd>
    </div>
  );
}

/** Full name and result under the headline (the stat line carries the box score, so nothing is said twice). */
function Byline({ sp, name }: { sp: FeaturedStory["performance"]; name: string }) {
  const r = resultPhrase(sp.game, sp.line.teamId);
  return <p className="mt-2 text-sm text-ink-light" data-featured-byline><span className="font-semibold text-ink">{name}</span><span aria-hidden="true" className="mx-1.5 text-stone">·</span>{r.charAt(0).toUpperCase() + r.slice(1)}</p>;
}

/**
 * The lead story: the approved editorial treatment (portrait stage, headline, his season chart beside it on wide
 * screens, the full historical comparison beneath), restored from the Dec 14 design (owner, Dec 15). The takeaway is the
 * plain-language one; Game Score is inside "Why featured?".
 */
async function LeadStory({ s, story, storyDate, settled, name }: { s: AssembledSeason; story: FeaturedStory; storyDate: string; settled: boolean; name: (id: string) => string }) {
  const sp = story.performance;
  const spName = name(sp.line.playerId);
  const spTeam = teamView(s.teams, sp.line.teamId);
  const spOpp = teamView(s.teams, sp.line.oppTeamId);
  const match = await liveGameMatch(s, sp.line).catch(() => null);
  const extra = extraStats(story);
  return (
          <article id="featured-1" aria-labelledby="story-h-0" className="story relative isolate scroll-mt-24" style={{ ["--team" as string]: teamColors(spTeam.abbrev)[0] }} data-story data-featured-lead data-featured-kind={story.kind}>
            <div className="grid xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <div className="order-1 flex min-w-0 flex-col">
              <div
                className="story-main relative grid grid-cols-[7.5rem_minmax(0,1fr)] min-[400px]:grid-cols-[8.5rem_minmax(0,1fr)] sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]"
              >
                {/* The team-colour wash runs past the story's lower edge and fades out, so the comparison below continues it. */}
                <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[calc(100%+7rem)] [mask-image:linear-gradient(to_bottom,#000_55%,transparent)]" style={{ background: "linear-gradient(90deg, color-mix(in srgb, var(--team) 42%, transparent) 0%, color-mix(in srgb, var(--team) 14%, transparent) 50%, transparent 85%)" }} data-team-wash />
                {/* Phones (approved framing): the headshot at the column's width, its lower edge faded into the card, badge in
                    the stat line. Wider screens (owner, Dec 8 2026, approved ESPN-style mockups): the column is a stage -- a
                    team-colour wash and diagonal stripe, a large clear logo in the upper left, and the headshot drawn 1.32x the
                    column's width (head higher, never taller than the column), standing on the card's edge and shifted 16% of the
                    column toward the text so the logo stays in open space. */}
                <div className="story-photo relative flex min-h-[10rem] items-end overflow-hidden [mask-image:linear-gradient(to_bottom,#000_72%,transparent)] max-sm:[mask-image:linear-gradient(to_bottom,#000_70%,transparent),linear-gradient(to_right,#000_72%,transparent)] max-sm:[mask-composite:intersect] sm:row-span-2 sm:min-h-[20rem] sm:justify-start sm:pt-5 sm:[container-type:size] sm:[mask-image:linear-gradient(to_bottom,#000_80%,transparent),linear-gradient(to_right,#000_88%,transparent)] sm:[mask-composite:intersect] sm:[-webkit-mask-composite:source-in]">
                  <span aria-hidden="true" className="portrait-stage pointer-events-none absolute inset-0" style={{ background: `linear-gradient(115deg, transparent 54%, color-mix(in srgb, ${teamColors(spTeam.abbrev)[1]} 22%, transparent) 54%, color-mix(in srgb, ${teamColors(spTeam.abbrev)[1]} 22%, transparent) 61%, transparent 61%), linear-gradient(90deg, color-mix(in srgb, ${teamColors(spTeam.abbrev)[0]} 55%, transparent) 0%, transparent 70%)` }} data-portrait-stage="" />
                  <TeamWatermark teamId={spTeam.id} abbrev={spTeam.abbrev} className="left-[3%] top-[5%] aspect-square w-[50%]" />
                  <div className="absolute bottom-0 left-0 z-10 aspect-[1040/760] w-[150%] -translate-x-[18%] sm:left-1/2 sm:w-[min(132%,calc((100cqh-0.5rem)*1040/760))] sm:translate-x-[calc(-50%+16cqi)]" data-story-scale="1.32">
                    <PlayerPhoto playerId={photoIdFor(sp.line.playerId, spName)} name={spName} team={spTeam.abbrev} size={400} shape="wide" rounded="lg" priority bare fill /></div>
                </div>
                <div className="min-w-0 self-center py-4 pl-1 pr-4 sm:self-end sm:pb-0 sm:pl-4 sm:pr-6 sm:pt-9">
                  <h3 id="story-h-0" className="name-fit-box masthead font-display text-[2.1rem] leading-[0.9] text-ink min-[400px]:text-[2.4rem] sm:text-6xl" data-featured-name>
                    {/* Fits its line: a long surname (Antetokounmpo, Porziņģis) scales down rather than overflowing. */}
                    <FitName name={lastName(spName)} fitText={`${lastName(spName)} ${featuredHeadline(story).verb} ${featuredHeadline(story).value}`}>
                      <Link href={`/players/${sp.line.playerId}/current?game=${sp.line.gameId}`} className="ix-above transition-colors duration-150 hover:text-court-orange-bright">{lastName(spName)}</Link> {featuredHeadline(story).verb}{" "}
                      <span className="text-court-orange-bright tabular">{featuredHeadline(story).value}</span>
                    </FitName>
                  </h3>
                  <Byline sp={sp} name={spName} />
                  <StatLine sp={sp} extra={extra} team={spTeam} opp={spOpp} storyDate={storyDate} />
                  {/* A fallback pick is "best of the night", which the intro above already says: no tag repeating it. */}
                  {story.kind !== "fallback" && <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-court-orange-bright sm:text-xs" data-featured-reason-tag>{featuredReasonTag(story)}</p>}
                  {featuredTakeaway(story) && <p className={`max-w-md text-[14px] leading-snug text-ink-light sm:text-[15px] sm:leading-relaxed ${story.kind === "fallback" ? "mt-3" : "mt-1"}`} data-featured-why><RarityText text={featuredTakeaway(story)} /></p>}
                </div>
                <StoryActions story={story} sp={sp} playerName={spName} className="col-span-2 px-4 pb-2 sm:col-span-1 sm:col-start-2 sm:self-start sm:pb-9 sm:pl-4 sm:pr-6 sm:pt-5" />
                {/* This performance region (portrait, headline, text) opens the exact game in Game DNA with his line
                    marked. The chart and the historical matches are outside it; the buttons and his name sit above it. */}
                <Link href={`/game/${sp.game.id}?player=${sp.line.playerId}`} className="ix-hit" aria-label={`Open ${spName}'s ${sp.line.pts}-point game in Game DNA`} tabIndex={-1} data-story-hit />
              </div>
              </div>
              {/* The historical match sits under the headline on phones and runs the full width under the story on desktop. */}
              {match && (match.status === "ok" || match.status === "nearest") ? (
                <div className="order-2 min-w-0 xl:order-3 xl:col-span-2"><PlayedLike allowNearest view={match} gameId={sp.game.id} playerNbaId={sp.line.playerId} playerName={spName} /></div>
              ) : (
                <p className="order-2 px-5 py-4 text-sm text-stone sm:px-8 xl:order-3 xl:col-span-2" data-played-like>Played like: <span className="text-ink-light">{playedLikeUnavailable(match, settled)}</span></p>
              )}
              <div className="order-3 min-w-0 px-5 pb-5 pt-2 sm:px-8 xl:order-2 xl:border-l xl:border-white/5 xl:py-7" data-story-chart>
                <p className="text-sm font-semibold text-ink">Points, game by game</p>
                <p className="text-xs text-stone">{seasonText(s.season)} season so far</p>
                <div className="mt-3 max-w-2xl xl:max-w-none">
                  <PointsSeries series={chartSeries(s, story)} average={story.baseline.values.pts ?? null} playerName={spName} />
                </div>
              </div>
            </div>
          </article>
  );
}

function StatLine({ sp, extra, team, opp, storyDate, small = false }: { sp: FeaturedStory["performance"]; extra: ReturnType<typeof extraStats>; team: ReturnType<typeof teamView>; opp: ReturnType<typeof teamView>; storyDate: string; small?: boolean }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 font-display leading-none tracking-wide text-ink tabular ${small ? "mt-2 text-base sm:text-lg" : "mt-3 text-lg sm:text-xl"}`} data-statline>
      {/* One unbreakable group, and the matchup on its own line on phones: the line count can't change when the display font arrives. */}
      <span className="inline-flex items-center gap-x-2 whitespace-nowrap">
        <span>{sp.line.pts} PTS</span>
        {sp.line.reb != null && <><span aria-hidden="true" className="text-stone">·</span><span>{sp.line.reb} REB</span></>}
        {sp.line.ast != null && <><span aria-hidden="true" className="text-stone">·</span><span>{sp.line.ast} AST</span></>}
        {extra.map((x) => <span key={x.key} className="contents"><span aria-hidden="true" className="text-stone">·</span><span>{x.value} {x.label}</span></span>)}
      </span>
      <span className={`inline-flex w-full items-center gap-1.5 font-sans font-medium tracking-normal text-stone-light ${small ? "text-xs" : "text-xs sm:ml-1 sm:w-auto sm:text-sm"}`}><TeamLogo abbrev={team.abbrev} teamId={team.id} size={small ? 16 : 20} /><span className="whitespace-nowrap">{team.abbrev} {sp.line.home ? "vs" : "at"} {opp.abbrev}</span><span aria-hidden="true" className="text-stone">·</span><span className="whitespace-nowrap font-normal text-stone" data-story-date>{formatLeagueDate(storyDate, { weekday: true })}</span></span>
    </p>
  );
}

/**
 * A supporting story: the lead story at a smaller scale (owner, Dec 15). Portrait stage with the team logo behind him,
 * the "<surname> scores N" headline, stat line, takeaway, Game DNA; then his season chart and the closest historical
 * season side by side. On phones the chart starts collapsed so the three stories stay one cohesive section.
 */
async function SupportingStory({ s, story, index, storyDate, settled, wide, name }: { s: AssembledSeason; story: FeaturedStory; index: number; storyDate: string; settled: boolean; wide: boolean; name: (id: string) => string }) {
  const sp = story.performance;
  const spName = name(sp.line.playerId);
  const spTeam = teamView(s.teams, sp.line.teamId);
  const spOpp = teamView(s.teams, sp.line.oppTeamId);
  const match = await liveGameMatch(s, sp.line).catch(() => null);
  const [c1, c2] = teamColors(spTeam.abbrev);
  const gameHref = `/game/${sp.game.id}?player=${sp.line.playerId}`;
  const chart = (
    <>
      <p className="text-xs text-stone">{seasonText(s.season)} season so far</p>
      <div className="mt-2"><PointsSeries series={chartSeries(s, story)} average={story.baseline.values.pts ?? null} playerName={spName} /></div>
    </>
  );
  return (
    <article id={`featured-${index + 1}`} aria-labelledby={`story-h-${index}`} className={`story relative isolate flex min-w-0 scroll-mt-24 flex-col ${wide ? "" : "lg:row-span-2 lg:grid lg:grid-rows-subgrid"}`} style={{ ["--team" as string]: c1 }} data-story data-featured-supporting-story data-featured-kind={story.kind}>
      {/* sm:grid-rows-[1fr_auto]: the actions sit on the story's lower edge, so side-by-side stories (same height through
          the subgrid) keep their buttons on one line whatever the length of their text. */}
      <div className={`story-main relative grid grid-cols-[6.5rem_minmax(0,1fr)] min-[400px]:grid-cols-[8rem_minmax(0,1fr)] sm:grid-cols-[12rem_minmax(0,1fr)] sm:grid-rows-[1fr_auto] ${wide ? "lg:grid-cols-[16rem_minmax(0,1fr)]" : ""}`}>
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[calc(100%+6rem)] [mask-image:linear-gradient(to_bottom,#000_55%,transparent)]" style={{ background: "linear-gradient(90deg, color-mix(in srgb, var(--team) 42%, transparent) 0%, color-mix(in srgb, var(--team) 14%, transparent) 50%, transparent 85%)" }} data-team-wash />
        <div className="relative min-h-[8.5rem] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_72%,transparent)] sm:row-span-2 sm:min-h-[14rem] sm:[mask-image:linear-gradient(to_bottom,#000_80%,transparent)] [&_[data-photo-player]>div]:!rounded-b-none" data-featured-photo>
          <span aria-hidden="true" className="portrait-stage pointer-events-none absolute inset-0 hidden sm:block" style={{ background: `linear-gradient(115deg, transparent 54%, color-mix(in srgb, ${c2} 22%, transparent) 54%, color-mix(in srgb, ${c2} 22%, transparent) 61%, transparent 61%), linear-gradient(90deg, color-mix(in srgb, ${c1} 55%, transparent) 0%, transparent 70%)` }} />
          <TeamWatermark teamId={spTeam.id} abbrev={spTeam.abbrev} className="left-[4%] top-[6%] aspect-square w-[58%]" />
          <div className="absolute inset-x-0 bottom-0 z-10 aspect-[1040/760] w-[150%] -translate-x-[18%]">
            <PlayerPhoto playerId={photoIdFor(sp.line.playerId, spName)} name={spName} team={spTeam.abbrev} size={260} shape="wide" rounded="lg" bare fill />
          </div>
        </div>
        {/* Headline block, then the actions: beside the portrait from 640px, full width under it on phones. */}
        <div className="min-w-0 self-center pb-2 pl-1 pr-4 pt-3 sm:self-end sm:pb-0 sm:pl-2 sm:pr-6 sm:pt-7">
          <h3 id={`story-h-${index}`} className="name-fit-box masthead font-display text-[1.9rem] leading-[0.9] text-ink sm:text-[2.6rem]" data-featured-name>
            <FitName name={lastName(spName)} fitText={`${lastName(spName)} ${featuredHeadline(story).verb} ${featuredHeadline(story).value}`}>
              <Link href={`/players/${sp.line.playerId}/current?game=${sp.line.gameId}`} className="ix-above transition-colors duration-150 hover:text-court-orange-bright">{lastName(spName)}</Link> {featuredHeadline(story).verb}{" "}
              <span className="text-court-orange-bright tabular">{featuredHeadline(story).value}</span>
            </FitName>
          </h3>
          <Byline sp={sp} name={spName} />
          <StatLine sp={sp} extra={extraStats(story)} team={spTeam} opp={spOpp} storyDate={storyDate} small />
          {story.kind !== "fallback" && <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-court-orange-bright" data-featured-reason-tag>{featuredReasonTag(story)}</p>}
          {featuredTakeaway(story) && <p className={`max-w-md text-[13px] leading-snug text-ink-light sm:text-sm ${story.kind === "fallback" ? "mt-2" : "mt-1"}`} data-featured-why><RarityText text={featuredTakeaway(story)} /></p>}
        </div>
        <StoryActions story={story} sp={sp} playerName={spName} className="col-span-2 px-4 pb-3 sm:col-span-1 sm:col-start-2 sm:self-end sm:pb-4 sm:pl-2 sm:pr-6 sm:pt-4" />
        <Link href={gameHref} className="ix-hit" aria-label={`Open ${spName}'s ${sp.line.pts}-point game in Game DNA`} tabIndex={-1} data-story-hit />
      </div>
      {/* Chart and closest season side by side when there is room for a readable chart; in the three-story spread each
          story is half the width, so from 1024px the match comes first and the chart sits under it at a readable size. */}
      <div className={`grid flex-1 gap-3 px-4 pb-4 pt-2 sm:gap-5 sm:px-6 sm:pb-5 md:grid-cols-2 md:gap-8 ${wide ? "" : "lg:grid-cols-1 lg:gap-5"}`}>
        {match && (match.status === "ok" || match.status === "nearest") ? (
          <PlayedLikeStrip view={match} gameId={sp.game.id} playerNbaId={sp.line.playerId} playerName={spName} />
        ) : (
          <p className="text-sm text-stone" data-played-like>Played like: <span className="text-ink-light">{playedLikeUnavailable(match, settled)}</span></p>
        )}
        <div className={`min-w-0 md:order-first ${wide ? "" : "lg:order-none lg:max-w-[34rem]"}`} data-story-chart>
          {/* Phones: the chart starts collapsed (as before for the second and third stories). */}
          <div className="hidden sm:block">
            <p className="text-sm font-semibold text-ink">Points, game by game</p>
            {chart}
          </div>
          <details className="sm:hidden" data-story-chart-toggle>
            <summary className="disclosure-toggle w-full justify-between text-sm text-ink">Points, game by game</summary>
            {chart}
          </details>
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

