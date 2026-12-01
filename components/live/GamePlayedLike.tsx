"use client";

import { useEffect, useState } from "react";
import PlayedLike from "./PlayedLike";
import type { MatchView } from "@/lib/gameMatch/live";

export interface GameMatchEntry {
  playerId: string;
  name: string;
  team: string;
  pts: number | null;
  view: MatchView;
}

const LABEL: Record<string, { name: string; fmt: (v: number) => string }> = {
  pts_per_100_poss: { name: "Points per 100 possessions", fmt: (v) => v.toFixed(1) },
  usg_percent: { name: "Usage rate", fmt: (v) => `${v.toFixed(1)}%` },
  ts_percent: { name: "True shooting", fmt: (v) => `${(v * 100).toFixed(1)}%` },
  f_tr: { name: "Free throws per shot", fmt: (v) => v.toFixed(2) },
  percent_fga_from_x3p_range: { name: "Three-point share of shots", fmt: (v) => `${(v * 100).toFixed(0)}%` },
  ast_percent: { name: "Assist rate", fmt: (v) => `${v.toFixed(1)}%` },
  tov_percent: { name: "Turnover rate", fmt: (v) => `${v.toFixed(1)}%` },
  trb_percent: { name: "Rebound rate", fmt: (v) => `${v.toFixed(1)}%` },
  stl_percent: { name: "Steal rate", fmt: (v) => `${v.toFixed(1)}%` },
  blk_percent: { name: "Block rate", fmt: (v) => `${v.toFixed(1)}%` },
};

const pos = (z: number) => `${((Math.max(-3, Math.min(3, z)) + 3) / 6) * 100}%`;

/**
 * Game DNA's "Played most like": the same game-to-season match as the Daily story, for any eligible player in the
 * game, with the detail view: each feature's value in this game next to the matched season, both on the same
 * era-relative scale, and how much one game's sample lets that feature count.
 */
export default function GamePlayedLike({ gameId, entries }: { gameId: string; entries: GameMatchEntry[] }) {
  const usable = entries.filter((e) => e.view.status === "ok");
  const [sel, setSel] = useState(usable[0]?.playerId ?? null);
  const [matchKey, setMatchKey] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const p = q.get("player");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the starting player and match from the URL
    if (p && usable.some((e) => e.playerId === p)) setSel(p);
    else if (p) setMissing(true);
    setMatchKey(q.get("match"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const cur = usable.find((e) => e.playerId === sel) ?? usable[0];
  const missingNote = missing ? <p className="mt-3 rounded-xl bg-arena-panel/60 px-4 py-3 text-sm text-stone-light" data-match-missing>This player&rsquo;s game has no historical match: it was either too small a sample (a match needs 20 minutes and 8 shots) or no qualified season was close enough.</p> : null;
  if (!cur || cur.view.status !== "ok") {
    return (
      <>
        {missingNote}
        <p className="mt-3 text-sm text-stone">No game here had a convincing historical match with a large enough sample (at least 20 minutes and 8 field-goal attempts).</p>
      </>
    );
  }
  const view = cur.view;
  const mi = Math.max(0, view.matches.findIndex((m) => `${m.id}_${m.season}` === matchKey));
  const m = view.matches[mi] ?? view.matches[0];
  return (
    <div>
      {missingNote}
      {usable.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Player">
          {usable.map((e) => (
            <button key={e.playerId} type="button" aria-pressed={e.playerId === cur.playerId} onClick={() => { setSel(e.playerId); setMatchKey(null); }} className={`seg ${e.playerId === cur.playerId ? "seg-on" : ""}`}>
              {e.name.split(" ").slice(-1)[0]} <span className="ml-1 text-xs opacity-70 tabular">{e.team} · {e.pts ?? "—"}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mt-4 rounded-3xl bg-arena-panel/70 p-4 sm:p-5">
        <PlayedLike key={cur.playerId} view={view} gameId={gameId} playerNbaId={cur.playerId} compact playerName={cur.name} initialPick={mi} onPick={(i) => setMatchKey(`${view.matches[i].id}_${view.matches[i].season}`)} detailLink={false} />
      </div>

      <div className="mt-5 rounded-3xl bg-arena-panel/50 p-4 sm:p-5" data-match-detail>
        <p className="text-sm font-semibold text-ink">{cur.name} in this game vs. {m.name}&rsquo;s {m.seasonLabel} season{m.resemblance != null ? <span className="ml-2 font-normal text-stone-light">Style Resemblance <span className="font-semibold text-ink tabular">{m.resemblance}</span></span> : null}</p>
        <p className="mt-0.5 text-xs text-stone">One game against one historical season&rsquo;s averages: a different comparison from Compare Players&rsquo; season-to-season Style Match.</p>
        <p className="mt-0.5 text-xs text-stone">Both on the same scale: each against his own era (the season for {m.name}, 2025-26 for this game). The middle line is the league average for the era. A feature counts more when one game measures it well.</p>
        <div className="mt-3 flex gap-4 text-xs">
          <span className="text-ink-light"><span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-court-orange-bright align-middle" />This game</span>
          <span className="text-ink-light"><span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 rounded-full border-2 border-[var(--series-b)] align-middle" />{m.name.split(" ").slice(-1)[0]} {m.seasonLabel}</span>
        </div>
        <ul className="mt-3 divide-y divide-white/5">
          {m.rows.map((r) => (
            <li key={r.feature} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2 sm:grid-cols-[12rem_minmax(0,1fr)_11.5rem]">
              <span className="text-sm text-ink-light">{LABEL[r.feature]?.name ?? r.feature}</span>
              <span className="whitespace-nowrap text-right text-xs text-stone tabular sm:order-last">{LABEL[r.feature]?.fmt(r.gameRaw)} <span className="text-stone-light">vs</span> {LABEL[r.feature]?.fmt(r.seasonRaw)}<span className="ml-2 inline-block w-10 text-stone-light">{Math.round(r.weight * 100)}%</span></span>
              <span className="relative col-span-2 h-5 sm:col-span-1" role="img" aria-label={`${LABEL[r.feature]?.name}: this game ${LABEL[r.feature]?.fmt(r.gameRaw)}, ${m.name} ${LABEL[r.feature]?.fmt(r.seasonRaw)}`}>
                <span className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
                <span className="absolute top-0 h-full w-px bg-stone/50" style={{ left: "50%" }} />
                {/* the game's uncertainty band (one total standard deviation) */}
                <span className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-court-orange/25" style={{ left: pos(r.gameZ - r.sd), right: `calc(100% - ${pos(r.gameZ + r.sd)})` }} />
                <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--series-b)] bg-arena-bg" style={{ left: pos(r.seasonZ) }} />
                <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-court-orange-bright" style={{ left: pos(r.gameZ) }} />
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-stone">Percentages: each feature&rsquo;s share of the match, from how precisely this one game measured it. Shaded band: the range one game can plausibly vary. Ranked #{m.rank} of {view.pool.toLocaleString("en-US")} qualified seasons (one per player shown). <a href="/methodology#daily-dna-match" className="underline underline-offset-2">How the match works</a></p>
      </div>
    </div>
  );
}
