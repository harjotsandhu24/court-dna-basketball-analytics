"use client";

import Link from "next/link";
import { useState } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import type { MatchCard, MatchView } from "@/lib/gameMatch/live";
import type { MatchPoint } from "@/lib/gameMatch/model";
import { closenessSentence, matchStrength, STRENGTH_LABEL, STRENGTH_WORD } from "@/lib/gameMatch/strength";

const RANK_LABEL = ["Closest match", "#2", "#3"];
const lastOf = (full: string) => full.trim().split(/\s+/).filter((p) => !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(p)).slice(-1)[0] ?? full;

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
export function ordinal(n: number): string {
  const t = n % 100;
  const suf = t >= 11 && t <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${suf}`;
}

/** One plain sentence for a percentile (wording fixed by the calibration: share of reference games that were farther). */
export function resemblanceMeaning(p: number): string {
  if (p >= 95) return "Unusually close compared with our reference games.";
  if (p >= 85) return "Closer than most of our reference games.";
  if (p >= 77) return "Closer than about three in four of our reference games.";
  return "The closest available, but below our bar for a strong match.";
}

/**
 * Match strength as a plain word ("Close match"); the number behind it is explained in a sentence beside it
 * (closenessSentence), never shown bare as "89th percentile". Hidden when it can't be computed (never a placeholder).
 */
function Resemblance({ value, size = "lg" }: { value: number | null; size?: "lg" | "sm" | "inline" }) {
  if (value == null) return null;
  const s = matchStrength(value)!;
  const label = `${STRENGTH_LABEL[s]} (match strength ${value} of 100)`;
  if (size === "inline")
    return (
      <span className="mt-1.5 inline-flex max-w-full items-baseline rounded-lg border border-court-orange/50 bg-court-orange/10 px-2 py-0.5" data-match-resemblance={value} data-match-strength={s} aria-label={label}>
        <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.06em] text-court-orange-bright">{STRENGTH_LABEL[s]}</span>
      </span>
    );
  return size === "lg" ? (
    <span className="flex w-[6.5rem] shrink-0 flex-col items-center justify-center rounded-2xl border border-court-orange/50 bg-court-orange/10 px-2 py-2 text-center" data-match-resemblance={value} data-match-strength={s} aria-label={label}>
      <span className="font-display text-2xl leading-none text-ink">{STRENGTH_WORD[s]}</span>
      <span className="mt-1 text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-court-orange-bright">match</span>
    </span>
  ) : (
    <span className="shrink-0 text-right" data-match-resemblance={value} data-match-strength={s} aria-label={label}>
      <span className="block whitespace-nowrap text-[12px] font-semibold leading-none text-ink">{STRENGTH_WORD[s]}</span>
      <span className="block text-[9.5px] font-semibold uppercase tracking-[0.06em] text-stone">match</span>
    </span>
  );
}

/**
 * The card's one-line summary (the full comparison page has every value): explainable matches name their two best
 * similarities in one sentence; overall-profile matches say so plainly. Pure, so the copy can be tested.
 */
export function resemblanceSentence(m: Pick<MatchCard, "similarities">): string {
  const nouns = (m.similarities ?? []).slice(0, 2).map((p) => p.text.replace(/^Similar /, ""));
  if (!nouns.length) return "Close across the board, with no single stat standing out.";
  return `Similar ${nouns.join(" and ")}.`;
}

/** The headline insight: "Barnes played most like 2021-22 DeMar DeRozan." (or "#2: …" for the next closest). Pure. */
export function playedLikeHeadline(gameLast: string | null, m: Pick<MatchCard, "name" | "seasonLabel">, rank: number): string {
  const who = `${m.seasonLabel} ${m.name}`;
  if (rank === 0) return gameLast ? `${gameLast} played most like ${who}.` : `This game played most like ${who}.`;
  return `${rank === 1 ? "Second" : "Third"} closest: ${who}.`;
}

/** One sentence on the resemblance, then the single biggest difference. Values are in a tooltip / screen-reader text. */
function WhyList({ m, gameWho, gameLast, rank }: { m: MatchCard; gameWho: string; gameLast: string | null; rank: number }) {
  const diff = (m.differences ?? [])[0];
  const seasonWho = `${lastOf(m.name)} ${m.seasonLabel}`;
  const values = (p: MatchPoint) => `${gameWho}: ${p.game}. ${seasonWho}: ${p.season}.`;
  const sims = (m.similarities ?? []).slice(0, 2);
  return (
    <div className="mt-3 space-y-3" data-match-why>
      <div>
        <p className="text-[15px] font-semibold leading-snug text-ink sm:text-base" data-match-headline>{playedLikeHeadline(gameLast, m, rank).replace(/(\d{4})-(\d{2})/g, "$1\u2011$2") /* keep "2021-22" on one line */}</p>
        <p className="mt-0.5 text-[15px] leading-snug text-ink-light sm:text-base" data-match-sentence={sims.length ? "similar" : "overall"} title={sims.map(values).join(" ") || undefined}>
          {resemblanceSentence(m)}
          {sims.length > 0 && <span className="sr-only"> ({sims.map(values).join(" ")})</span>}
        </p>
        {m.resemblance != null && <p className="mt-1.5 text-[13px] leading-snug text-stone-light" data-match-closeness>{closenessSentence(m.resemblance, `${lastOf(m.name)}’s ${m.seasonLabel}`)}</p>}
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
export default function PlayedLike({ view, gameId, playerNbaId, playerName, compact = false, initialPick = 0, onPick, detailLink = true }: { view: MatchView; gameId: string; playerNbaId: string; playerName?: string; compact?: boolean; initialPick?: number; onPick?: (i: number) => void; detailLink?: boolean }) {
  const [pickState, setPickState] = useState<number | null>(null);
  const pick = compact ? pickState ?? initialPick : 0;
  const setPick = (i: number) => {
    setPickState(i);
    onPick?.(i);
  };
  if (view.status !== "ok" || view.matches.length === 0) return null;
  const m = view.matches[Math.min(pick, view.matches.length - 1)];
  const detailHref = `/game/${gameId}?player=${playerNbaId}&match=${m.id}_${m.season}#played-like`;
  const fewer = view.matches.length < 3 ? (view.matches.length === 1 ? "No other eligible historical player to show." : "No third eligible historical player to show.") : null;
  const explainable = (m.similarities ?? []).length > 0;

  const primary = (
    <div key={`${m.id}_${m.season}`} className="arrive min-w-0 rounded-2xl bg-arena-bg/60 p-3 sm:p-4" data-match-primary>
      {/* Photo, name, team and season: one link to that historical season */}
      <Link href={`/player/${m.id}/${m.season}`} className="ix-card group -m-1.5 flex min-w-0 items-center gap-3 rounded-xl p-1.5 sm:gap-4" aria-label={`${m.name}, ${m.seasonLabel} ${m.team}: ${RANK_LABEL[pick] ?? `#${pick + 1}`} to this game${m.resemblance != null ? `, ${STRENGTH_LABEL[matchStrength(m.resemblance)!].toLowerCase()}` : ""}. Open his ${m.seasonLabel} season.`} data-match-season-link>
        <span className="w-16 shrink-0 min-[360px]:w-20 sm:w-24"><PlayerPhoto playerId={m.id} name={m.name} team={m.team} season={m.season} size={96} rounded="lg" decorative fluid /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-light" data-match-kind={explainable ? "explainable" : "overall"}>{pick === 0 && !explainable ? "Closest overall match" : RANK_LABEL[pick] ?? `#${pick + 1}`}</span>
          <span className="ix-title masthead block font-display text-[1.375rem] leading-none text-ink [overflow-wrap:break-word] sm:text-3xl" data-match-name>{m.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 whitespace-nowrap text-sm text-ink-light">
            <TeamLogo abbrev={m.team} season={m.season} size={18} />
            <span className="tabular" data-match-season>{m.seasonLabel}</span>
            <span className="text-stone">·</span>
            <span>{m.team}</span>
            <span aria-hidden="true" className="ix-arrow ml-1 text-xs text-stone">→</span>
          </span>
          <span className="block sm:hidden"><Resemblance value={m.resemblance} size="inline" /></span>
        </span>
        <span className="hidden sm:flex"><Resemblance value={m.resemblance} /></span>
      </Link>
      <WhyList m={m} gameWho={playerName ? `${lastOf(playerName)}, this game` : "This game"} gameLast={playerName ? lastOf(playerName) : null} rank={pick} />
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
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">His game played most like</p>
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

  return (
    <div className="border-t border-white/5 px-5 pb-5 pt-4 sm:px-6 xl:px-8" data-played-like>
      <div className="grid gap-4 xl:grid-cols-[13rem_minmax(0,1fr)_minmax(0,19rem)] xl:items-start xl:gap-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">His game played most like</p>
          <p className="mt-1 text-[11.5px] leading-snug text-stone">This one game, compared with {view.pool.toLocaleString("en-US")} NBA player seasons since 1996-97 (each with 20+ games).</p>
          <details className="mt-2 text-[11.5px] leading-snug text-stone" data-resemblance-help>
            <summary className="inline-flex min-h-8 cursor-pointer items-center text-stone-light underline decoration-dotted underline-offset-2">How the match works</summary>
            <p className="mt-1">We line up this game&rsquo;s box score (scoring, shooting, threes, free throws, passing, rebounding, steals, blocks and turnovers) against each past season&rsquo;s averages, each measured against the league of its own era. Stats that one game measures reliably count more, and points alone never decide it. The closest season is shown first; the next two are other players.</p>
            <p className="mt-1.5">Match strength compares this game with a normal night. Players rarely look exactly like their own season in one game, so a match is &ldquo;close&rdquo; when this game looked more like the matched season than 85% of NBA games look like the player&rsquo;s own season (&ldquo;very close&rdquo; 95%, &ldquo;fair&rdquo; 77%). It isn&rsquo;t a percent identical, a talent ranking or a probability, and it is a different measure from Compare&rsquo;s Style Match, which compares two whole seasons. <a href="/methodology#daily-dna-match" className="underline underline-offset-2">Full method</a></p>
          </details>
        </div>
        {primary}
        <div className="min-w-0" data-match-alternatives>
          {view.matches.length > 1 && (
            <>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">Next closest</p>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                {view.matches.slice(1).map((x, i) => (
                  <li key={`${x.id}_${x.season}`} className="min-w-0">
                    <Link href={`/player/${x.id}/${x.season}`} className="ix-card group flex min-h-14 min-w-0 items-center gap-2.5 rounded-xl bg-arena-bg/40 px-2.5 py-2" aria-label={`${x.name}, ${x.seasonLabel} ${x.team}: ${RANK_LABEL[i + 1]} to this game${x.resemblance != null ? `, ${STRENGTH_LABEL[matchStrength(x.resemblance)!].toLowerCase()}` : ""}. Open his season.`} data-match-option={i + 1}>
                      <span className="w-9 shrink-0 min-[360px]:w-10"><PlayerPhoto playerId={x.id} name={x.name} team={x.team} season={x.season} size={40} rounded="lg" decorative /></span>
                      <span className="min-w-0 flex-1">
                        <span className="ix-title block text-[13.5px] font-semibold leading-tight text-ink-light [overflow-wrap:break-word]">{x.name}</span>
                        <span className="flex flex-wrap items-center gap-x-1 text-[11px] leading-tight text-stone tabular"><span className="whitespace-nowrap">{RANK_LABEL[i + 1]} · {x.seasonLabel} ·</span><span className="inline-flex items-center gap-0.5 whitespace-nowrap"><TeamLogo abbrev={x.team} season={x.season} size={13} />{x.team}</span></span>
                      </span>
                      <Resemblance value={x.resemblance} size="sm" />
                      <span aria-hidden="true" className="ix-arrow hidden text-xs text-stone min-[360px]:inline">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          {fewer && <p className="mt-2 text-xs text-stone" data-match-fewer>{fewer}</p>}
        </div>
      </div>
    </div>
  );
}
