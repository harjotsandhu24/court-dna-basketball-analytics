"use client";

import Link from "next/link";
import { useState } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import type { MatchView } from "@/lib/gameMatch/live";

const RANK_LABEL = ["Closest match", "#2", "#3"];

/**
 * "His game played most like": the closest historical player-season to this one game, plus up to two alternatives that
 * passed the closeness threshold. Picking an alternative swaps the featured match and its reasons in place (buttons with
 * aria-pressed) in Game DNA; on DNA Daily the closest stays featured and each other close season is its own link.
 * The featured match itself is a link to that exact season. Nothing is shown when the game had too
 * small a sample: the story stays as it is.
 */
export default function PlayedLike({ view, gameId, playerNbaId, compact = false, initialPick = 0, onPick, detailLink = true }: { view: MatchView; gameId: string; playerNbaId: string; compact?: boolean; initialPick?: number; onPick?: (i: number) => void; detailLink?: boolean }) {
  const [pickState, setPickState] = useState<number | null>(null);
  // The Daily story always features the closest match; only Game DNA's compact view lets you swap it in place.
  const pick = compact ? pickState ?? initialPick : 0;
  const setPick = (i: number) => {
    setPickState(i);
    onPick?.(i);
  };
  if (view.status !== "ok" || view.matches.length === 0) return null;
  const m = view.matches[Math.min(pick, view.matches.length - 1)];
  const detailHref = `/game/${gameId}?player=${playerNbaId}&match=${m.id}_${m.season}#played-like`;
  const intro = (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">His game played most like</p>
      <p className="mt-1 text-[11px] leading-snug text-stone">{compact ? <>Based on this one game, against {view.pool.toLocaleString("en-US")} qualified seasons, 1996-97 to 2025-26</> : <>One game compared with the season-long profiles of {view.pool.toLocaleString("en-US")} qualified seasons, 1996-97 to 2025-26.</>}</p>
    </div>
  );
  const foot = (
    <>
      {compact && <span>One game&rsquo;s stats against season-long profiles; not a claim the players are alike overall.</span>}
      {detailLink && <Link href={detailHref} className="link-accent inline-flex min-h-11 items-center text-xs font-medium" data-match-detail-link>Compare the game with {m.name.split(" ").slice(-1)[0]}&rsquo;s season <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>}
    </>
  );
  return (
    <div className={compact ? "" : "border-t border-white/5 px-5 pb-5 pt-4 sm:px-6 xl:px-8"} data-played-like>
      <div className={`grid gap-3 ${compact ? "" : "xl:grid-cols-[14rem_minmax(0,36rem)_minmax(0,1fr)] xl:items-stretch xl:gap-5"}`}>
        <div className={compact ? "" : "xl:flex xl:flex-col xl:justify-between xl:py-1"}>
          {intro}
          {!compact && <p className="mt-3 hidden flex-col items-start gap-1 text-[11px] leading-snug text-stone xl:flex">{foot}</p>}
        </div>
        {/* Featured match: the whole card opens that exact historical season */}
        <div key={`${m.id}_${m.season}`} className="ix-card arrive relative flex min-w-0 items-center gap-4 rounded-2xl bg-arena-bg/60 p-3 pr-4" data-match-primary>
          <div className="w-[5.5rem] shrink-0 sm:w-24">
            <PlayerPhoto playerId={m.id} name={m.name} team={m.team} size={96} rounded="lg" decorative fluid />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-light">{RANK_LABEL[pick] ?? `#${pick + 1}`}</p>
            <p className="ix-title masthead font-display text-2xl leading-none text-ink [overflow-wrap:anywhere] sm:text-3xl" data-match-name>{m.name}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-light">
              <TeamLogo abbrev={m.team} season={m.season} size={18} />
              <span className="tabular" data-match-season>{m.seasonLabel}</span>
              <span className="text-stone">·</span>
              <span>{m.team}</span>
            </p>
            <ul className="mt-1.5 space-y-0.5 text-[13px] leading-snug text-stone-light" data-match-reasons>
              {m.reasons.map((r) => <li key={r}>{r}</li>)}
            </ul>
          </div>
          <span className="ix-cta hidden shrink-0 self-end text-xs font-semibold text-stone-light sm:block" aria-hidden="true">His season <span className="ix-arrow">→</span></span>
          <Link href={`/player/${m.id}/${m.season}`} className="ix-hit rounded-2xl" aria-label={`Open ${m.name}'s ${m.seasonLabel} season (${RANK_LABEL[pick] ?? `#${pick + 1}`} to this game)`} />
        </div>

        {/* Daily: the other close seasons, each listed once (never the closest again), each opening its own season. */}
        {!compact && view.matches.length > 1 && (
          <div className="min-w-0 self-center" data-match-alternatives>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">Also close</p>
            <ul className={`grid gap-2 ${view.matches.length === 3 ? "sm:grid-cols-2 xl:grid-cols-1" : ""}`}>
              {view.matches.slice(1).map((x, i) => (
                <li key={`${x.id}_${x.season}`} className="ix-card relative flex min-h-12 min-w-0 items-center gap-2 rounded-xl bg-arena-bg/40 px-2 py-1.5" data-match-option={i + 1}>
                  <span className="w-9 shrink-0"><PlayerPhoto playerId={x.id} name={x.name} team={x.team} size={36} rounded="lg" decorative /></span>
                  <span className="min-w-0 flex-1">
                    <span className="ix-title block truncate text-[13px] font-semibold leading-tight text-ink-light">{x.name}</span>
                    <span className="block truncate text-[11px] text-stone tabular">{RANK_LABEL[i + 1]} · {x.seasonLabel} · {x.team}</span>
                  </span>
                  <span aria-hidden="true" className="ix-arrow text-xs text-stone">→</span>
                  <Link href={`/player/${x.id}/${x.season}`} className="ix-hit rounded-xl" aria-label={`Open ${x.name}'s ${x.seasonLabel} season (${RANK_LABEL[i + 1]} to this game)`} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {compact && view.matches.length > 1 && (
          <div className={`grid min-w-0 content-center gap-2 grid-cols-1 ${view.matches.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"} ${compact ? "" : "xl:grid-cols-1"}`} role="group" aria-label="Close matches: pick one to see it above">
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
                <span className="min-w-0">
                  <span className={`block truncate text-[13px] font-semibold leading-tight ${i === pick ? "text-ink" : "text-ink-light group-hover:text-ink"}`}>{x.name}</span>
                  <span className="block truncate text-[11px] text-stone tabular">{RANK_LABEL[i]} · {x.seasonLabel}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      <p className={`mt-2 flex flex-wrap items-center justify-between gap-x-3 text-[11px] text-stone ${compact ? "" : "xl:hidden"}`}>{foot}</p>
    </div>
  );
}
