/**
 * Play-by-play derivations (pure). Shot coordinates are the NBA's xLegacy / yLegacy in tenths of a foot from
 * the basket, the same frame as the historical shot files: checked on six 2025-26 player-seasons
 * (6,708 shots), every one matched a historical record exactly on x, y, make and shot value, while the
 * mirrored orientation matched only 2-13%. See docs/live-data.md.
 */
import { shotZone } from "../shotLocations";
import type { ShotZoneKey } from "../shotZones";
import type { LiveShot, PeriodScore } from "./types";
import { bool, num, str, type Row } from "./normalize";

/**
 * Score by period from the running score in the play-by-play. Only returned when the last scoring row equals
 * the verified final score; otherwise null, so the page never shows a quarter table that disagrees with the result.
 */
export function periodScores(rows: readonly Row[], final: { home: number; away: number }): PeriodScore[] | null {
  const byPeriod = new Map<number, { home: number; away: number }>();
  let maxPeriod = 0;
  for (const r of rows) {
    const p = num(r.period);
    const h = num(r.home_score);
    const a = num(r.away_score);
    if (p == null || h == null || a == null) continue;
    maxPeriod = Math.max(maxPeriod, p);
    const prev = byPeriod.get(p);
    if (!prev || h + a >= prev.home + prev.away) byPeriod.set(p, { home: h, away: a });
  }
  if (maxPeriod < 4) return null;
  const out: PeriodScore[] = [];
  let lastH = 0;
  let lastA = 0;
  for (let p = 1; p <= maxPeriod; p++) {
    const end = byPeriod.get(p) ?? { home: lastH, away: lastA };
    if (end.home < lastH || end.away < lastA) return null;
    out.push({ period: p, home: end.home - lastH, away: end.away - lastA });
    lastH = end.home;
    lastA = end.away;
  }
  if (lastH !== final.home || lastA !== final.away) return null;
  return out;
}

export function periodLabel(p: number): string {
  if (p <= 4) return `Q${p}`;
  return p === 5 ? "OT" : `${p - 4}OT`;
}

export interface ShotProfile {
  shots: LiveShot[];
  /** Field-goal attempts in the box scores for the same games. */
  boxAttempts: number;
  boxMakes: number;
  plotted: number;
  unlocated: number;
  zones: Record<ShotZoneKey, [number, number]>;
  /** plotted / box attempts; null when there were no attempts. */
  coverage: number | null;
}

/** Zones use the historical rule (3PT by shot value, deep threes at 30 ft or more, twos by distance). */
export function shotProfile(shots: readonly LiveShot[], box: { fga: number; fgm: number }, unlocated: number): ShotProfile {
  const zones: Record<ShotZoneKey, [number, number]> = { x0_3: [0, 0], x3_10: [0, 0], x10_16: [0, 0], x16_3p: [0, 0], x3p: [0, 0], x3d: [0, 0] };
  for (const s of shots) {
    const z = shotZone(s.x, s.y, s.three);
    zones[z][0] += 1;
    if (s.made) zones[z][1] += 1;
  }
  return {
    shots: [...shots],
    boxAttempts: box.fga,
    boxMakes: box.fgm,
    plotted: shots.length,
    unlocated,
    zones,
    coverage: box.fga > 0 ? shots.length / box.fga : null,
  };
}

/** Packs shots in the historical shot-file format (5 characters each) so the existing court can draw them. */
export function packShots(shots: readonly LiveShot[]): string {
  const enc = (n: number) => n.toString(36).padStart(2, "0");
  let s = "";
  for (const sh of shots) {
    const px = sh.x + 250;
    const py = sh.y + 100;
    if (px < 0 || px > 1295 || py < 0 || py > 1295) continue; // outside what two base-36 digits hold (beyond half court)
    s += enc(px) + enc(py) + String.fromCharCode(48 + (sh.made ? 1 : 0) + (sh.three ? 2 : 0));
  }
  return s;
}

export function isFieldGoalRow(r: Row): boolean {
  return bool(r.is_field_goal) === true && !!str(r.person_id);
}
