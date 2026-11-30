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
 * aria-pressed); the featured match itself is a link to that exact season. Nothing is shown when the game had too
 * small a sample: the story stays as it is.
 */
export default function PlayedLike({ view, gameId, playerNbaId, compact = false, initialPick = 0, onPick, detailLink = true }: { view: MatchView; gameId: string; playerNbaId: string; compact?: boolean; initialPick?: number; onPick?: (i: number) => void; detailLink?: boolean }) {
  const [pickState, setPickState] = useState<number | null>(null);
  const pick = pickState ?? initialPick;
  const setPick = (i: number) => {
    setPickState(i);
    onPick?.(i);
  };
  if (view.status !== "ok" || view.matches.length === 0) return null;
  const m = view.matches[Math.min(pick, view.matches.length - 1)];
  const detailHref = `/game/${gameId}?player=${playerNbaId}&match=${m.id}_${m.season}#played-like`;
  return (
    <div className={compact ? "" : "border-t border-white/5 px-5 pb-5 pt-4 sm:px-6"} data-played-like>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">His game played most like</p>
        <p className="text-[11px] text-stone">Based on this one game, against {view.pool.toLocaleString("en-US")} qualified seasons, 1996-97 to 2025-26</p>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-stretch">
        {/* Featured match: the whole card opens that exact historical season */}
        <div key={`${m.id}_${m.season}`} className="ix-card arrive relative flex min-w-0 items-center gap-4 rounded-2xl bg-arena-bg/60 p-3 pr-4" data-match-primary>
          <div className="w-[5.5rem] shrink-0 sm:w-24">
            <PlayerPhoto playerId={m.id} name={m.name} team={m.team} size={96} rounded="lg" decorative fluid />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-light">{RANK_LABEL[pick] ?? `#${pick + 1}`}</p>
            <p className="ix-title masthead truncate font-display text-2xl leading-none text-ink sm:text-3xl" data-match-name>{m.name}</p>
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

        {view.matches.length > 1 && (
          <div className="flex min-w-0 gap-2 md:flex-col md:justify-center" role="group" aria-label="Other close matches">
            {view.matches.map((x, i) => (
              <button
                key={`${x.id}_${x.season}`}
                type="button"
                aria-pressed={i === pick}
                onClick={() => setPick(i)}
                className={`group flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition-colors duration-150 active:scale-[0.98] md:w-56 md:flex-none ${i === pick ? "border-court-orange bg-court-orange/15" : "border-line bg-arena-bg/40 [@media(hover:hover)]:hover:border-line-strong [@media(hover:hover)]:hover:bg-arena-panel-strong"}`}
                data-match-option={i}
              >
                <span className="w-9 shrink-0"><PlayerPhoto playerId={x.id} name={x.name} team={x.team} size={36} rounded="lg" decorative /></span>
                <span className="min-w-0">
                  <span className={`block truncate text-[13px] font-semibold leading-tight ${i === pick ? "text-ink" : "text-ink-light group-hover:text-ink"}`}>{x.name}</span>
                  <span className="block text-[11px] text-stone tabular">{RANK_LABEL[i]} · {x.seasonLabel}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone">
        <span>Game-level stats against season-long profiles; not a claim the players are alike overall.</span>
        {detailLink && <Link href={detailHref} className="link-accent inline-flex min-h-11 items-center text-xs font-medium">See the game next to {m.name.split(" ").slice(-1)[0]}&rsquo;s season <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>}
      </p>
    </div>
  );
}
