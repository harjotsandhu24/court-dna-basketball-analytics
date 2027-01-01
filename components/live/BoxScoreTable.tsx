"use client";

import HScroll from "@/components/HScroll";
import Link from "@/components/AppLink";
import { useEffect, useMemo, useState } from "react";
import { AlertIcon } from "./Icons";

export interface BoxRow {
  playerId: string;
  name: string;
  min: number | null;
  pts: number | null;
  reb: number | null;
  ast: number | null;
  fgm: number | null;
  fga: number | null;
  fg3m: number | null;
  fg3a: number | null;
  ftm: number | null;
  fta: number | null;
  tov: number | null;
  stl: number | null;
  blk: number | null;
  plusMinus: number | null;
  /** points minus the player's pregame average, with the number of earlier games; null below the minimum */
  vsAvg: { delta: number; games: number; avg: number } | null;
}

type SortKey = "min" | "pts" | "reb" | "ast" | "fga" | "fg3a" | "fta" | "tov" | "stl" | "blk" | "plusMinus" | "vsAvg";

const COLS: Array<{ key: SortKey; label: string; title: string }> = [
  { key: "min", label: "MIN", title: "Minutes" },
  { key: "pts", label: "PTS", title: "Points" },
  { key: "reb", label: "REB", title: "Rebounds" },
  { key: "ast", label: "AST", title: "Assists" },
  { key: "fga", label: "FG", title: "Field goals made-attempted" },
  { key: "fg3a", label: "3P", title: "Three-pointers made-attempted" },
  { key: "fta", label: "FT", title: "Free throws made-attempted" },
  { key: "tov", label: "TOV", title: "Turnovers" },
  { key: "stl", label: "STL", title: "Steals" },
  { key: "blk", label: "BLK", title: "Blocks" },
  { key: "plusMinus", label: "+/−", title: "Plus-minus" },
  { key: "vsAvg", label: "PTS vs avg", title: "Points compared with the player's average before this game" },
];

/** Minutes as the box score reports them (decimal minutes from the source), shown as m:ss. */
export function formatMinutes(min: number | null): string {
  if (min == null) return "—";
  const total = Math.round(min * 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

const v = (r: BoxRow, k: SortKey): number | null => (k === "vsAvg" ? r.vsAvg?.delta ?? null : (r[k] as number | null));

/**
 * A team's player box score. Default order is minutes played; every numeric column header sorts, and the
 * current sort is announced with aria-sort. Only players who appear in the box score are listed; nothing is
 * inferred about players who don't (no DNP, inactive or starter labels are guessed).
 */
export default function BoxScoreTable({ caption, rows, incomplete, gameId }: { caption: string; rows: BoxRow[]; incomplete: boolean; gameId?: string }) {
  // A link from DNA Daily or Standout performances (?player=ID) marks that player's line in this game's box score.
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("player");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the linked player from the URL
    if (p && /^\d{1,10}$/.test(p)) setFocus(p);
  }, []);
  // ...and brings it into view only when the link asks for the box score (#box-score). A "Game DNA" link with ?player=
  // opens the game at the top, with the row still marked (owner, Dec 17: Game DNA used to land on the stat line).
  useEffect(() => {
    if (!focus || window.location.hash !== "#box-score") return;
    const row = document.querySelector<HTMLElement>(`tr.box-focus[data-box-player="${focus}"]`);
    if (!row) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = window.setTimeout(() => row.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }), 150);
    return () => window.clearTimeout(id);
  }, [focus]);

  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "min", desc: true });
  const sorted = useMemo(() => {
    const out = [...rows];
    out.sort((a, b) => {
      const av = v(a, sort.key);
      const bv = v(b, sort.key);
      if (av == null && bv == null) return a.playerId.localeCompare(b.playerId);
      if (av == null) return 1;
      if (bv == null) return -1;
      return (sort.desc ? bv - av : av - bv) || a.playerId.localeCompare(b.playerId);
    });
    return out;
  }, [rows, sort]);

  return (
    <div>
      {incomplete && (
        <p className="mb-2 text-sm text-ink-light" role="note">
          <AlertIcon className="mr-1" />This player table is incomplete: its points don&rsquo;t add up to the team score yet. The final score above is verified.
        </p>
      )}
      {/* A soft fade on the edge that has more columns; gone when everything fits (Dec 16 audit, finding 16). */}
      <HScroll label={caption} hint={null} className="table-scroll">
        <table className="data-table">
          <caption className="sr-only">{caption}. Column headers sort the table.</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky-col">Player</th>
              {COLS.map((c) => (
                <th key={c.key} scope="col" className="num" aria-sort={sort.key === c.key ? (sort.desc ? "descending" : "ascending") : "none"}>
                  <button
                    type="button"
                    title={c.title}
                    onClick={() => setSort((s) => (s.key === c.key ? { key: c.key, desc: !s.desc } : { key: c.key, desc: true }))}
                    className="hit-x inline-flex min-h-8 items-center gap-0.5 hover:text-ink"
                  >
                    {c.label}
                    <span aria-hidden="true" className="w-2 text-[0.6rem]">{sort.key === c.key ? (sort.desc ? "▼" : "▲") : ""}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.playerId} data-box-player={r.playerId} className={focus === r.playerId ? "box-focus" : undefined} aria-current={focus === r.playerId ? "true" : undefined}>
                <th scope="row" className="sticky-col">
                  <Link href={`/players/${r.playerId}/current${gameId ? `?game=${gameId}` : ""}`} className="hover:text-court-orange-bright">{r.name}</Link>
                  {focus === r.playerId && <span className="ml-2 rounded bg-court-orange/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-court-orange-bright">Featured</span>}
                </th>
                <td className="num">{formatMinutes(r.min)}</td>
                <td className="num font-semibold text-ink">{r.pts ?? "—"}</td>
                <td className="num">{r.reb ?? "—"}</td>
                <td className="num">{r.ast ?? "—"}</td>
                <td className="num">{pair(r.fgm, r.fga)}</td>
                <td className="num">{pair(r.fg3m, r.fg3a)}</td>
                <td className="num">{pair(r.ftm, r.fta)}</td>
                <td className="num">{r.tov ?? "—"}</td>
                <td className="num">{r.stl ?? "—"}</td>
                <td className="num">{r.blk ?? "—"}</td>
                <td className="num">{r.plusMinus == null ? "—" : r.plusMinus > 0 ? `+${r.plusMinus}` : r.plusMinus < 0 ? `−${Math.abs(r.plusMinus)}` : "0"}</td>
                <td className="num" title={r.vsAvg ? `Averaged ${r.vsAvg.avg.toFixed(1)} in ${r.vsAvg.games} earlier games` : "Fewer than 5 earlier games"}>
                  {r.vsAvg ? (
                    <>
                      {r.vsAvg.delta > 0 ? "+" : r.vsAvg.delta < 0 ? "−" : "±"}
                      {Math.abs(r.vsAvg.delta).toFixed(1)} <span className="text-stone-light">({r.vsAvg.games})</span>
                    </>
                  ) : (
                    <span className="text-stone-light">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </HScroll>
    </div>
  );
}

function pair(m: number | null, a: number | null): string {
  return m == null || a == null ? "—" : `${m}-${a}`;
}
