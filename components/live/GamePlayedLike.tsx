"use client";

import { useEffect, useState } from "react";
import { SEASON_MIN, seasonLabel } from "@/lib/config";
import PlayedLike from "./PlayedLike";
import WhyThisMatch from "./WhyThisMatch";
import type { MatchView } from "@/lib/gameMatch/live";
import { surname } from "@/lib/names";

export interface GameMatchEntry {
  playerId: string;
  name: string;
  team: string;
  pts: number | null;
  view: MatchView;
}

/** Each feature: name, what it measures, how to read a higher value (not every higher number is better), and format. */
const LABEL: Record<string, { name: string; what: string; read: string; fmt: (v: number) => string; diff: (d: number) => string }> = {
  pts_per_100_poss: { name: "Scoring rate", what: "Points per 100 possessions", read: "Higher: more scoring", fmt: (v) => v.toFixed(1), diff: (d) => `${Math.abs(d).toFixed(1)} per 100` },
  usg_percent: { name: "Usage", what: "Share of team plays he finished", read: "Role size, not quality", fmt: (v) => `${v.toFixed(1)}%`, diff: (d) => `${Math.abs(d).toFixed(1)} pct pts` },
  ts_percent: { name: "True shooting", what: "Points per shot, free throws included", read: "Higher: more efficient", fmt: (v) => `${(v * 100).toFixed(1)}%`, diff: (d) => `${Math.abs(d * 100).toFixed(1)} pct pts` },
  f_tr: { name: "Free-throw rate", what: "Free throws per shot", read: "Style; more is usually helpful", fmt: (v) => v.toFixed(2), diff: (d) => Math.abs(d).toFixed(2) },
  percent_fga_from_x3p_range: { name: "Three-point share", what: "Share of his shots from three", read: "Shot style, not quality", fmt: (v) => `${(v * 100).toFixed(0)}%`, diff: (d) => `${Math.abs(d * 100).toFixed(0)} pct pts` },
  ast_percent: { name: "Assist rate", what: "Teammates' baskets he assisted", read: "Higher: more playmaking", fmt: (v) => `${v.toFixed(1)}%`, diff: (d) => `${Math.abs(d).toFixed(1)} pct pts` },
  tov_percent: { name: "Turnover rate", what: "Turnovers per 100 plays", read: "Lower is better", fmt: (v) => `${v.toFixed(1)}%`, diff: (d) => `${Math.abs(d).toFixed(1)} pct pts` },
  trb_percent: { name: "Rebound rate", what: "Available rebounds he grabbed", read: "Depends on position", fmt: (v) => `${v.toFixed(1)}%`, diff: (d) => `${Math.abs(d).toFixed(1)} pct pts` },
  stl_percent: { name: "Steal rate", what: "Opponent possessions ending in his steal", read: "Higher: more steals", fmt: (v) => `${v.toFixed(1)}%`, diff: (d) => `${Math.abs(d).toFixed(1)} pct pts` },
  blk_percent: { name: "Block rate", what: "Opponents' twos he blocked", read: "Higher: more blocks", fmt: (v) => `${v.toFixed(1)}%`, diff: (d) => `${Math.abs(d).toFixed(1)} pct pts` },
};

const pos = (z: number) => `${((Math.max(-3, Math.min(3, z)) + 3) / 6) * 100}%`;

/**
 * Game DNA's "Played most like": the same game-to-season match as the Daily story, for any eligible player in the
 * game, with the detail view: each feature's value in this game next to the matched season, both on the same
 * era-relative scale, and how much one game's sample lets that feature count.
 */
export default function GamePlayedLike({ gameId, entries }: { gameId: string; entries: GameMatchEntry[] }) {
  // Qualifying matches, plus eligible players whose closest season isn't a close match (shown as such). The first
  // qualifying player is still the default.
  const usable = entries.filter((e) => e.view.status === "ok" || e.view.status === "nearest");
  const first = usable.find((e) => e.view.status === "ok") ?? usable[0];
  const [sel, setSel] = useState(first?.playerId ?? null);
  const [matchKey, setMatchKey] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const p = q.get("player");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the starting player and match from the URL
    if (p && usable.some((e) => e.playerId === p)) setSel(p);
    else if (p) setMissing(true);
    setMatchKey(q.get("match"));
    // Arriving at this section on purpose (a "#played-like" link, or Back after leaving from here): land on it once the
    // section has rendered. A plain game link has no hash and never scrolls here (Dec 14 navigation audit).
    if (window.location.hash === "#played-like") {
      const id = window.setTimeout(() => document.getElementById("played-like")?.scrollIntoView({ block: "start" }), 0);
      return () => window.clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Keep the chosen player, match and this section in the address (replacing the entry, not adding one), so Back from a
  // season opened here returns to the same comparison instead of the top of the page or the box score.
  const remember = (playerId: string, key: string | null) => {
    const q = new URLSearchParams(window.location.search);
    q.set("player", playerId);
    if (key) q.set("match", key);
    else q.delete("match");
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?${q.toString()}#played-like`);
  };
  const cur = usable.find((e) => e.playerId === sel) ?? first;
  const missingNote = missing ? <p className="mt-3 rounded-xl bg-arena-panel/60 px-4 py-3 text-sm text-stone-light" data-match-missing>No historical comparison is listed for this player here: Game DNA lists the game&rsquo;s top scorers who played 20+ minutes (a match also needs 8 shots). That says nothing about how unusual his game was.</p> : null;
  if (!cur || (cur.view.status !== "ok" && cur.view.status !== "nearest")) {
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
  // Tags from the same explanation as "Why this match?" (gsr-8): shared tendency, close number, meaningful difference.
  const shared = new Set((m.why?.tendencies ?? []).map((r) => r.feature as string));
  const alike = new Set((m.why?.close ?? m.similarities ?? []).map((p) => p.feature as string));
  const differ = new Set((m.why?.differences ?? m.differences ?? []).map((p) => p.feature as string));
  const shareOf = new Map((m.why?.all ?? []).map((r) => [r.feature as string, r] as const));
  const seasonShort = `${surname(m.name)} ${m.seasonLabel}`;
    return (
    <div>
      {missingNote}
      {usable.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Player">
          {usable.map((e) => (
            <button key={e.playerId} type="button" aria-pressed={e.playerId === cur.playerId} onClick={() => { setSel(e.playerId); setMatchKey(null); remember(e.playerId, null); }} className={`seg ${e.playerId === cur.playerId ? "seg-on" : ""}`}>
              {surname(e.name)} <span className="ml-1 text-xs opacity-70 tabular">{e.team} · {e.pts ?? "—"}</span>
            </button>
          ))}
        </div>
      )}
      {/* Opening a season from here records this comparison first (see remember), so Back lands on it. */}
      <div className="mt-4 rounded-3xl bg-arena-panel/70 p-4 sm:p-5" onClickCapture={(ev) => { if ((ev.target as HTMLElement).closest("a[href]")) remember(cur.playerId, `${m.id}_${m.season}`); }}>
        <PlayedLike key={cur.playerId} view={view} gameId={gameId} playerNbaId={cur.playerId} compact allowNearest playerName={cur.name} initialPick={mi} onPick={(i) => { const k = `${view.matches[i].id}_${view.matches[i].season}`; setMatchKey(k); remember(cur.playerId, k); }} detailLink={false} />
      </div>

      <WhyThisMatch m={m} playerName={cur.name} weak={view.status === "nearest"} showAll={false} />

      <div className="mt-5 rounded-3xl bg-arena-panel/50 p-4 sm:p-5" data-match-detail>
        {/* Owner, Dec 8 2026: takeaway first, a short heading, a clear legend, one sentence; the rest is one tap away.
            The match strength is on the card above, so it isn't repeated here; the ranking is. */}
        <h3 className="text-base font-semibold text-ink">How their numbers compare</h3>
        <p className="mt-1 text-sm text-ink-light" data-match-why-selected>
          Of {view.pool.toLocaleString("en-US")} NBA player seasons since {seasonLabel(SEASON_MIN)}, {m.name}&rsquo;s {m.seasonLabel} is the {m.rank === 1 ? "closest" : `#${m.rank} closest`} to {surname(cur.name)}&rsquo;s game.
        </p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs" data-match-legend>
          <span className="text-ink-light"><span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-court-orange-bright align-middle" />{surname(cur.name)}&rsquo;s game (orange dot)</span>
          <span className="text-ink-light"><span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 rounded-full border-2 border-[var(--series-b)] align-middle" />{surname(m.name)}&rsquo;s {m.seasonLabel} season (blue ring)</span>
          <span className="text-ink-light" data-match-legend-average><span aria-hidden="true" className="mr-1 inline-block h-3 w-0 border-l border-dashed border-stone align-middle" />Era average (middle line)</span>
        </div>
        <p className="mt-1.5 text-xs text-stone" data-match-chart-note>The closer the markers, the more alike their numbers on that stat. The middle line is the era average; left is lower, right is higher.</p>
        <details className="mt-1.5 text-xs text-stone" data-match-chart-help>
          <summary className="inline-flex min-h-8 cursor-pointer items-center text-stone-light underline decoration-dotted underline-offset-2">How to read this chart</summary>
          <ul className="mt-1 list-disc space-y-1 pl-4 leading-relaxed">
            <li><strong className="font-semibold text-ink-light">Middle line:</strong> the era average: the average of that season&rsquo;s rotation players (500+ minutes and 20+ games). The game is measured against its own season&rsquo;s group and the historical season against its own year, so different eras compare fairly. Each end is about three typical spreads (standard deviations) away; anything further sits at the edge. In the match itself, values beyond two and a half spreads are compressed so one extreme number can&rsquo;t drown out the rest.</li>
            <li><strong className="font-semibold text-ink-light">Shaded band:</strong> how much one game&rsquo;s number can swing by chance. If the ring sits inside the band, the gap is within normal one-game variation.</li>
            <li><strong className="font-semibold text-ink-light">Shared, Close and Differ tags:</strong> the same lists as &ldquo;Why this match?&rdquo;: a tendency both share for their era, a number that is close, and a gap that carries much of the distance. The share under each value is that measure&rsquo;s part of the overall distance.</li>
            <li><strong className="font-semibold text-ink-light">The overall match</strong> isn&rsquo;t the simple sum of these gaps. Each stat counts by how reliably one game measures it (twenty shots say more than four free throws), and points never decide it alone.</li>
            <li><strong className="font-semibold text-ink-light">Ranking vs. strength:</strong> the ranking above says where this season placed among all {view.pool.toLocaleString("en-US")}; the strength on the card says how close that is compared with a normal night.</li>
            <li>This compares one game with a full season&rsquo;s averages. Compare Players matches two whole seasons, a different measure. <a href="/methodology#daily-dna-match" className="underline underline-offset-2">Full method</a></li>
          </ul>
        </details>
        {/* The scale, aligned with the marker column: lower than the era average, the average, higher. */}
        <div className="mt-3 grid grid-cols-1 text-[11px] text-stone sm:grid-cols-[13rem_minmax(0,1fr)_13rem] sm:gap-x-3" aria-hidden="true" data-match-scale>
          <span className="hidden sm:block" />
          <span className="relative flex justify-between"><span>← Lower</span><span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-ink-light">Era average</span><span>Higher →</span></span>
        </div>
        <ul className="mt-1 divide-y divide-white/5">
          {m.rows.map((r) => {
            const L = LABEL[r.feature];
            const d = r.gameRaw - r.seasonRaw;
            const same = Math.abs(d) < 1e-9 || L.fmt(r.gameRaw) === L.fmt(r.seasonRaw);
            const tag = shared.has(r.feature) ? "shared" : alike.has(r.feature) ? "alike" : differ.has(r.feature) ? "differ" : null;
            const sh = shareOf.get(r.feature);
            return (
              <li key={r.feature} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2.5 sm:grid-cols-[13rem_minmax(0,1fr)_13rem]" data-detail-row={r.feature}>
                <span className="min-w-0">
                  <span className="text-sm text-ink-light">{L.name}</span>
                  {tag && <span className={`ml-1.5 rounded px-1 py-px text-[10px] font-semibold uppercase tracking-[0.06em] ${tag === "differ" ? "bg-[#f0a6a6]/10 text-[#f0a6a6]" : "bg-[#5eead4]/10 text-[#5eead4]"}`} data-detail-tag={tag}>{tag === "shared" ? "Shared" : tag === "alike" ? "Close" : "Differ"}</span>}
                  {sh?.beyond && <span className="block whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.05em] text-court-orange-bright" data-detail-beyond>Beyond any season</span>}
                  <span className="block text-[11px] leading-snug text-stone">{L.what} · {L.read}</span>
                </span>
                <span className="text-right text-xs text-stone tabular sm:order-last">
                  <span className="whitespace-nowrap"><span className="text-court-orange-bright">{L.fmt(r.gameRaw)}</span> <span className="text-stone-light">vs</span> <span className="text-ink-light">{L.fmt(r.seasonRaw)}</span></span>
                  <span className="block text-[11px] text-stone [overflow-wrap:anywhere]" data-detail-higher={same ? "same" : d > 0 ? "game" : "season"}>
                    {same ? "Same" : `${d > 0 ? "This game" : seasonShort} higher by ${L.diff(d)}`}
                  </span>
                  {sh && <span className="block whitespace-nowrap text-[11px] text-stone" data-detail-share>{Math.round(100 * sh.share)}% of the distance</span>}
                </span>
                <span className="relative col-span-2 h-5 sm:col-span-1" role="img" aria-label={`${L.name}: this game ${L.fmt(r.gameRaw)} (${r.gameZ >= 0 ? "above" : "below"} its season's average), ${m.name} ${L.fmt(r.seasonRaw)} (${r.seasonZ >= 0 ? "above" : "below"} his season's average)`}>
                  <span className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
                  <span className="absolute top-0 h-full w-0 border-l border-dashed border-stone/70" style={{ left: "50%" }} data-match-average />
                  {/* the game's uncertainty band (one total standard deviation) */}
                  <span className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-court-orange/25" style={{ left: pos(r.gameZ - r.sd), right: `calc(100% - ${pos(r.gameZ + r.sd)})` }} />
                  <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--series-b)] bg-arena-bg" style={{ left: pos(r.seasonZ) }} />
                  <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-court-orange-bright" style={{ left: pos(r.gameZ) }} />
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
