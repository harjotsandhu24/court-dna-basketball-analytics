import { nonzeroPct } from "@/lib/format";
import { metricOver, type MetricKey } from "./metrics";
import type { PlayerGameLine } from "./types";

/**
 * Player Evolution's "What changed": two or three plain sentences comparing the selected games with the same number
 * of games before them (or, when there aren't enough, with his season so far). Every sentence comes from the same
 * summed-total averages the page shows; nothing is inferred beyond them.
 *
 * A stat "changed" when the move clears both a relative and an absolute bar, so a 0.3 → 0.5 assist blip or a 1-point
 * scoring wobble is "about the same":
 *   points   ≥ 10% and ≥ 1.5 per game     rebounds ≥ 10% and ≥ 1.0     assists ≥ 10% and ≥ 0.8
 *   minutes  ≥ 10% and ≥ 2.5 per game     true shooting ≥ 4 points     three-point share of shots ≥ 6 points
 * The biggest moves (measured in multiples of their bar) come first; the stat already described next to the chart is
 * left out so the page doesn't say the same thing twice. When fewer than two stats moved, "held steady" lines fill in.
 */
export type ChangeKey = "pts" | "reb" | "ast" | "ts_pct" | "fg3a_rate" | "min";
const KEYS: ChangeKey[] = ["pts", "reb", "ast", "ts_pct", "fg3a_rate", "min"];
const BAR: Record<ChangeKey, { rel: number; abs: number }> = {
  pts: { rel: 0.1, abs: 1.5 },
  reb: { rel: 0.1, abs: 1 },
  ast: { rel: 0.1, abs: 0.8 },
  min: { rel: 0.1, abs: 2.5 },
  ts_pct: { rel: 0, abs: 0.04 },
  fg3a_rate: { rel: 0, abs: 0.06 },
};
/** The chart's metric covers these change keys (so What Changed doesn't repeat the chart's own sentence). */
const SAME_AS_CHART: Partial<Record<MetricKey, ChangeKey>> = { pts: "pts", reb: "reb", ast: "ast", ts_pct: "ts_pct", fg3a_rate: "fg3a_rate", min: "min" };

export interface Observation {
  key: ChangeKey;
  move: "up" | "down" | "steady";
  text: string;
  now: number;
  before: number;
}

const one = (v: number) => v.toFixed(1);
const pct = (v: number) => nonzeroPct(v);

function sentence(k: ChangeKey, move: Observation["move"], now: number, before: number): string {
  switch (k) {
    case "pts":
      return move === "steady" ? `His scoring held steady at about ${one(now)} points a game.` : `He scored ${move === "up" ? "more" : "less"}: ${one(now)} points a game, ${move} from ${one(before)}.`;
    case "reb":
      return move === "steady" ? `His rebounding stayed about the same (${one(now)} a game).` : `He rebounded ${move === "up" ? "more" : "less"}: ${one(now)} a game, ${move} from ${one(before)}.`;
    case "ast":
      return move === "steady" ? `His assists stayed about the same (${one(now)} a game).` : `He set up ${move === "up" ? "more" : "fewer"} baskets: ${one(now)} assists a game, ${move} from ${one(before)}.`;
    case "ts_pct":
      return move === "steady" ? `His shooting efficiency stayed about the same (${pct(now)} true shooting).` : `He shot ${move === "up" ? "more" : "less"} efficiently: ${pct(now)} true shooting, ${move} from ${pct(before)}.`;
    case "fg3a_rate":
      return move === "steady" ? `His share of shots from three stayed about the same (${pct(now)}).` : `He took ${move === "up" ? "more" : "fewer"} of his shots from three: ${pct(now)}, ${move} from ${pct(before)}.`;
    case "min":
      return move === "steady" ? `His minutes stayed about the same (${one(now)} a game).` : `He played ${move === "up" ? "more" : "fewer"} minutes: ${one(now)} a game, ${move} from ${one(before)}.`;
  }
}

export function classify(k: ChangeKey, now: number, before: number): { move: Observation["move"]; size: number } {
  const d = now - before;
  const bar = Math.max(BAR[k].abs, BAR[k].rel * Math.abs(before));
  const size = Math.abs(d) / bar;
  return { move: size >= 1 ? (d > 0 ? "up" : "down") : "steady", size };
}

export function whatChanged(current: readonly PlayerGameLine[], base: readonly PlayerGameLine[] | null, chartMetric: MetricKey, max = 3): Observation[] {
  if (!current.length || !base || !base.length) return [];
  const skip = SAME_AS_CHART[chartMetric];
  const rows = KEYS.filter((k) => k !== skip)
    .map((k) => {
      const now = metricOver(k, current);
      const before = metricOver(k, base);
      if (now == null || before == null) return null;
      const c = classify(k, now, before);
      return { key: k, now, before, ...c };
    })
    .filter((r): r is NonNullable<typeof r> => r != null);
  const moved = rows.filter((r) => r.move !== "steady").sort((a, b) => b.size - a.size);
  const steady = rows.filter((r) => r.move === "steady");
  const picked = [...moved.slice(0, max), ...(moved.length < 2 ? steady.slice(0, 2 - Math.min(moved.length, 2)) : [])].slice(0, max);
  return picked.map((r) => ({ key: r.key, move: r.move, now: r.now, before: r.before, text: sentence(r.key, r.move, r.now, r.before) }));
}

/** When nothing earlier can be compared: what these games themselves show, in two plain sentences. */
export function currentSummary(current: readonly PlayerGameLine[]): string[] {
  if (!current.length) return [];
  const v = (k: MetricKey) => metricOver(k, current);
  const out: string[] = [];
  const p = v("pts"), r = v("reb"), a = v("ast");
  if (p != null && r != null && a != null) out.push(`Over these ${current.length} ${current.length === 1 ? "game" : "games"} he averaged ${one(p)} points, ${one(r)} rebounds and ${one(a)} assists.`);
  const ts = v("ts_pct"), three = v("fg3a_rate");
  if (ts != null && three != null) out.push(`He shot ${pct(ts)} true shooting, with ${pct(three)} of his shots from three.`);
  return out;
}
