import { nonzeroPct } from "@/lib/format";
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
    return `${DIMENSION_DISPLAY_LABEL[d.dim]} ${d.delta > 0 ? "rose" : "fell"}: ahead of ${a}% of that season's eligible players in ${d.first.season_label}, ${b}% in ${d.last.season_label}`;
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
  const pct = (x: number) => nonzeroPct(x);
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

export interface CareerDiscovery {
  kind: "shots" | "rank" | "best";
  headline: string;
  /** What kind of number this is, in plain words (owner, Dec 28): a tendency, a relative rank or an actual statistic. */
  measure: string;
  /** Before and after, with what each covers; absent for "best" (one season). */
  before?: { label: string; sub: string; value: string; share?: number };
  after?: { label: string; sub: string; value: string; share?: number };
  /** What the numbers are, in plain words, with the comparison group where there is one. */
  unit: string;
}

/**
 * The career page's lead (owner, Dec 28): one data-supported change, using only the existing calculations, in this
 * order: the shot-selection change plainCareerNote already states (5+ points between his first and last three qualified
 * seasons); else the largest style-rank change careerCallouts already lists (15+ percentile points, first to last
 * season); else his best scoring season. Nothing new is computed and no storyline is forced.
 */
export function careerDiscovery(seasons: readonly PlayerSeasonRecord[]): CareerDiscovery | null {
  const q = seasons.filter((s) => s.qualified !== false);
  if (q.length >= 6) {
    const avg = (rows: readonly PlayerSeasonRecord[], k: "percent_fga_from_x0_3_range" | "percent_fga_from_x3p_range") => {
      const v = rows.map((r) => r.shot_dna?.[k]).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
      return v.length === rows.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
    const early = q.slice(0, 3), late = q.slice(-3);
    const all = q.length === seasons.length;
    const span = (rows: readonly PlayerSeasonRecord[]) => `${rows[0].season_label} to ${rows[rows.length - 1].season_label}`;
    const opts: { d: number; k: "rim" | "three"; a: number; b: number }[] = [];
    const r0 = avg(early, "percent_fga_from_x0_3_range"), r1 = avg(late, "percent_fga_from_x0_3_range");
    if (r0 != null && r1 != null) opts.push({ d: Math.abs(r1 - r0), k: "rim", a: r0, b: r1 });
    const t0 = avg(early, "percent_fga_from_x3p_range"), t1 = avg(late, "percent_fga_from_x3p_range");
    if (t0 != null && t1 != null) opts.push({ d: Math.abs(t1 - t0), k: "three", a: t0, b: t1 });
    const best = opts.sort((x, y) => y.d - x.d)[0];
    if (best && best.d >= 0.05) {
      const more = best.b > best.a;
      return {
        kind: "shots",
        headline: best.k === "three" ? `He relied ${more ? "more" : "less"} on three-pointers later in his career.` : `He took ${more ? "more" : "fewer"} of his shots at the rim later in his career.`,
        before: { label: all ? "First 3 seasons" : "First 3 qualified seasons", sub: span(early), value: nonzeroPct(best.a), share: best.a },
        after: { label: all ? "Last 3 seasons" : "Last 3 qualified seasons", sub: span(late), value: nonzeroPct(best.b), share: best.b },
        measure: "Playing tendency · where his shots came from, not how well he made them",
        unit: best.k === "three" ? "Share of his shots taken from three (average of the three seasons)." : "Share of his shots taken within 3 feet (average of the three seasons).",
      };
    }
  }
  // Ranked (qualified) seasons only, so the lead never rests on a reference placement.
  const rows = TRAIT_DIMENSIONS.flatMap((dim) => {
    const withDim = seasons.filter((s) => s.qualified !== false && has(s.traits[dim]));
    if (withDim.length < 2) return [];
    const first = withDim[0], last = withDim[withDim.length - 1];
    const delta = (last.traits[dim] as number) - (first.traits[dim] as number);
    return Math.abs(delta) >= CALLOUT_THRESHOLD ? [{ dim, delta, first, last }] : [];
  }).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
  const top = rows[0];
  if (top) {
    const a = Math.round(top.first.traits[top.dim] as number), b = Math.round(top.last.traits[top.dim] as number);
    const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
    return {
      kind: "rank",
      // A percentile says where he ranked among that season's players, not how many points (or blocks) he had, and
      // higher means more of it, not better basketball (owner, Dec 28: "Scoring fell" read as fewer points).
      headline: `His ${DIMENSION_DISPLAY_LABEL[top.dim].toLowerCase()} rank ${top.delta > 0 ? "rose" : "fell"} relative to other eligible players.`,
      measure: "Relative rank · compared with each season's other players, not his raw totals",
      before: { label: "First qualified season", sub: top.first.season_label, value: ord(a) },
      after: { label: "Last qualified season", sub: top.last.season_label, value: ord(b) },
      unit: `${DIMENSION_DISPLAY_LABEL[top.dim]} percentile among eligible players in each season (500+ minutes, 20+ games). 50th is the middle; higher means more of it than other players, not better basketball.`,
    };
  }
  const q2 = seasons.filter((s) => s.qualified !== false && s.basic.pts != null);
  const bestPts = [...q2].sort((x, y) => (y.basic.pts ?? 0) - (x.basic.pts ?? 0))[0];
  return bestPts ? { kind: "best", headline: `His best scoring season was ${bestPts.season_label}, at ${bestPts.basic.pts!.toFixed(1)} points per game.`, measure: "Actual statistic · points per game", unit: "His highest points per game among his qualified seasons (500+ minutes, 20+ games)." } : null;
}
