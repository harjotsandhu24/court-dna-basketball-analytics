/** Proposed "Why this match?" content, generated only from model inputs (prototype for the preview). */
import { GAME_FEATURES } from "@/lib/gameMatch/model";
import { NF, contributions, type Prof, type Cand } from "./engine";
export const LABEL = ["Scoring rate", "Usage rate", "True shooting", "Free-throw rate", "Three-point share", "Assist rate", "Turnover rate", "Rebound rate", "Steal rate", "Block rate"];
export const SUB = ["Points per 100 possessions", "Share of team plays used", "Points per shooting attempt", "Free throws per shot", "Share of shots from three", "Teammates' baskets assisted", "Turnovers per 100 plays", "Available rebounds grabbed", "Steals per 100 possessions", "Opponents' twos blocked"];
export const fmt = (k: number, v: number) => (k === 0 ? v.toFixed(1) : k === 3 ? v.toFixed(2) : k === 2 || k === 4 ? `${(100 * v).toFixed(1)}%` : `${v.toFixed(1)}%`);
const HIGH = ["Both scored at a high rate", "Both used a big share of plays", "Both shot efficiently", "Both got to the line often", "Both shot many threes", "Both assisted a high share of teammates' baskets", "Both turned it over often", "Both grabbed many available boards", "Both got many steals", "Both blocked many shots"];
const LOW = ["Both scored at a low rate", "Both used few plays", "Both shot inefficiently", "Both rarely got to the line", "Both took few threes", "Both set up few baskets", "Both protected the ball", "Both rebounded lightly", "Both got few steals", "Both blocked few shots"];
export interface Explanation {
  similar: Row[]; tendencies: Row[]; differences: Row[]; all: (Row & { share: number })[];
  beyond: string[]; nearTie: { name: string; pct: number } | null; summary: string;
}
interface Row { k: number; label: string; sub: string; game: string; season: string; note?: string; share: number }
export function explainMatch(g: Prof, c: Cand, maxRaw: number[], minRaw: number[], next: { c: Cand; d: number; pct: number } | null, D: number, names: { game: string; season: string }): Explanation {
  const ctb = contributions(g, c);
  const rows = GAME_FEATURES.map((_, k) => {
    const sd = Math.sqrt(g.variance[k]);
    const rel = Math.abs(g.raw[k] - c.raw[k]) / Math.max(Math.abs(g.raw[k]), Math.abs(c.raw[k]), 1e-9);
    return { k, label: LABEL[k], sub: SUB[k], game: fmt(k, g.raw[k]), season: fmt(k, c.raw[k]), share: ctb[k] / D, gap: Math.abs(g.z[k] - c.z[k]) / sd, rel, zg: g.z[k], zs: c.z[k] };
  });
  const similar = rows.filter((r) => r.gap <= 0.75 && r.rel <= 0.15).sort((a, b) => a.share - b.share);
  // Each measure is listed once: a shared standout that carries little of the distance is a tendency; anything that
  // carries 12%+ of the distance (or 10%+ without a shared standout) is a difference.
  const isTend = (r: (typeof rows)[number]) => Math.sign(r.zg) === Math.sign(r.zs) && Math.abs(r.zg) >= 1 && Math.abs(r.zs) >= 1;
  const tend = rows.filter((r) => !similar.includes(r) && isTend(r) && r.share < 0.12)
    .map((r) => ({ ...r, note: (r.zg > 0 ? HIGH : LOW)[r.k] })).sort((a, b) => Math.min(Math.abs(b.zg), Math.abs(b.zs)) - Math.min(Math.abs(a.zg), Math.abs(a.zs)));
  const diffs = rows.filter((r) => !similar.includes(r) && !tend.includes(r as any) && (r.share >= 0.12 || (!isTend(r) && r.share >= 0.1))).sort((a, b) => b.share - a.share)
    .map((r) => ({ ...r, note: `${r.zg > r.zs ? names.game : names.season} ${r.zg > r.zs ? "higher in this game" : "higher that season"} · ${Math.round(100 * r.share)}% of the distance` }));
  const beyond = GAME_FEATURES.map((_, k) => k).filter((k) => g.raw[k] > maxRaw[k] || g.raw[k] < minRaw[k]).map((k) => LABEL[k]);
  // Summary: built from the selected rows only.
  const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  const t = tend.slice(0, 3).map((r) => r.note!.replace(/^Both /, ""));
  const d = diffs.slice(0, 2).map((r) => lc(r.label));
  const summary = [t.length ? `Both ${t.join(", ").replace(/, ([^,]*)$/, " and $1")}, for their era.` : similar.length ? `The closest measures were ${similar.slice(0, 2).map((r) => lc(r.label)).join(" and ")}.` : "No measure was close; this is the nearest season overall.", d.length ? `The biggest gaps were ${d.join(" and ")}.` : ""].filter(Boolean).join(" ");
  return { similar, tendencies: tend, differences: diffs, all: rows, beyond, nearTie: next ? { name: `${next.c.name} ${next.c.season - 1}-${String(next.c.season).slice(-2)}`, pct: next.pct } : null, summary };
}
