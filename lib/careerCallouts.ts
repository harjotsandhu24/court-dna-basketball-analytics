/**
 * "What changed" lines for the career page. A line is written only when the trait is present in both seasons it
 * compares; a missing value is never read as 0, so no false rise or fall can appear. Changes are in percentile points
 * of a player's standing among players of the same season, which is not the same as a raw-stat improvement.
 */
import { TRAIT_DIMENSIONS } from "./config";
import { DIMENSION_DISPLAY_LABEL } from "./courtPrint";
import type { PlayerSeasonRecord } from "./types";

export const CALLOUT_THRESHOLD = 15; // percentile points
export const CALLOUT_NOTE =
  "Each number compares him with the league that season, so a change can mean he changed or the league did. It isn't the same as improving a raw stat.";

type Seasonal = Pick<PlayerSeasonRecord, "season_label" | "traits">;

const has = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);

export function careerCallouts(seasons: Seasonal[]): string[] {
  if (seasons.length < 2) return [];
  const rows = TRAIT_DIMENSIONS.flatMap((dim) => {
    const withDim = seasons.filter((s) => has(s.traits[dim]));
    if (withDim.length < 2) return [];
    const first = withDim[0];
    const last = withDim[withDim.length - 1];
    const delta = (last.traits[dim] as number) - (first.traits[dim] as number);
    return Math.abs(delta) >= CALLOUT_THRESHOLD ? [{ dim, delta, first, last }] : [];
  });
  rows.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
  return rows.slice(0, 4).map((d) => {
    // Plain words for a season-relative percentile: "ahead of 87% of players that season" (shown as both ends).
    const a = Math.round(d.first.traits[d.dim] as number), b = Math.round(d.last.traits[d.dim] as number);
    return `${DIMENSION_DISPLAY_LABEL[d.dim]} ${d.delta > 0 ? "rose" : "fell"}: ahead of ${a}% of players in ${d.first.season_label}, ${b}% in ${d.last.season_label}`;
  });
}

/**
 * One plain-English sentence about how a career changed, for previews (no percentiles). Compares the player's first
 * three and last three qualified seasons on two shot-selection shares from the data -- shots within 3 feet and
 * three-point attempts -- and states the larger change, with both averages, if it is at least 5 percentage points.
 * Otherwise it names his best scoring season. Returns null when there isn't enough data to say anything.
 */
export function plainCareerNote(seasons: readonly PlayerSeasonRecord[], firstName: string): string | null {
  const q = seasons.filter((s) => s.qualified !== false);
  if (q.length < 6) return null;
  const avg = (rows: readonly PlayerSeasonRecord[], k: "percent_fga_from_x0_3_range" | "percent_fga_from_x3p_range") => {
    const v = rows.map((r) => r.shot_dna?.[k]).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
    return v.length === rows.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const early = q.slice(0, 3);
  const late = q.slice(-3);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const options: Array<{ d: number; text: string }> = [];
  const r0 = avg(early, "percent_fga_from_x0_3_range"), r1 = avg(late, "percent_fga_from_x0_3_range");
  if (r0 != null && r1 != null) options.push({ d: Math.abs(r1 - r0), text: `${firstName} took ${r1 < r0 ? "fewer" : "more"} of his shots near the basket later in his career: about ${pct(r0)} came within 3 feet in his first three seasons, ${pct(r1)} in his last three.` });
  const t0 = avg(early, "percent_fga_from_x3p_range"), t1 = avg(late, "percent_fga_from_x3p_range");
  if (t0 != null && t1 != null) options.push({ d: Math.abs(t1 - t0), text: `${firstName} took ${t1 > t0 ? "more" : "fewer"} threes later in his career: about ${pct(t0)} of his shots in his first three seasons, ${pct(t1)} in his last three.` });
  const best = options.sort((a, b) => b.d - a.d)[0];
  if (best && best.d >= 0.05) return best.text;
  const top = [...q].filter((s) => s.basic.pts != null).sort((a, b) => (b.basic.pts ?? 0) - (a.basic.pts ?? 0))[0];
  return top ? `${firstName}'s best scoring season was ${top.season_label}, at ${top.basic.pts!.toFixed(1)} points per game.` : null;
}
