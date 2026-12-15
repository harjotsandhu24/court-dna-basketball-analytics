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
function Resemblance({ value, size = "lg", weak = false }: { value: number | null; size?: "lg" | "sm" | "inline" | "feature" | "md"; weak?: boolean }) {
  if (value == null)
    return <span className="shrink-0 text-right text-[11px] leading-tight text-stone" data-match-resemblance="na" aria-label="Match strength not available for this match">No percentile</span>;
  const s = matchStrength(value)!;
  // A nearest season past the quality bound is never given a strength word ("Looser match" etc.): it is not a match.
  const word = weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[s];
  const label = `Match strength: ${ordinal(value)} percentile, ${word.toLowerCase()}`;
  // DNA Daily's match reveal (owner, Dec 15): the percentile sits on the matched player's own band. A close match is
  // orange; a season past the quality bound is grey and says so, so the two can never be mistaken for each other.
  if (size === "feature" || size === "md") {
    const big = size === "feature";
    return (
      <span className={`flex shrink-0 flex-col items-center justify-center text-center ${big ? "w-[7.5rem] rounded-2xl px-2 py-2.5" : "w-[5.25rem] rounded-xl px-1.5 py-1.5"} ${weak ? "border border-line-strong bg-arena-bg/50" : "border border-court-orange/60 bg-court-orange/15"}`} data-match-resemblance={value} data-match-strength={s} aria-label={label}>
        <span className={`font-display leading-none tabular ${big ? "text-[2.6rem]" : "text-2xl"} ${weak ? "text-ink-light" : "text-ink"}`}>{ordinal(value)}</span>
        <span className={`mt-0.5 font-semibold uppercase leading-tight tracking-[0.08em] text-stone-light ${big ? "text-[10.5px]" : "text-[9.5px]"}`}>percentile</span>
        <span className={`mt-1 font-semibold uppercase leading-tight tracking-[0.06em] ${big ? "text-[10.5px]" : "text-[9px]"} ${weak ? "text-stone-light" : "text-court-orange-bright"}`}>{word}</span>
      </span>
    );
  }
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

  // DNA Daily lead story (owner, Dec 15): one connected story with no boxes inside boxes. The closest season (portrait,
  // name, season, match strength), what was alike and the biggest difference read as one piece; the next closest are a
  // quiet list beside it. A season past the quality bound keeps its own heading and never gets a strength word.
  const tone = weak ? "text-stone-light" : "text-court-orange-bright";
  const diff = (m.differences ?? [])[0];
  const sims = (m.similarities ?? []).slice(0, 2);
  const gameWho = playerName ? `${lastOf(playerName)}, this game` : "This game";
  const seasonWho = `${lastOf(m.name)} ${m.seasonLabel}`;
  const values = (p: MatchPoint) => `${gameWho}: ${p.game}. ${seasonWho}: ${p.season}.`;
  return (
    <div className="px-5 pb-6 pt-4 sm:px-8 sm:pt-6" data-played-like data-match-weak={weak ? "true" : undefined}>
      {/* The next-closest list sits beside the story on wide screens; with nothing to list, the story uses the width. */}
      <div className={`grid gap-x-10 gap-y-6 ${view.matches.length > 1 ? "xl:grid-cols-[minmax(0,1fr)_17rem]" : ""}`}>
        <div className="min-w-0 max-w-5xl" data-match-primary data-match-weak={weak ? "true" : undefined} data-match-distance={m.distance}>
          {/* The match reveal: the historical player on his own team-colour band, his name as large as a headline, the
              percentile attached at the right. The whole band opens that season. */}
          <Link href={`/player/${m.id}/${m.season}`} className="ix-row group relative -mx-2 grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-x-3 overflow-hidden rounded-2xl px-2 py-3 min-[400px]:grid-cols-[6.5rem_minmax(0,1fr)_auto] sm:grid-cols-[9rem_minmax(0,26rem)_auto] sm:justify-start sm:gap-x-8 sm:py-4 sm:pr-8" style={{ backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${teamColors(m.team)[0]} ${weak ? 16 : 34}%, transparent) 0%, color-mix(in srgb, ${teamColors(m.team)[0]} ${weak ? 5 : 10}%, transparent) 55%, transparent 92%)` }} aria-label={`${m.name}, ${m.seasonLabel} ${m.team}: #1 closest to this game${m.resemblance != null ? `, ${ordinal(m.resemblance)} percentile, ${(weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[matchStrength(m.resemblance)!]).toLowerCase()}` : ""}. Open his ${m.seasonLabel} season.`} data-match-season-link data-match-reveal>
            <span className="w-full"><PlayerPhoto playerId={m.id} name={m.name} team={m.team} season={m.season} size={144} rounded="lg" decorative fluid /></span>
            <span className="min-w-0">
              <span className={`block text-[10.5px] font-semibold uppercase tracking-[0.06em] sm:text-xs sm:tracking-[0.1em] ${tone}`} data-played-like-heading>{weak ? NOT_CLOSE_HEADING : "Played most like"}</span>
              <span className="name-fit-box ix-title masthead mt-1 block font-display text-[1.75rem] leading-[0.92] text-ink sm:text-5xl" data-match-name><FitName name={m.name} /></span>
              <span className="mt-1.5 flex items-center gap-x-1.5 whitespace-nowrap text-sm font-semibold text-ink-light sm:text-base">
                <TeamLogo abbrev={m.team} season={m.season} size={20} />
                <span className="tabular" data-match-season>{m.seasonLabel}</span>
                <span className="text-stone">·</span>
                <span>{m.team}</span>
                <span aria-hidden="true" className="ix-arrow ml-1 text-sm text-stone">→</span>
              </span>
              <span className="mt-1 hidden text-[11px] font-semibold uppercase tracking-[0.08em] text-stone sm:block" data-match-kind={explainable ? "explainable" : "overall"} data-match-rank={1}>{`#1 of ${view.pool.toLocaleString("en-US")} seasons${!explainable ? " (overall)" : ""}`}</span>
            </span>
            <span className="hidden sm:flex"><Resemblance value={m.resemblance} size="feature" weak={weak} /></span>
            <span className="flex sm:hidden"><Resemblance value={m.resemblance} size="md" weak={weak} /></span>
          </Link>
          <p className="mt-2 text-[11.5px] text-stone">One game against full-season averages since {seasonLabel(SEASON_MIN)}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 sm:gap-8" data-match-why>
            <div className="min-w-0 border-l-2 border-[#8fd6b4]/50 pl-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8fd6b4]">In common</p>
              <p className="mt-1 text-[15px] leading-snug text-ink-light" data-match-sentence={sims.length ? "similar" : "overall"} title={sims.map(values).join(" ") || undefined}>
                {resemblanceSentence(m, weak)}
                {sims.length > 0 && <span className="sr-only"> ({sims.map(values).join(" ")})</span>}
              </p>
              {m.resemblance != null && <p className="mt-1.5 text-[13px] leading-snug text-stone-light" data-match-closeness>{closenessSentence(m.resemblance, `${lastOf(m.name)}’s ${m.seasonLabel}`, false)}</p>}
            </div>
            {diff && (
              <div className="min-w-0 border-l-2 border-[#f0a6a6]/50 pl-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#f0a6a6]">Biggest difference</p>
                <p className="mt-1 text-[15px] leading-snug text-ink-light" data-match-different={diff.feature} title={values(diff)}>
                  {diff.text}.<span className="sr-only"> ({values(diff)})</span>
                </p>
              </div>
            )}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1">
            {detailLink && (
              <Link href={detailHref} className="btn-quiet" aria-label={`Explore the full comparison: ${playerName ? `${lastOf(playerName)}’s game` : "this game"} against ${m.name}’s ${m.seasonLabel} season`} data-match-detail-link>
                Explore full comparison <span aria-hidden="true" className="ix-arrow">→</span>
              </Link>
            )}
            <details className="text-[12.5px] leading-snug text-stone [&[open]]:basis-full" data-resemblance-help>
              <summary className="disclosure-toggle">How the match works</summary>
              <p className="max-w-3xl">We line up this game&rsquo;s box score (scoring, shooting, threes, free throws, passing, rebounding, steals, blocks and turnovers) against each past season&rsquo;s averages, each measured against the league of its own era. Stats that one game measures reliably count more, and points alone never decide it. The closest season is shown first; the next two are other players.</p>
              <p className="mt-1.5 max-w-3xl">Match strength compares this game with a normal night. Players rarely look exactly like their own season in one game, so a match is &ldquo;close&rdquo; when this game looked more like the matched season than 85% of NBA games look like the player&rsquo;s own season (&ldquo;very close&rdquo; 95%, &ldquo;fair&rdquo; 77%). It isn&rsquo;t a percent identical, a talent ranking or a probability, and it is a different measure from Compare&rsquo;s Style Match, which compares two whole seasons. <a href="/methodology#daily-dna-match" className="underline underline-offset-2">Full method</a></p>
            </details>
          </div>
        </div>
        {(view.matches.length > 1 || fewer) && <div className="min-w-0 xl:border-l xl:border-white/10 xl:pl-8" data-match-alternatives>
          {view.matches.length > 1 && (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">Next closest <span className="font-normal normal-case tracking-normal">· match strength percentile</span></p>
              <ul className="mt-1.5 divide-y divide-white/5">
                {view.matches.slice(1).map((x, i) => (
                  <li key={`${x.id}_${x.season}`} className="min-w-0">
                    <Link href={`/player/${x.id}/${x.season}`} className="ix-row group -mx-2 flex min-h-14 min-w-0 items-center gap-3 rounded-lg px-2 py-2" aria-label={`${x.name}, ${x.seasonLabel} ${x.team}: ${RANK_LABEL[i + 1]} closest to this game${x.resemblance != null ? `, ${ordinal(x.resemblance)} percentile, ${STRENGTH_LABEL[matchStrength(x.resemblance)!].toLowerCase()}` : ""}. Open his season.`} data-match-option={i + 1}>
                      <span className="w-8 shrink-0 opacity-80"><PlayerPhoto playerId={x.id} name={x.name} team={x.team} season={x.season} size={40} rounded="lg" decorative /></span>
                      <span className="min-w-0 flex-1">
                        <span className="ix-title block text-[13px] font-semibold leading-tight text-stone-light [overflow-wrap:break-word]">{x.name}</span>
                        <span className="flex flex-wrap items-center gap-x-1 text-[11px] leading-tight text-stone tabular"><span className="whitespace-nowrap">{RANK_LABEL[i + 1]} · {x.seasonLabel} ·</span><span className="inline-flex items-center gap-0.5 whitespace-nowrap"><TeamLogo abbrev={x.team} season={x.season} size={13} />{x.team}</span></span>
                      </span>
                      <Resemblance value={x.resemblance} size="sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          {fewer && <p className="mt-2 text-xs text-stone" data-match-fewer>{fewer}</p>}
        </div>}
      </div>
    </div>
  );
}

/**
 * The supporting featured stories' historical match (owner, Dec 15: smaller versions of the lead story): the closest
 * season with its portrait, name, match strength, what was alike and the biggest difference, and a link to the full
 * comparison in Game DNA. The lead story keeps the full layout above, with the next-closest seasons.
 */
export function PlayedLikeStrip({ view, gameId, playerNbaId, playerName }: { view: MatchView; gameId: string; playerNbaId: string; playerName: string }) {
  const weak = view.status === "nearest";
  if (!(view.status === "ok" || weak) || view.matches.length === 0) return null;
  const m = view.matches[0];
  const diff = (m.differences ?? [])[0];
  return (
    <div className="min-w-0" data-played-like data-match-weak={weak ? "true" : undefined}>
      {/* The same reveal as the lead story, smaller: portrait, name, season and team, percentile attached at the right. */}
      <Link href={`/player/${m.id}/${m.season}`} className="ix-row group relative -mx-2 grid min-w-0 grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-3 overflow-hidden rounded-xl px-2 py-2 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]" style={{ backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${teamColors(m.team)[0]} ${weak ? 16 : 32}%, transparent) 0%, color-mix(in srgb, ${teamColors(m.team)[0]} ${weak ? 4 : 8}%, transparent) 60%, transparent 95%)` }} aria-label={`${m.name}, ${m.seasonLabel} ${m.team}: closest to this game${m.resemblance != null ? `, ${ordinal(m.resemblance)} percentile, ${(weak ? NOT_CLOSE_SHORT : STRENGTH_LABEL[matchStrength(m.resemblance)!]).toLowerCase()}` : ""}. Open his ${m.seasonLabel} season.`} data-match-season-link data-featured-match data-match-reveal>
        <span className="w-full"><PlayerPhoto playerId={m.id} name={m.name} team={m.team} season={m.season} size={88} rounded="lg" decorative fluid /></span>
        <span className="min-w-0">
          <span className={`block text-[10.5px] font-semibold uppercase tracking-[0.1em] sm:text-[11px] ${weak ? "text-stone-light" : "text-court-orange-bright"}`} data-played-like-heading>{weak ? NOT_CLOSE_HEADING : "Played most like"}</span>
          <span className="name-fit-box ix-title masthead mt-0.5 block font-display text-[1.45rem] leading-[0.92] text-ink sm:text-[1.9rem]" data-match-name><FitName name={m.name} /></span>
          <span className="mt-1 flex items-center gap-x-1.5 whitespace-nowrap text-xs font-semibold text-ink-light sm:text-[13px]">
            <TeamLogo abbrev={m.team} season={m.season} size={16} />
            <span className="tabular" data-match-season>{m.seasonLabel}</span>
            <span className="text-stone">·</span>
            <span>{m.team}</span>
            <span aria-hidden="true" className="ix-arrow ml-0.5 text-stone">→</span>
          </span>
        </span>
        <span className="flex" data-featured-strength><Resemblance value={m.resemblance} size="md" weak={weak} /></span>
      </Link>
      <div className="mt-3 grid gap-2.5" data-match-why>
        <p className="border-l-2 border-[#8fd6b4]/50 pl-3 text-sm leading-snug text-ink-light" data-match-sentence={(m.similarities ?? []).length ? "similar" : "overall"}>
          <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8fd6b4]">In common</span>{resemblanceSentence(m, weak)}
        </p>
        {diff && (
          <p className="hidden border-l-2 border-[#f0a6a6]/50 pl-3 text-sm leading-snug text-ink-light sm:block" data-match-different={diff.feature}>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#f0a6a6]">Biggest difference</span>{diff.text}.
          </p>
        )}
      </div>
      <Link href={`/game/${gameId}?player=${playerNbaId}&match=${m.id}_${m.season}#played-like`} className="btn-quiet mt-3" aria-label={`Explore the full comparison: ${lastOf(playerName)}’s game against ${m.name}’s ${m.seasonLabel} season`} data-match-detail-link>
        Explore full comparison <span aria-hidden="true" className="ix-arrow">→</span>
      </Link>
    </div>
  );
}
