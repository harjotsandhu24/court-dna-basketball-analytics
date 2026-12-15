"use client";

import Link from "next/link";
import { SEASON_MIN, seasonLabel } from "@/lib/config";
import { useState } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import type { MatchCard, MatchView } from "@/lib/gameMatch/live";
import type { MatchPoint } from "@/lib/gameMatch/model";
import { closenessSentence, matchStrength, NOT_CLOSE_HEADING, NOT_CLOSE_SHORT, ordinal, STRENGTH_LABEL } from "@/lib/gameMatch/strength";
import FitName from "@/components/FitName";
import { teamColors } from "@/lib/teamColors";
import { surname } from "@/lib/names";

const RANK_LABEL = ["#1", "#2", "#3"];
const lastOf = surname;

export { ordinal } from "@/lib/gameMatch/strength";

/** One plain sentence for a percentile (wording fixed by the calibration: share of reference games that were farther). */
export function resemblanceMeaning(p: number): string {
  if (p >= 95) return "Unusually close compared with our reference games.";
  if (p >= 85) return "Closer than most of our reference games.";
  if (p >= 77) return "Closer than about three in four of our reference games.";
  return "The closest available, but below our bar for a strong match.";
}

/**
 * Match strength: the computed percentile (owner, Dec 8: shown on every match), with its plain label ("Close match").
 * What the number means is said once in words on the featured match and in "How the match works". A match without a
 * computed value says so; nothing is ever filled in.
 */
function Resemblance({ value, size = "lg", weak = false }: { value: number | null; size?: "lg" | "sm" | "inline"; weak?: boolean }) {
  if (value == null)
    return <span className="shrink-0 text-right text-[11px] leading-tight text-stone" data-match-resemblance="na" aria-label="Match strength not available for this match">No percentile</span>;
  const s = matchStrength(value)!;
  // A nearest season past the quality bound is never given a strength word ("Looser match" etc.): it is not a match.
  const word = weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[s];
  const label = `Match strength: ${ordinal(value)} percentile, ${word.toLowerCase()}`;
  if (size === "inline")
    return (
      <span className="mt-1.5 inline-flex max-w-full flex-wrap items-baseline gap-x-1.5 rounded-lg border border-court-orange/50 bg-court-orange/10 px-2 py-0.5" data-match-resemblance={value} data-match-strength={s} aria-label={label}>
        <span className="whitespace-nowrap text-sm font-normal text-stone-light" data-match-strength-label>Match strength</span>
        <span className="whitespace-nowrap text-sm font-semibold text-ink tabular">{ordinal(value)} percentile</span>
        <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.06em] text-court-orange-bright">{word}</span>
      </span>
    );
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
export function resemblanceSentence(m: Pick<MatchCard, "similarities">, weak = false): string {
  const nouns = (m.similarities ?? []).slice(0, 2).map((p) => p.text.replace(/^Similar /, ""));
  if (!nouns.length) return weak ? "No single stat lines up closely." : "Close across the board, with no single stat standing out.";
  return `Similar ${nouns.join(" and ")}.`;
}

/** One sentence on the resemblance, then the single biggest difference. Values are in a tooltip / screen-reader text. */
function WhyList({ m, gameWho, rank, weak = false }: { m: MatchCard; gameWho: string; rank: number; weak?: boolean }) {
  const diff = (m.differences ?? [])[0];
  const seasonWho = `${lastOf(m.name)} ${m.seasonLabel}`;
  const values = (p: MatchPoint) => `${gameWho}: ${p.game}. ${seasonWho}: ${p.season}.`;
  const sims = (m.similarities ?? []).slice(0, 2);
  return (
    <div className="mt-3 space-y-3" data-match-why>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8fd6b4]">In common</p>
        <p className="mt-1 text-[15px] leading-snug text-ink-light sm:text-base" data-match-sentence={sims.length ? "similar" : "overall"} title={sims.map(values).join(" ") || undefined}>
          {resemblanceSentence(m, weak)}
          {sims.length > 0 && <span className="sr-only"> ({sims.map(values).join(" ")})</span>}
        </p>
        {m.resemblance != null && rank === 0 && <p className="mt-1.5 text-[13px] leading-snug text-stone-light" data-match-closeness>{closenessSentence(m.resemblance, `${lastOf(m.name)}’s ${m.seasonLabel}`, false)}</p>}
      </div>
      {diff && (
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#f0a6a6]">Biggest difference</p>
          <p className="mt-1 text-[15px] leading-snug text-ink-light sm:text-base" data-match-different={diff.feature} title={values(diff)}>
            {diff.text}.<span className="sr-only"> ({values(diff)})</span>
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
  const fewer = weak ? null : view.matches.length < 3 ? (view.matches.length === 1 ? "No other eligible historical player to show." : "No third eligible historical player to show.") : null;
  const explainable = (m.similarities ?? []).length > 0;

  const primary = (
    <div key={`${m.id}_${m.season}`} className="arrive min-w-0 rounded-2xl bg-arena-bg/60 p-3 sm:p-4" data-match-primary data-match-weak={weak ? "true" : undefined} data-match-distance={m.distance}>
      {/* Photo, name, team and season: one link to that historical season */}
      <Link href={`/player/${m.id}/${m.season}`} className="ix-card group -m-1.5 flex min-w-0 items-center gap-3 rounded-xl p-1.5 sm:gap-4" aria-label={`${m.name}, ${m.seasonLabel} ${m.team}: ${RANK_LABEL[pick] ?? `#${pick + 1}`} closest to this game${m.resemblance != null ? `, ${ordinal(m.resemblance)} percentile, ${(weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[matchStrength(m.resemblance)!]).toLowerCase()}` : ""}. Open his ${m.seasonLabel} season.`} data-match-season-link>
        <span className="w-16 shrink-0 min-[360px]:w-20 sm:w-24"><PlayerPhoto playerId={m.id} name={m.name} team={m.team} season={m.season} size={96} rounded="lg" decorative fluid /></span>
        <span className="min-w-0 flex-1">
          <span className={`${compact ? "sr-only" : "block"} text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-light`} data-match-kind={explainable ? "explainable" : "overall"} data-match-rank={pick + 1}>{`${RANK_LABEL[pick] ?? `#${pick + 1}`} of ${view.pool.toLocaleString("en-US")} seasons${pick === 0 && !explainable ? " (overall)" : ""}`}</span>
          <span className="name-fit-box ix-title masthead block font-display text-[1.375rem] leading-none text-ink sm:text-3xl" data-match-name><FitName name={m.name} /></span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 whitespace-nowrap text-sm text-ink-light">
            <TeamLogo abbrev={m.team} season={m.season} size={18} />
            <span className="tabular" data-match-season>{m.seasonLabel}</span>
            <span className="text-stone">·</span>
            <span>{m.team}</span>
            <span aria-hidden="true" className="ix-arrow ml-1 text-xs text-stone">→</span>
          </span>
          <span className="block sm:hidden"><Resemblance value={m.resemblance} size="inline" weak={weak} /></span>
        </span>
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
          {fewer && <p className="text-xs text-stone" data-match-fewer>{fewer}</p>}
        </div>
      </div>
    );
  }

  // DNA Daily match reveal (owner, Dec 15, approved design): the closest season spans the width on its own team-colour
  // band (portrait over his historical logo, headline-size name, season and team), with a broadcast-style percentile;
  // what was alike and the biggest difference sit underneath; the next closest follow as two smaller cards.
  return (
    <div className="px-5 pb-6 pt-4 sm:px-8 sm:pt-6" data-played-like data-match-weak={weak ? "true" : undefined}>
      <MatchReveal pool={view.pool} m={m} weak={weak} playerName={playerName} scale="lead" explainable={explainable} />
      {view.matches.length > 1 && <AltMatches matches={view.matches.slice(1)} cols />}
      {fewer && <p className="mt-2 text-xs text-stone" data-match-fewer>{fewer}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1">
        {detailLink && (
          <Link href={detailHref} className="btn-quiet" aria-label={`Explore the full comparison: ${playerName ? `${lastOf(playerName)}’s game` : "this game"} against ${m.name}’s ${m.seasonLabel} season`} data-match-detail-link>
            Explore full comparison <span aria-hidden="true" className="ix-arrow">→</span>
          </Link>
        )}
        <details className="text-[12.5px] leading-snug text-stone [&[open]]:basis-full" data-resemblance-help>
          <summary className="disclosure-toggle">How the match works</summary>
          <p className="max-w-3xl">One game against full-season averages since {seasonLabel(SEASON_MIN)}. We line up this game&rsquo;s box score (scoring, shooting, threes, free throws, passing, rebounding, steals, blocks and turnovers) against each past season&rsquo;s averages, each measured against the league of its own era. Stats that one game measures reliably count more, and points alone never decide it. The closest season is shown first; the next two are other players.</p>
          <p className="mt-1.5 max-w-3xl">Match strength compares this game with a normal night. Players rarely look exactly like their own season in one game, so a match is &ldquo;close&rdquo; when this game looked more like the matched season than 85% of NBA games look like the player&rsquo;s own season (&ldquo;very close&rdquo; 95%, &ldquo;fair&rdquo; 77%). It isn&rsquo;t a percent identical, a talent ranking or a probability, and it is a different measure from Compare&rsquo;s Style Match, which compares two whole seasons. <a href="/methodology#daily-dna-match" className="underline underline-offset-2">Full method</a></p>
        </details>
      </div>
    </div>
  );
}

/** Team-colour wash for a historical player's band, weaker for a season past the quality bound. */
function bandStyle(team: string, strength: number): React.CSSProperties {
  const c = teamColors(team)[0];
  return { backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${c} ${strength}%, transparent) 0%, color-mix(in srgb, ${c} ${Math.round(strength / 3)}%, transparent) 55%, transparent 95%)` };
}

/**
 * Portrait over the matched season's own team logo, with no box of its own: the cut-out stands on the band's lower edge
 * and fades into the team colour, the logo sits behind the head (owner, Dec 15; the featured portraits are the model).
 */
/** Source size for historical portraits: above the 130 px cut-off, so the 1040x760 NBA file is used; under 180 so a
 *  full-bleed photo isn't turned into a portrait card. */
const PORTRAIT_SOURCE = 160;

function MatchPortrait({ x, size, logo = true }: { x: MatchCard; size: number; logo?: boolean }) {
  return (
    <span className="relative block w-full self-end">
      {logo && <span aria-hidden="true" className="pointer-events-none absolute left-[-6%] top-[2%] w-[78%] opacity-35 [&_img]:!h-auto [&_img]:!w-full [&_span]:!h-auto [&_span]:!w-full" data-match-logo><TeamLogo abbrev={x.team} season={x.season} size={size} monogram={false} phoneGrow={false} /></span>}
      {/* Sharpness (owner, Dec 15): every historical portrait asks for the large source (the small 260x190 NBA file was
          blurry on high-density screens), is cropped a little tighter on the face, and fades only at the shoulders. */}
      <span className="photo-fade-shoulders relative block overflow-hidden"><span className="block origin-[50%_8%] scale-[1.18]"><PlayerPhoto playerId={x.id} name={x.name} team={x.team} season={x.season} size={Math.max(size, PORTRAIT_SOURCE)} rounded="lg" decorative fluid bare preferCutout /></span></span>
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
      <span className={`font-display uppercase italic leading-[0.85] tabular ${lead ? "text-[3.1rem] sm:text-[4.5rem]" : "text-[2.4rem] sm:text-[3rem]"} ${weak ? "text-ink-light" : "text-court-orange-bright"}`}>{ordinal(value)}</span>
      <span className={`mt-1 font-bold uppercase tracking-[0.14em] text-ink ${lead ? "text-xs sm:text-[13px]" : "text-[10.5px]"}`}>percentile</span>
      <span className={`mt-1.5 whitespace-nowrap rounded-full border font-display uppercase italic tracking-wide ${lead ? "px-3 py-0.5 text-[13px] sm:text-[15px]" : "px-2.5 py-0.5 text-[11px] sm:text-xs"} ${weak ? "border-line-strong text-stone-light" : "border-court-orange bg-court-orange/10 text-court-orange-bright"}`}>{word}</span>
    </span>
  );
}

/** The closest season: team band on top, what was alike and the biggest difference underneath, as one card. */
function MatchReveal({ pool, m, weak, playerName, scale, explainable }: { pool: number; m: MatchCard; weak: boolean; playerName?: string; scale: "lead" | "story"; explainable: boolean }) {
  const lead = scale === "lead";
  const tone = weak ? "text-stone-light" : "text-court-orange-bright";
  const diff = (m.differences ?? [])[0];
  const sims = (m.similarities ?? []).slice(0, 2);
  const gameWho = playerName ? `${lastOf(playerName)}, this game` : "This game";
  const seasonWho = `${lastOf(m.name)} ${m.seasonLabel}`;
  const values = (p: MatchPoint) => `${gameWho}: ${p.game}. ${seasonWho}: ${p.season}.`;
  const rank = `#1 of ${pool.toLocaleString("en-US")} seasons${!explainable ? " (overall)" : ""}`;
  return (
    <div className="overflow-hidden rounded-2xl ring-1 ring-white/10" data-match-primary data-match-weak={weak ? "true" : undefined} data-match-distance={m.distance}>
      <Link href={`/player/${m.id}/${m.season}`} className={`ix-row group relative grid min-w-0 items-center ${lead ? "grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-3 px-3 py-3 min-[400px]:grid-cols-[7rem_minmax(0,1fr)] sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] sm:gap-x-8 sm:px-5 sm:py-4 lg:grid-cols-[10rem_minmax(0,1fr)_auto_auto]" : "grid-cols-[4.75rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 px-2.5 py-2.5 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:px-3.5"}`} style={bandStyle(m.team, weak ? 18 : 40)} aria-label={`${m.name}, ${m.seasonLabel} ${m.team}: #1 closest to this game${m.resemblance != null ? `, ${ordinal(m.resemblance)} percentile, ${(weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[matchStrength(m.resemblance)!]).toLowerCase()}` : ""}. Open his ${m.seasonLabel} season.`} data-match-season-link data-featured-match data-match-reveal>
        <span className={`self-end ${lead ? "-mb-3 sm:-mb-4" : "-mb-2.5"}`}><MatchPortrait x={m} size={lead ? 160 : 96} /></span>
        <span className="min-w-0">
          <span className={`block font-display uppercase italic tracking-wide ${lead ? "text-base sm:text-xl" : "text-[13px] sm:text-[15px]"} ${tone}`} data-played-like-heading>{weak ? NOT_CLOSE_HEADING : "Played most like"}</span>
          <span className={`name-fit-box ix-title masthead mt-0.5 block font-display leading-[0.92] text-ink ${lead ? "text-[1.9rem] sm:text-5xl lg:text-6xl" : "text-[1.55rem] sm:text-[2.1rem]"}`} data-match-name><FitName name={m.name} /></span>
          <span className={`mt-1.5 flex items-center gap-x-2 whitespace-nowrap font-semibold text-ink-light ${lead ? "text-sm sm:text-lg" : "text-xs sm:text-sm"}`}>
            <TeamLogo abbrev={m.team} season={m.season} size={lead ? 20 : 16} />
            <span className="tabular" data-match-season>{m.seasonLabel}</span>
            <span className="text-stone">·</span>
            <span>{m.team}</span>
            <span aria-hidden="true" className="ix-arrow ml-0.5 text-sm text-stone">→</span>
          </span>
          {lead && <span className="mt-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-stone lg:hidden" data-match-kind={explainable ? "explainable" : "overall"} data-match-rank={1}>{rank}</span>}
        </span>
        <span className={`col-span-2 flex justify-center border-t border-white/10 pt-2.5 sm:col-span-1 sm:border-l sm:border-t-0 sm:pt-0 ${lead ? "sm:pl-8" : "sm:pl-5"}`}><PercentileGraphic value={m.resemblance} weak={weak} scale={scale} /></span>
        {lead && <span className="hidden max-w-[9rem] border-l border-white/10 pl-8 text-center font-display uppercase italic leading-tight tracking-wide text-ink-light lg:block" aria-hidden="true">{rank}</span>}
      </Link>
      <div className={`grid border-t border-white/5 ${lead ? "gap-4 px-4 py-4 sm:grid-cols-2 sm:gap-8 sm:px-5" : "gap-2.5 px-3 py-3"}`} data-match-why>
        <div className="min-w-0 border-l-2 border-[#8fd6b4]/60 pl-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8fd6b4]">In common</p>
          <p className={`mt-1 leading-snug text-ink-light ${lead ? "text-[15px]" : "text-sm"}`} data-match-sentence={sims.length ? "similar" : "overall"} title={sims.map(values).join(" ") || undefined}>
            {resemblanceSentence(m, weak)}
            {sims.length > 0 && <span className="sr-only"> ({sims.map(values).join(" ")})</span>}
          </p>
          {lead && m.resemblance != null && <p className="mt-1.5 text-[13px] leading-snug text-stone-light" data-match-closeness>{closenessSentence(m.resemblance, `${lastOf(m.name)}’s ${m.seasonLabel}`, false)}</p>}
        </div>
        {diff && (
          <div className={`min-w-0 border-l-2 border-[#f0a6a6]/60 pl-3 ${lead ? "" : "hidden sm:block"}`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#f0a6a6]">Biggest difference</p>
            <p className={`mt-1 leading-snug text-ink-light ${lead ? "text-[15px]" : "text-sm"}`} data-match-different={diff.feature} title={values(diff)}>
              {diff.text}.<span className="sr-only"> ({values(diff)})</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** The next closest seasons: smaller cards in their own team colours, quieter than the main match. */
function AltMatches({ matches, cols = false }: { matches: MatchCard[]; cols?: boolean }) {
  return (
    <div className="mt-4" data-match-alternatives>
      <p className="font-display text-sm uppercase italic tracking-wide text-stone-light">Next closest <span aria-hidden="true" className="text-court-orange">{"//"}</span></p>
      <ul className={`mt-2 grid gap-2 ${cols ? "md:grid-cols-2 md:gap-3" : ""}`}>
        {matches.map((x, i) => {
          const s = x.resemblance != null ? matchStrength(x.resemblance) : null;
          return (
            <li key={`${x.id}_${x.season}`} className="min-w-0">
              <Link href={`/player/${x.id}/${x.season}`} className="ix-row group relative grid h-[4.5rem] min-w-0 grid-cols-[3.5rem_minmax(0,1fr)_6.25rem] items-center gap-x-3 overflow-hidden rounded-xl pl-2.5 pr-1 ring-1 ring-white/10 sm:grid-cols-[4rem_minmax(0,1fr)_7rem]" style={bandStyle(x.team, 22)} aria-label={`${x.name}, ${x.seasonLabel} ${x.team}: ${RANK_LABEL[i + 1]} closest to this game${x.resemblance != null && s ? `, ${ordinal(x.resemblance)} percentile, ${STRENGTH_LABEL[s].toLowerCase()}` : ""}. Open his season.`} data-match-option={i + 1}>
                <span className="self-end"><MatchPortrait x={x} size={64} /></span>
                <span className="min-w-0">
                  <span className="ix-title block truncate font-display text-base italic leading-tight text-ink-light sm:text-lg" title={x.name}>{x.name}</span>
                  <span className="flex items-center gap-x-1 whitespace-nowrap text-xs text-stone tabular"><span>{RANK_LABEL[i + 1]} ·</span><TeamLogo abbrev={x.team} season={x.season} size={13} /><span>{x.seasonLabel} · {x.team}</span></span>
                </span>
                {x.resemblance != null && s ? (
                  <span className="flex h-full flex-col items-center justify-center border-l border-white/10 text-center" data-match-resemblance={x.resemblance} data-match-strength={s}>
                    <span className="font-display text-2xl uppercase italic leading-none text-court-orange-bright/90 tabular sm:text-[1.75rem]">{ordinal(x.resemblance)}</span>
                    <span className="mt-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-light">percentile</span>
                    <span className="whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-[0.04em] text-stone">{STRENGTH_LABEL[s]}</span>
                  </span>
                ) : <span className="flex h-full items-center justify-center border-l border-white/10 text-center text-[11px] text-stone" data-match-resemblance="na">No percentile</span>}
              </Link>
            </li>
          );
        })}
      </ul>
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
      <MatchReveal pool={view.pool} m={m} weak={weak} playerName={playerName} scale="story" explainable={(m.similarities ?? []).length > 0} />
      {view.matches.length > 1 && <AltMatches matches={view.matches.slice(1)} />}
      <Link href={`/game/${gameId}?player=${playerNbaId}&match=${m.id}_${m.season}#played-like`} className="btn-quiet mt-3" aria-label={`Explore the full comparison: ${lastOf(playerName)}’s game against ${m.name}’s ${m.seasonLabel} season`} data-match-detail-link>
        Explore full comparison <span aria-hidden="true" className="ix-arrow">→</span>
      </Link>
    </div>
  );
}
