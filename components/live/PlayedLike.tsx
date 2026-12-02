"use client";

import Link from "next/link";
import { useState } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import type { MatchCard, MatchView } from "@/lib/gameMatch/live";
import type { MatchPoint } from "@/lib/gameMatch/model";
import { matchStrength, STRENGTH_LABEL } from "@/lib/gameMatch/strength";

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
 * Style Resemblance as what it is: a percentile against reference games (each game against its own player's
 * season), never a "% similar". Hidden when it can't be computed (never a placeholder number).
 */
function Resemblance({ value, size = "lg" }: { value: number | null; size?: "lg" | "sm" | "inline" }) {
  if (value == null) return null;
  const label = `Style Resemblance: ${ordinal(value)} percentile`;
  if (size === "inline")
    return (
      <span className="mt-1.5 inline-flex items-baseline gap-1.5 rounded-lg border border-court-orange/50 bg-court-orange/10 px-2 py-0.5" data-match-resemblance={value} aria-label={label}>
        <span className="font-display text-xl leading-none text-ink tabular">{ordinal(value)}</span>
        <span className="whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.04em] text-court-orange-bright">percentile match</span>
      </span>
    );
  return size === "lg" ? (
    <span className="flex shrink-0 flex-col items-center justify-center rounded-2xl border border-court-orange/50 bg-court-orange/10 px-2 py-1.5 text-center sm:px-3 sm:py-2" data-match-resemblance={value} aria-label={label}>
      <span className="font-display text-3xl leading-none text-ink tabular sm:text-4xl">{ordinal(value)}</span>
      <span className="mt-1 text-[9px] font-semibold uppercase leading-tight tracking-[0.08em] text-court-orange-bright sm:text-[10px]">Percentile<br />match</span>
    </span>
  ) : (
    <span className="shrink-0 text-right" data-match-resemblance={value} aria-label={label}>
      <span className="block font-display text-xl leading-none text-ink tabular">{ordinal(value)}</span>
      <span className="block text-[9.5px] font-semibold uppercase tracking-[0.06em] text-stone">percentile</span>
    </span>
  );
}

/**
 * The short version on the card: the two most informative similarities and the single biggest difference, one plain
 * statement each (ranked in lib/gameMatch/model.ts explain()). The numbers live in the full comparison; each statement
 * carries them as a tooltip and for screen readers.
 */
function WhyList({ m, gameWho }: { m: MatchCard; gameWho: string }) {
  const sims = (m.similarities ?? []).slice(0, 2);
  const diff = (m.differences ?? [])[0];
  const seasonWho = `${lastOf(m.name)} ${m.seasonLabel}`;
  if (!sims.length && !diff && !(m.closest ?? []).length) {
    return <ul className="mt-3 space-y-1 text-sm leading-snug text-ink-light" data-match-reasons>{m.reasons.slice(0, 2).map((r) => <li key={r}>{r}</li>)}</ul>;
  }
  const values = (p: MatchPoint) => `${gameWho}: ${p.game}. ${seasonWho}: ${p.season}.`;
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-2" data-match-why>
      {sims.length === 0 ? (
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5eead4]">Why he&rsquo;s the closest</p>
          <p className="mt-1.5 text-[15px] leading-snug text-ink-light" data-match-similar-none>
            His overall statistical profile was relatively close to {lastOf(m.name)}&rsquo;s season, although no single part of their games matched especially closely.
          </p>
          {(m.closest ?? []).length > 0 && (
            <ul className="mt-2 space-y-1 text-[13px] leading-snug text-stone-light" data-match-closest>
              {m.closest.map((p) => (
                <li key={p.feature} data-match-closest-item={p.feature}>
                  <span className="text-ink-light">Nearest: {p.text}</span> <span className="tabular">({gameWho} {p.game}; {seasonWho} {p.season})</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5eead4]">Why they match</p>
          <ul className="mt-1.5 space-y-1" data-match-similar>
            {sims.map((p) => (
              <li key={p.feature} className="flex gap-2 text-[15px] leading-snug text-ink" title={values(p)}>
                <span aria-hidden="true" className="text-[#5eead4]">•</span>
                <span>{p.text}<span className="sr-only"> ({values(p)})</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {diff && (
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#f0a6a6]">Biggest difference</p>
          <p className="mt-1.5 flex gap-2 text-[15px] leading-snug text-ink" data-match-different={diff.feature} title={values(diff)}>
            <span aria-hidden="true" className="text-[#f0a6a6]">•</span>
            <span>{diff.text}<span className="sr-only"> ({values(diff)})</span></span>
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
      <Link href={`/player/${m.id}/${m.season}`} className="ix-card group -m-1.5 flex min-w-0 items-center gap-3 rounded-xl p-1.5 sm:gap-4" aria-label={`${m.name}, ${m.seasonLabel} ${m.team}: ${RANK_LABEL[pick] ?? `#${pick + 1}`} to this game${m.resemblance != null ? `, Style Resemblance ${ordinal(m.resemblance)} percentile` : ""}. Open his ${m.seasonLabel} season.`} data-match-season-link>
        <span className="w-16 shrink-0 sm:w-24"><PlayerPhoto playerId={m.id} name={m.name} team={m.team} season={m.season} size={96} rounded="lg" decorative fluid /></span>
        <span className="min-w-0 flex-1">
          <span className="block whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-light" data-match-kind={explainable ? "explainable" : "overall"}>{pick === 0 && !explainable ? "Closest overall profile" : RANK_LABEL[pick] ?? `#${pick + 1}`}</span>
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
      {m.resemblance != null && (
        <p className="mt-2.5 text-[13px] leading-snug text-stone-light" data-resemblance-meaning>
          <span className="font-semibold text-ink-light" data-match-strength={matchStrength(m.resemblance) ?? undefined}>{STRENGTH_LABEL[matchStrength(m.resemblance)!]}.</span> {resemblanceMeaning(m.resemblance)}
        </p>
      )}
      <WhyList m={m} gameWho={playerName ? `${lastOf(playerName)}, this game` : "This game"} />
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
            <div className={`grid min-w-0 gap-2 grid-cols-1 ${view.matches.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`} role="group" aria-label="Closest matches: pick one to compare below">
              {view.matches.map((x, i) => (
                <button
                  key={`${x.id}_${x.season}`}
                  type="button"
                  aria-pressed={i === pick}
                  onClick={() => setPick(i)}
                  className={`group flex min-h-12 min-w-0 items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${i === pick ? "border-court-orange bg-court-orange/15" : "border-line bg-arena-bg/40 [@media(hover:hover)]:hover:border-line-strong [@media(hover:hover)]:hover:bg-arena-panel-strong"}`}
                  data-match-option={i}
                >
                  <span className="w-9 shrink-0"><PlayerPhoto playerId={x.id} name={x.name} team={x.team} size={36} rounded="lg" decorative /></span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[13px] font-semibold leading-tight ${i === pick ? "text-ink" : "text-ink-light group-hover:text-ink"}`}>{x.name}</span>
                    <span className="block truncate text-[11px] text-stone tabular">{RANK_LABEL[i]} · {x.seasonLabel}</span>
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
          <p className="mt-1 text-[11.5px] leading-snug text-stone">This one game against the season-long profiles of {view.pool.toLocaleString("en-US")} qualified seasons, 1996-97 to 2025-26.</p>
          <details className="mt-2 text-[11.5px] leading-snug text-stone" data-resemblance-help>
            <summary className="inline-flex min-h-8 cursor-pointer items-center text-stone-light underline decoration-dotted underline-offset-2">What does the percentile mean?</summary>
            <p className="mt-1">A percentile, not a percent similar. Our reference: real 2025-26 games, each measured against that same player&rsquo;s own season. A 99th percentile match means this game sat closer to the matched season than 99% of those games sat to their own player&rsquo;s season. It doesn&rsquo;t mean 99% identical or equally talented, it isn&rsquo;t a rank among the seasons, and it isn&rsquo;t a probability. The closest of about 10,000 seasons is usually in the high 90s, so close numbers don&rsquo;t make two players the same. <a href="/methodology#daily-dna-match" className="underline underline-offset-2">How this works</a></p>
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
                    <Link href={`/player/${x.id}/${x.season}`} className="ix-card group flex min-h-14 min-w-0 items-center gap-2.5 rounded-xl bg-arena-bg/40 px-2.5 py-2" aria-label={`${x.name}, ${x.seasonLabel} ${x.team}: ${RANK_LABEL[i + 1]} to this game${x.resemblance != null ? `, Style Resemblance ${ordinal(x.resemblance)} percentile` : ""}. Open his season.`} data-match-option={i + 1}>
                      <span className="w-9 shrink-0 min-[360px]:w-10"><PlayerPhoto playerId={x.id} name={x.name} team={x.team} size={40} rounded="lg" decorative /></span>
                      <span className="min-w-0 flex-1">
                        <span className="ix-title block text-[13.5px] font-semibold leading-tight text-ink-light [overflow-wrap:break-word]">{x.name}</span>
                        <span className="block truncate text-[11px] text-stone tabular">{RANK_LABEL[i + 1]} · {x.seasonLabel} · {x.team}</span>
                        {x.resemblance != null && <span className="block truncate text-[11px] text-stone-light" data-match-strength={matchStrength(x.resemblance) ?? undefined}>{STRENGTH_LABEL[matchStrength(x.resemblance)!]}</span>}
                      </span>
                      <Resemblance value={x.resemblance} size="sm" />
                      <span aria-hidden="true" className="ix-arrow hidden text-xs text-stone min-[360px]:inline">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          {view.matches.length > 1 && <p className="mt-2 text-[11.5px] leading-snug text-stone" data-match-alt-note>The next closest players by the same model, each with its own percentile. Lower means further from this game.</p>}
          {fewer && <p className="mt-2 text-xs text-stone" data-match-fewer>{fewer}</p>}
        </div>
      </div>
    </div>
  );
}
