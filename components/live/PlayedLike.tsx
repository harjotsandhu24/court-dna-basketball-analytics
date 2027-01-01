"use client";

import Link from "@/components/AppLink";
import { SEASON_MIN, seasonLabel } from "@/lib/config";
import { useState } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import type { MatchCard, MatchView } from "@/lib/gameMatch/live";
import type { MatchPoint } from "@/lib/gameMatch/model";
import { alikeHeading, closenessSentence, FAIR_MIN, LOW_HEADLINE, lowRarity, lowStory, RARITY_SOURCE, QUALITY_MIN, matchStrength, NOT_CLOSE_HEADING, NOT_CLOSE_SHORT, ordinal, sameRoundedNote, STRENGTH_LABEL } from "@/lib/gameMatch/strength";
import FitName from "@/components/FitName";
import WhyThisMatch from "./WhyThisMatch";
import { teamColors } from "@/lib/teamColors";
import { surname } from "@/lib/names";

const RANK_LABEL = ["#1", "#2", "#3"];
const lastOf = surname;

export { ordinal } from "@/lib/gameMatch/strength";

/** One plain sentence for a percentile (wording fixed by the calibration: share of reference games that were farther). */
export function resemblanceMeaning(p: number): string {
  if (p >= 95) return "Unusually close compared with our reference games.";
  if (p >= 85) return "Closer than most of our reference games.";
  if (p >= FAIR_MIN) return "Closer than about three in four of our reference games.";
  if (p >= QUALITY_MIN) return "Closer than about half of our reference games.";
  return "The closest available, but below our bar for a strong match.";
}

/**
 * Match strength: the computed percentile (owner, Dec 8: shown on every match), with its plain label ("Close match").
 * What the number means is said once in words on the featured match and in "How the match works". A match without a
 * computed value says so; nothing is ever filled in.
 */
function Resemblance({ value, size = "lg", weak = false }: { value: number | null; size?: "lg" | "sm"; weak?: boolean }) {
  if (value == null)
    return <span className="shrink-0 text-right text-[11px] leading-tight text-stone" data-match-resemblance="na" aria-label="Match strength not available for this match">No percentile</span>;
  const s = matchStrength(value)!;
  // A nearest season past the quality bound is never given a strength word ("Looser match" etc.): it is not a match.
  const word = weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[s];
  const label = `Match strength: ${ordinal(value)} percentile, ${word.toLowerCase()}`;
  return size === "lg" ? (
    <span className="flex w-[6.75rem] shrink-0 flex-col items-center justify-center rounded-2xl border border-court-orange/50 bg-court-orange/10 px-2 py-2 text-center" data-match-resemblance={value} data-match-strength={s} aria-label={label}>
      <span className="mb-1 text-[9.5px] font-semibold uppercase leading-tight tracking-[0.06em] text-stone" data-match-strength-label>Match strength</span>
      <span className="font-display text-3xl leading-none text-ink tabular">{ordinal(value)}</span>
      <span className="mt-0.5 text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-stone-light">percentile</span>
      <span className="mt-1 text-[10px] font-semibold uppercase leading-tight tracking-[0.06em] text-court-orange-bright">{word}</span>
    </span>
  ) : (
    <span className="shrink-0 text-right" data-match-resemblance={value} data-match-strength={s} aria-label={label}>
      <span className="block whitespace-nowrap text-[15px] font-semibold leading-none text-ink tabular">{ordinal(value)}</span>
      <span className="block whitespace-nowrap text-[9.5px] font-semibold uppercase leading-tight tracking-[0.06em] text-stone">percentile</span>
      <span className="block whitespace-nowrap text-[10px] font-semibold leading-tight text-stone-light">{word}</span>
    </span>
  );
}

/**
 * The card's one-line summary (the full comparison page has every value): explainable matches name their two best
 * similarities in one sentence; overall-profile matches say so plainly. Pure, so the copy can be tested.
 */
export function resemblanceSentence(m: Pick<MatchCard, "similarities"> & { why?: MatchCard["why"] }, weak = false): string {
  // gsr-8: the card line is the first half of "Why this match?" (shared tendencies, else the closest measures).
  if (m.why) return m.why.alike;
  const nouns = (m.similarities ?? []).slice(0, 2).map((p) => p.text.replace(/^Similar /, ""));
  if (!nouns.length) return weak ? "No single stat lines up closely." : "Close across the board, with no single stat standing out.";
  return `Similar ${nouns.join(" and ")}.`;
}

/** One sentence on the resemblance, then the single biggest difference. Values are in a tooltip / screen-reader text. */
function WhyList({ m, gameWho, weak = false }: { m: MatchCard; gameWho: string; rank: number; weak?: boolean }) {
  const diff = (m.differences ?? [])[0];
  const differ = m.why?.differ ?? (diff ? `${diff.text}.` : null);
  const seasonWho = `${lastOf(m.name)} ${m.seasonLabel}`;
  const values = (p: MatchPoint) => `${gameWho}: ${p.game}. ${seasonWho}: ${p.season}.`;
  const sims = (m.similarities ?? []).slice(0, 2);
  return (
    <div className="mt-3 space-y-3" data-match-why>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8fd6b4]">{alikeHeading(m.resemblance, weak)}</p>
        <p className="mt-1 text-[15px] leading-snug text-ink-light sm:text-base" data-match-sentence={sims.length ? "similar" : "overall"} title={sims.map(values).join(" ") || undefined}>
          {resemblanceSentence(m, weak)}
          {sims.length > 0 && <span className="sr-only"> ({sims.map(values).join(" ")})</span>}
        </p>
        {/* Owner, Dec 30: the full percentile explanation lives in "Why this match?", not on every card. */}
      </div>
      {diff && differ && (
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#f0a6a6]">Where they differ</p>
          <p className="mt-1 text-[15px] leading-snug text-ink-light sm:text-base" data-match-different={diff.feature} title={values(diff)}>
            {differ}<span className="sr-only"> ({values(diff)})</span>
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * "His game played most like": the closest historical player-seasons to this one game (up to three, all inside the
 * model's quality bound), each with its Style Resemblance. On DNA Daily the closest is featured with what was alike
 * and what was different, and a button opens the full game-to-season comparison in Game DNA; the photo-and-name
 * header opens that historical season; #2 and #3 open their own seasons. In Game DNA's compact view the three are
 * buttons that switch the comparison shown below. Nothing is shown when no season qualifies.
 */
export default function PlayedLike({ view, gameId, playerNbaId, playerName, compact = false, initialPick = 0, onPick, detailLink = true, allowNearest = false }: { view: MatchView; gameId: string; playerNbaId: string; playerName?: string; compact?: boolean; initialPick?: number; onPick?: (i: number) => void; detailLink?: boolean; allowNearest?: boolean }) {
  const [pickState, setPickState] = useState<number | null>(null);
  const pick = compact ? pickState ?? initialPick : 0;
  const setPick = (i: number) => {
    setPickState(i);
    onPick?.(i);
  };
  // Game DNA (allowNearest) also shows the nearest season when none qualifies, plainly marked as not a close match.
  const weak = view.status === "nearest";
  if (!(view.status === "ok" || (weak && allowNearest)) || view.matches.length === 0) return null;
  const m = view.matches[Math.min(pick, view.matches.length - 1)];
  const detailHref = `/game/${gameId}?player=${playerNbaId}&match=${m.id}_${m.season}#played-like`;
  // Owner, Dec 30: other seasons appear only when genuinely tied with the closest one; say so when none is.
  const fewer = weak ? null : view.matches.length < 3 ? (view.matches.length === 1 ? "No other season is close enough to call a tie; the next closest is under \u201cWhy this match?\u201d." : "No third season is tied with these.") : null;
  const explainable = (m.similarities ?? []).length > 0;

  const primary = (
    <div key={`${m.id}_${m.season}`} className="arrive min-w-0 rounded-2xl bg-arena-bg/60 p-3 sm:p-4" data-match-primary data-match-weak={weak ? "true" : undefined} data-match-distance={m.distance}>
      {/* Photo, name, team and season: one link to that historical season */}
      <Link href={`/player/${m.id}/${m.season}`} className="ix-card group -m-1.5 grid min-w-0 grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl p-1.5 min-[360px]:grid-cols-[5rem_minmax(0,1fr)_auto] sm:flex sm:gap-4" aria-label={`${m.name}, ${m.seasonLabel} ${m.team}: ${RANK_LABEL[pick] ?? `#${pick + 1}`} closest to this game${m.resemblance != null ? `, ${ordinal(m.resemblance)} percentile, ${(weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[matchStrength(m.resemblance)!]).toLowerCase()}` : ""}. Open his ${m.seasonLabel} season.`} data-match-season-link>
        {/* Phones (Dec 30 final review): a grid, so the season and team run under the name and the percentile on one line
            instead of breaking after the dot in the narrow name column; the portrait keeps its size. From 640px the
            approved row layout. */}
        <span className={`${compact ? "row-span-2" : "row-span-3"} w-16 shrink-0 min-[360px]:w-20 sm:w-24`}><PlayerPhoto playerId={m.id} name={m.name} team={m.team} season={m.season} size={96} rounded="lg" decorative fluid /></span>
        <span className="contents sm:block sm:min-w-0 sm:flex-1">
          <span className={`${compact ? "sr-only" : "col-start-2 block"} text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-light`} data-match-kind={explainable ? "explainable" : "overall"} data-match-rank={pick + 1}>{`${RANK_LABEL[pick] ?? `#${pick + 1}`} of ${view.pool.toLocaleString("en-US")} seasons${pick === 0 && !explainable ? " (overall)" : ""}`}</span>
          <span className="name-fit-box ix-title masthead col-start-2 block min-w-0 font-display text-[1.375rem] leading-none text-ink sm:text-3xl" data-match-name><FitName name={m.name} /></span>
          <span className="col-span-2 col-start-2 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 whitespace-nowrap text-sm text-ink-light" data-match-season-row>
            <TeamLogo abbrev={m.team} season={m.season} size={18} />
            <span className="tabular" data-match-season>{m.seasonLabel}</span>
            <span className="text-stone">·</span>
            <span>{m.team}</span>
            <span aria-hidden="true" className="ix-arrow ml-1 hidden text-xs text-stone min-[360px]:inline">→</span>
          </span>
        </span>
        {/* Phones: the same broadcast percentile as the featured match and Standouts (owner, Dec 16 audit, finding 5);
            from 640px the approved boxed version. */}
        <span className={`col-start-3 row-start-1 ${compact ? "" : "row-span-2"} shrink-0 sm:hidden`} data-match-graphic-phone><PercentileGraphic value={m.resemblance} weak={weak} scale="story" /></span>
        <span className="hidden sm:flex"><Resemblance value={m.resemblance} weak={weak} /></span>
      </Link>
      <WhyList m={m} gameWho={playerName ? `${lastOf(playerName)}, this game` : "This game"} rank={pick} weak={weak} />
      {detailLink && (
        <Link href={detailHref} className="btn btn-secondary ix-cta mt-5 inline-flex min-h-11 w-full items-center justify-center px-5 text-sm font-semibold sm:w-auto" aria-label={`Explore the full comparison: ${playerName ? `${lastOf(playerName)}\u2019s game` : "this game"} against ${m.name}\u2019s ${m.seasonLabel} season`} data-match-detail-link>
          Explore full comparison <span aria-hidden="true" className="ix-arrow ml-1.5">→</span>
        </Link>
      )}
    </div>
  );

  if (compact) {
    return (
      <div data-played-like>
        {weak && <NoPastMatch m={m} scale="game" playerName={playerName} />}
        {/* Says "most like" only while the closest match is the one shown; #2 and #3 are named as the selected match, with
            their rank, so the heading never implies a lower-ranked pick is the closest (ChatGPT Work, Dec 2026). */}
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright" aria-live="polite" data-match-heading={pick + 1}>
          {weak ? NOT_CLOSE_HEADING : pick === 0 ? "His game played most like" : `Selected historical match · #${pick + 1} closest`}
        </p>
        <div className="mt-3 grid gap-3">
          {primary}
          {view.matches.length > 1 && (
            <div className={`grid min-w-0 gap-2 grid-cols-1 ${view.matches.length === 3 ? "lg:grid-cols-3" : "sm:grid-cols-2"}`} role="group" aria-label="Closest matches: pick one to compare below">
              {view.matches.map((x, i) => (
                <button
                  key={`${x.id}_${x.season}`}
                  type="button"
                  aria-pressed={i === pick}
                  onClick={() => setPick(i)}
                  className={`group flex min-h-12 min-w-0 items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${i === pick ? "border-court-orange bg-court-orange/15" : "border-line bg-arena-bg/40 [@media(hover:hover)]:hover:border-line-strong [@media(hover:hover)]:hover:bg-arena-panel-strong"}`}
                  data-match-option={i}
                >
                  <span className="w-9 shrink-0"><PlayerPhoto playerId={x.id} name={x.name} team={x.team} season={x.season} size={36} rounded="lg" decorative /></span>
                  <span className="min-w-0 flex-1">
                    {/* Names wrap (up to two lines) rather than truncate to "Sam ..." in a narrow card. */}
                    <span className={`line-clamp-2 block text-[13px] font-semibold leading-tight [overflow-wrap:anywhere] ${i === pick ? "text-ink" : "text-ink-light group-hover:text-ink"}`}>{x.name}</span>
                    <span className="flex flex-wrap items-center gap-x-1 text-[11px] leading-tight text-stone tabular"><span className="whitespace-nowrap">{RANK_LABEL[i]} ·</span><span className="inline-flex items-center gap-0.5 whitespace-nowrap"><TeamLogo abbrev={x.team} season={x.season} size={13} />{x.seasonLabel}</span></span>
                  </span>
                  <Resemblance value={x.resemblance} size="sm" />
                </button>
              ))}
            </div>
          )}
          {!weak && sameRoundedNote(view.matches) && <p className="text-xs text-stone" data-match-same-rounded>{sameRoundedNote(view.matches)}</p>}
          {fewer && <p className="text-xs text-stone" data-match-fewer>{fewer}</p>}
        </div>
      </div>
    );
  }

  // DNA Daily match reveal (owner, Dec 15, approved design): the closest season spans the width on its own team-colour
  // band (portrait over his historical logo, headline-size name, season and team), with a broadcast-style percentile;
  // what was alike and the biggest difference sit underneath; the next closest follow as two smaller cards.
  return (
    <div className="px-3 pb-6 pt-4 min-[400px]:px-4 sm:px-8 sm:pt-6" data-played-like data-match-weak={weak ? "true" : undefined}>
      {weak && <NoPastMatch m={m} scale="lead" playerName={playerName} />}
      <MatchReveal pool={view.pool} m={m} weak={weak} playerName={playerName} scale="lead" explainable={explainable} />
      <WhyThisMatch m={m} playerName={playerName} weak={weak} />
      {view.matches.length > 1 && <AltMatches matches={view.matches.slice(1)} cols note={weak ? null : sameRoundedNote(view.matches)} />}
      {fewer && <p className="mt-2 text-xs text-stone" data-match-fewer>{fewer}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1">
        {detailLink && (
          <Link href={detailHref} className="btn-quiet" aria-label={`Explore the full comparison: ${playerName ? `${lastOf(playerName)}’s game` : "this game"} against ${m.name}’s ${m.seasonLabel} season`} data-match-detail-link>
            Explore full comparison <span aria-hidden="true" className="ix-arrow">→</span>
          </Link>
        )}
        <details className="text-[12.5px] leading-snug text-stone [&[open]]:basis-full" data-resemblance-help>
          <summary className="disclosure-toggle">How the match works</summary>
          {/* The percentile and the rank in words (owner, Dec 28): here, not repeated under "Why they match". */}
          {m.resemblance != null && <p className="max-w-3xl text-ink-light" data-match-closeness>{closenessSentence(m.resemblance, `${lastOf(m.name)}\u2019s ${m.seasonLabel}`, false)} The rank, #1 of {view.pool.toLocaleString("en-US")} seasons, means no other eligible past season was closer; the percentile says how close that is compared with normal nights. Neither is a share of identical games.</p>}
          <p className="mt-1.5 max-w-3xl">One game against full-season averages since {seasonLabel(SEASON_MIN)}. We line up this game&rsquo;s box score (scoring, shooting, threes, free throws, passing, rebounding, steals, blocks and turnovers) against each past season&rsquo;s averages, each measured against the league of its own era. Stats that one game measures reliably count more, and points alone never decide it. The closest season is shown first; the next two are other players.</p>
          <p className="mt-1.5 max-w-3xl">Match strength compares this game with a normal night. Players rarely look exactly like their own season in one game, so a match is &ldquo;close&rdquo; when this game looked more like the matched season than 85% of NBA games look like the player&rsquo;s own season (&ldquo;very close&rdquo; 95%, &ldquo;fair&rdquo; {FAIR_MIN}%, &ldquo;loosely similar&rdquo; {QUALITY_MIN}%). It isn&rsquo;t a percent identical, a talent ranking or a probability, and it is a different measure from Compare&rsquo;s Style Match, which compares two whole seasons. <a href="/methodology#daily-dna-match" className="underline underline-offset-2">Full method</a></p>
        </details>
      </div>
    </div>
  );
}

/** Team-colour wash for a historical player's band, weaker for a season past the quality bound. */
export function bandStyle(team: string, strength: number): React.CSSProperties {
  const c = teamColors(team)[0];
  return { backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${c} ${strength}%, transparent) 0%, color-mix(in srgb, ${c} ${Math.round(strength / 3)}%, transparent) 55%, transparent 95%)` };
}

/**
 * Portrait over the matched season's own team logo, with no box of its own: the cut-out stands on the band's lower edge
 * and fades into the team colour, the logo sits behind the head (owner, Dec 15; the featured portraits are the model).
 */
/**
 * Medium historical portrait (owner, Dec 15): the NBA head-and-shoulders file at its own 1040x760 shape, so the
 * shoulders stay in the picture (no zoom, no square crop), standing on the band's lower edge with only the last strip
 * faded, and the season's own logo behind the head. The large file is used because these frames are 88-190 px wide
 * (2-3x that on phones), past what the 260x190 file can fill sharply.
 */
const MEDIUM_SOURCE = 160;

export function MatchPortrait({ x, logo = true }: { x: Pick<MatchCard, "id" | "name" | "team" | "season">; logo?: boolean }) {
  return (
    <span className="relative block w-full" data-portrait="medium">
      {logo && <span aria-hidden="true" className="pointer-events-none absolute left-[-2%] top-[-6%] w-[58%] opacity-30 [&_img]:!h-auto [&_img]:!w-full [&_span]:!h-auto [&_span]:!w-full" data-match-logo><TeamLogo abbrev={x.team} season={x.season} size={96} monogram={false} phoneGrow={false} /></span>}
      <span className="photo-fade-edge relative block"><PlayerPhoto playerId={x.id} name={x.name} team={x.team} season={x.season} size={MEDIUM_SOURCE} shape="wide" rounded="lg" decorative fluid bare preferCutout /></span>
    </span>
  );
}

/**
 * The percentile as a broadcast graphic: a large orange number, "percentile", and the strength in a pill. A season past
 * the quality bound is grey with "Not a close match", so strong and weak matches never look alike.
 */
function PercentileGraphic({ value, weak, scale }: { value: number | null; weak: boolean; scale: "lead" | "story" }) {
  if (value == null) return <span className="text-sm text-stone" data-match-resemblance="na">No percentile</span>;
  const s = matchStrength(value)!;
  const word = weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[s];
  const lead = scale === "lead";
  return (
    <span className="flex flex-col items-center text-center" data-match-resemblance={value} data-match-strength={s} data-percentile-graphic={weak ? "weak" : "strong"} aria-label={`Match strength: ${ordinal(value)} percentile, ${word.toLowerCase()}`}>
      <span className={`font-display uppercase italic leading-[0.85] tabular ${lead ? "text-[2.2rem] min-[400px]:text-[2.5rem] sm:text-[4.5rem]" : "text-[1.9rem] sm:text-[3rem]"} ${weak ? "text-ink-light" : "text-court-orange-bright"}`}>{ordinal(value)}</span>
      <span className={`mt-1 font-bold uppercase tracking-[0.14em] text-ink ${lead ? "text-[10.5px] sm:text-[13px]" : "text-[10px]"}`}>percentile</span>
      {/* The strength in the same outlined pill at every width (owner, Dec 16 audit, finding 10); phones use a smaller,
          wrapping pill so the graphic stays narrow enough to share the band. */}
      {/* 4.75rem: "Very close match" wraps to two lines at 390 px instead of pushing into the season and team (Dec 30 preview check). */}
      <span className={`mt-1.5 hidden whitespace-nowrap rounded-full border font-display uppercase italic tracking-wide sm:inline-block ${lead ? "px-3 py-0.5 text-[15px]" : "px-2.5 py-0.5 text-xs"} ${weak ? "border-line-strong text-stone-light" : "border-court-orange bg-court-orange/10 text-court-orange-bright"}`}>{word}</span>
      <span className={`mt-1 max-w-[4.75rem] rounded-[0.6rem] border px-1.5 py-0.5 font-display text-[10.5px] uppercase italic leading-tight tracking-wide sm:hidden ${weak ? "border-line-strong text-stone-light" : "border-court-orange bg-court-orange/10 text-court-orange-bright"}`} data-percentile-pill-phone>{word}</span>
    </span>
  );
}

/**
 * A game below the quality bound (owner brief, Dec 30 2026): the finding first (no close historical match, how rare that
 * is, what stood out), then the closest season for reference in the existing band, unchanged. Copy from lowRarityLine and
 * lowStory (lib/gameMatch/strength.ts); the model is not changed.
 */
function NoPastMatch({ m, scale, playerName }: { m: MatchCard; scale: "lead" | "story" | "game"; playerName?: string }) {
  const story = lowStory(m.why, playerName ? lastOf(playerName) : "This player", `${lastOf(m.name)}\u2019s ${m.seasonLabel}`);
  const r = lowRarity(m.distance);
  const keepYear = (t: string) => t.split("1996-97").flatMap((x, i) => (i ? [<span key={i} className="whitespace-nowrap">1996-97</span>, x] : [x]));
  // The rarity figure is the headline number (owner, Dec 30 19:32): broadcast type in the orange accent, larger than the
  // weak match's percentile below, which stays in neutral ink.
  const fig = scale === "lead" ? "text-[2.4rem] min-[400px]:text-[2.75rem] sm:text-[4.25rem]" : scale === "game" ? "text-[2.2rem] sm:text-[3.4rem]" : "text-[1.9rem] sm:text-[2.6rem]";
  return (
    <div className={scale === "story" ? "mb-3" : "mb-4"} data-no-past-match data-rarity-tier={r.tier}>
      <p className={`font-display uppercase italic leading-tight tracking-wide text-ink-light ${scale === "lead" ? "text-lg sm:text-2xl" : "text-base sm:text-xl"}`}>{LOW_HEADLINE}</p>
      <p className={`mt-0.5 font-display uppercase italic leading-[0.92] tracking-wide text-court-orange-bright ${fig}`} data-no-past-figure>{r.figure}</p>
      <p className="mt-1 text-[13px] leading-snug text-stone-light sm:text-sm" data-no-past-rarity>{r.tail}</p>
      {story && <p className={`mt-2.5 leading-snug text-ink-light ${scale === "story" ? "text-sm" : "text-[15px] sm:text-base"}`} data-no-past-standout><span className="font-semibold text-ink">What stood out: </span>{keepYear(story.short)}</p>}
      <details className="mt-1.5 text-[12.5px] leading-snug text-stone" data-no-past-detail>
        <summary className="disclosure-toggle">How this is measured</summary>
        {story?.detail && <p className="mt-1.5 max-w-3xl">{story.detail}</p>}
        <p className="mt-1.5 max-w-3xl">{RARITY_SOURCE}</p>
      </details>
    </div>
  );
}

/** The closest season: team band on top, what was alike and the biggest difference underneath, as one card. */
function MatchReveal({ pool, m, weak, playerName, scale, explainable }: { pool: number; m: MatchCard; weak: boolean; playerName?: string; scale: "lead" | "story"; explainable: boolean }) {
  const lead = scale === "lead";
  const tone = weak ? "text-stone-light" : "text-court-orange-bright";
  const diff = (m.differences ?? [])[0];
  const differ = m.why?.differ ?? (diff ? `${diff.text}.` : null);
  const sims = (m.similarities ?? []).slice(0, 2);
  const gameWho = playerName ? `${lastOf(playerName)}, this game` : "This game";
  const seasonWho = `${lastOf(m.name)} ${m.seasonLabel}`;
  const values = (p: MatchPoint) => `${gameWho}: ${p.game}. ${seasonWho}: ${p.season}.`;
  const rank = `#1 of ${pool.toLocaleString("en-US")} seasons${!explainable ? " (overall)" : ""}`;
  return (
    <div className="overflow-hidden rounded-2xl ring-1 ring-white/10" data-match-primary data-match-weak={weak ? "true" : undefined} data-match-distance={m.distance}>
      <Link href={`/player/${m.id}/${m.season}`} className={`ix-row group relative grid min-w-0 items-center ${lead ? "grid-cols-[5rem_minmax(0,1fr)] gap-x-2.5 gap-y-2 px-2 py-2.5 min-[360px]:grid-cols-[5rem_minmax(0,1fr)_auto] min-[400px]:grid-cols-[6rem_minmax(0,1fr)_auto] min-[400px]:px-3 sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:gap-x-8 sm:px-5 sm:py-4 lg:grid-cols-[12rem_minmax(0,1fr)_auto_auto]" : "grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2.5 gap-y-2 px-2 py-2.5 min-[360px]:grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:grid-cols-[6.5rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:px-3.5"}`} style={bandStyle(m.team, weak ? 18 : 40)} aria-label={`${m.name}, ${m.seasonLabel} ${m.team}: #1 closest to this game${m.resemblance != null ? `, ${ordinal(m.resemblance)} percentile, ${(weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[matchStrength(m.resemblance)!]).toLowerCase()}` : ""}. Open his ${m.seasonLabel} season.`} data-match-season-link data-featured-match data-match-reveal>
        <span className={`col-span-full -mb-1 block font-display uppercase italic tracking-wide sm:hidden ${lead ? "text-[13px]" : "text-xs"} ${tone}`} aria-hidden="true" data-played-like-heading-phone>{weak ? NOT_CLOSE_HEADING : "Played most like"}</span>
        <span className={`self-end ${lead ? "min-[360px]:-mb-3 sm:-mb-4" : "min-[360px]:-mb-2.5"}`}><MatchPortrait x={m} /></span>
        <span className="min-w-0">
          <span className={`hidden font-display uppercase italic tracking-wide sm:block ${lead ? "sm:text-xl" : "sm:text-[15px]"} ${tone}`} data-played-like-heading>{weak ? NOT_CLOSE_HEADING : "Played most like"}</span>
          <span className={`name-fit-box ix-title masthead mt-0.5 block font-display leading-[0.92] text-ink ${lead ? "text-[1.6rem] min-[400px]:text-[1.8rem] sm:text-5xl lg:text-6xl" : "text-[1.4rem] sm:text-[2.1rem]"}`} data-match-name><FitName name={m.name} /></span>
          <span className={`mt-1.5 flex flex-wrap items-center gap-x-1.5 font-semibold text-ink-light ${lead ? "text-[13px] sm:text-lg" : "text-xs sm:text-sm"}`}>
            <span className="inline-flex items-center gap-x-1.5 whitespace-nowrap"><TeamLogo abbrev={m.team} season={m.season} size={lead ? 20 : 16} /><span className="tabular" data-match-season>{m.seasonLabel}</span>
            <span className="text-stone">·</span>
            <span>{m.team}</span>
            {/* The whole band is the link; on phones the arrow crowded the team and the percentile (owner, Dec 28). */}
            <span aria-hidden="true" className="ml-1 hidden sm:inline" data-match-arrow><span className="ix-arrow text-sm text-stone">→</span></span></span>
          </span>
          {lead && <span className="mt-1.5 hidden text-[11px] font-semibold uppercase tracking-[0.08em] text-stone sm:block lg:hidden" data-match-kind={explainable ? "explainable" : "overall"} data-match-rank={1}>{rank}</span>}
        </span>
        {/* One band from 360 px (portrait, name, percentile); below that the percentile takes its own row. */}
        <span className={`col-span-2 flex justify-center border-t border-white/10 pt-2 min-[360px]:col-span-1 min-[360px]:border-l min-[360px]:border-t-0 min-[360px]:pl-2.5 min-[360px]:pt-0 ${lead ? "sm:pl-8" : "sm:pl-5"}`}><PercentileGraphic value={m.resemblance} weak={weak} scale={scale} /></span>
        {lead && <span className="hidden max-w-[9rem] border-l border-white/10 pl-8 text-center font-display uppercase italic leading-tight tracking-wide text-ink-light lg:block" aria-hidden="true">{rank}</span>}
      </Link>
      <div className={`grid border-t border-white/5 ${lead ? "gap-4 px-4 py-4 sm:grid-cols-2 sm:gap-8 sm:px-5" : "gap-2.5 px-3 py-3"}`} data-match-why>
        {lead && <p className="-mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone sm:hidden" data-match-rank-phone>{rank}</p>}
        <div className="min-w-0 border-l-2 border-[#8fd6b4]/60 pl-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8fd6b4]">{alikeHeading(m.resemblance, weak)}</p>
          <p className={`mt-1 leading-snug text-ink-light ${lead ? "text-[15px]" : "text-sm"}`} data-match-sentence={sims.length ? "similar" : "overall"} title={sims.map(values).join(" ") || undefined}>
            {resemblanceSentence(m, weak)}
            {sims.length > 0 && <span className="sr-only"> ({sims.map(values).join(" ")})</span>}
          </p>
        </div>
        {diff && differ && (
          <div className={`min-w-0 border-l-2 border-[#f0a6a6]/60 pl-3 ${lead ? "" : "hidden sm:block"}`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#f0a6a6]">Where they differ</p>
            <p className={`mt-1 leading-snug text-ink-light ${lead ? "text-[15px]" : "text-sm"}`} data-match-different={diff.feature} title={values(diff)}>
              {differ}<span className="sr-only"> ({values(diff)})</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** The next closest seasons: smaller cards in their own team colours, quieter than the main match. */
function AltMatches({ matches, cols = false, note = null }: { matches: MatchCard[]; cols?: boolean; note?: string | null }) {
  return (
    <div className="mt-4" data-match-alternatives>
      <p className="font-display text-sm uppercase italic tracking-wide text-stone-light">Also close <span aria-hidden="true" className="text-court-orange">{"//"}</span></p>
      <ul className={`mt-2 grid gap-2 ${cols ? "md:grid-cols-2 md:gap-3" : ""}`}>
        {matches.map((x, i) => {
          const s = x.resemblance != null ? matchStrength(x.resemblance) : null;
          return (
            <li key={`${x.id}_${x.season}`} className="min-w-0">
              <Link href={`/player/${x.id}/${x.season}`} className="ix-row group relative grid min-h-[4.5rem] min-w-0 grid-cols-[3.75rem_minmax(0,1fr)_5.25rem] items-center gap-x-2.5 overflow-hidden rounded-xl pl-2 pr-1 ring-1 ring-white/10 min-[360px]:grid-cols-[5rem_minmax(0,1fr)_6.25rem] min-[360px]:gap-x-3 sm:grid-cols-[5.5rem_minmax(0,1fr)_7rem]" style={bandStyle(x.team, 22)} aria-label={`${x.name}, ${x.seasonLabel} ${x.team}: ${RANK_LABEL[i + 1]} closest to this game${x.resemblance != null && s ? `, ${ordinal(x.resemblance)} percentile, ${STRENGTH_LABEL[s].toLowerCase()}` : ""}. Open his season.`} data-match-option={i + 1}>
                <span className="self-end"><MatchPortrait x={x} /></span>
                <span className="min-w-0">
                  <span className="ix-title block font-display text-[15px] italic leading-tight text-ink-light [overflow-wrap:break-word] min-[360px]:text-base sm:text-lg">{x.name}</span>
                  <span className="flex flex-wrap items-center gap-x-1 text-xs text-stone tabular"><span className="whitespace-nowrap">{RANK_LABEL[i + 1]} ·</span><span className="inline-flex items-center gap-x-1 whitespace-nowrap"><TeamLogo abbrev={x.team} season={x.season} size={13} /><span>{x.seasonLabel}</span></span><span className="whitespace-nowrap">· {x.team}</span></span>
                </span>
                {x.resemblance != null && s ? (
                  <span className="flex h-full flex-col items-center justify-center border-l border-white/10 text-center" data-match-resemblance={x.resemblance} data-match-strength={s}>
                    <span className="font-display text-2xl uppercase italic leading-none text-court-orange-bright/90 tabular sm:text-[1.75rem]">{ordinal(x.resemblance)}</span>
                    <span className="mt-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-light">percentile</span>
                    <span className="text-[9.5px] font-semibold uppercase leading-tight tracking-[0.04em] text-stone">{STRENGTH_LABEL[s]}</span>
                  </span>
                ) : <span className="flex h-full items-center justify-center border-l border-white/10 text-center text-[11px] text-stone" data-match-resemblance="na">No percentile</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      {note && <p className="mt-2 text-xs text-stone" data-match-same-rounded>{note}</p>}
    </div>
  );
}

/**
 * The supporting stories' historical match: the same reveal as the lead story at a smaller scale, the next closest as
 * stacked cards, and the full comparison in Game DNA.
 */
export function PlayedLikeStrip({ view, gameId, playerNbaId, playerName }: { view: MatchView; gameId: string; playerNbaId: string; playerName: string }) {
  const weak = view.status === "nearest";
  if (!(view.status === "ok" || weak) || view.matches.length === 0) return null;
  const m = view.matches[0];
  return (
    <div className="min-w-0" data-played-like data-match-weak={weak ? "true" : undefined}>
      {weak && <NoPastMatch m={m} scale="story" playerName={playerName} />}
      <MatchReveal pool={view.pool} m={m} weak={weak} playerName={playerName} scale="story" explainable={(m.similarities ?? []).length > 0} />
      {view.matches.length > 1 && <AltMatches matches={view.matches.slice(1)} note={weak ? null : sameRoundedNote(view.matches)} />}
      <Link href={`/game/${gameId}?player=${playerNbaId}&match=${m.id}_${m.season}#played-like`} className="btn-quiet mt-3" aria-label={`Explore the full comparison: ${lastOf(playerName)}’s game against ${m.name}’s ${m.seasonLabel} season`} data-match-detail-link>
        Explore full comparison <span aria-hidden="true" className="ix-arrow">→</span>
      </Link>
    </div>
  );
}
