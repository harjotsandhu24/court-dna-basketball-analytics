/**
 * Chart colors for two player-seasons, taken from each season's own team (lib/teamColors.ts, historical
 * abbreviations included) and adjusted until they read on COURT DNA's dark background.
 *
 *  - Each team offers its primary and secondary color: the primary is used unless it would need heavy lightening
 *    (a washed-out version), in which case the secondary is used.
 *  - A color is lightened (mixed toward white) until its contrast is at least 4.6:1 against the lightest panel the
 *    charts sit on, so the numbers drawn in it stay readable text on every surface.
 *  - Near-white or near-gray colors (Spurs silver, Nets white...) are kept, since they read well, but if both
 *    players end up too close to tell apart the second player falls back to his team's other color, then to the
 *    default blue. Player B's bars also keep the striped pattern, so color is never the only cue.
 *  - Unknown or multi-team rows ("2TM", "TOT") use the defaults: orange for A, blue for B.
 */
import { teamColors } from "./teamColors";

export const DEFAULT_A = "#ff8a3d";
export const DEFAULT_B = "#86b9f5";
/** The lightest surface chart text sits on (--arena-panel-strong); 4.5:1 here holds on every darker panel too. */
const BG = "#1c2130";

type RGB = [number, number, number];

function hexToRgb(h: string): RGB {
  const m = h.replace("#", "");
  return [parseInt(m.slice(0, 2), 16), parseInt(m.slice(2, 4), 16), parseInt(m.slice(4, 6), 16)];
}
function rgbToHex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
}
function lum([r, g, b]: RGB): number {
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(a: string, b: string = BG): number {
  const la = lum(hexToRgb(a));
  const lb = lum(hexToRgb(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function hue([r, g, b]: RGB): { h: number; s: number } {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const d = max - min;
  if (d === 0) return { h: 0, s: 0 };
  const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  const l = (max + min) / 2;
  return { h: (h * 60 + 360) % 360, s: d / (1 - Math.abs(2 * l - 1)) };
}

/** Mix toward white in small steps until the color reaches 4.5:1 against the page. Returns [color, steps]. */
export function readable(hex: string): [string, number] {
  let c = hexToRgb(hex);
  let steps = 0;
  while (contrast(rgbToHex(c)) < 4.6 && steps < 40) {
    c = c.map((v) => v + (255 - v) * 0.08) as RGB;
    steps++;
  }
  return [rgbToHex(c), steps];
}

function options(team: string | null | undefined): string[] {
  if (!team || /^(\dTM|TOT)$/i.test(team)) return [];
  const pair = teamColors(team);
  if (pair[0] === "#2a3140") return []; // teamColors' neutral pair: unknown team
  const [p, q] = pair.map((c) => readable(c));
  // The primary color when it stays itself (few lightening steps); otherwise whichever needs less lightening.
  return p[1] <= 8 || p[1] <= q[1] ? [p[0], q[0]] : [q[0], p[0]];
}

/** Too close to tell apart: similar hue with both saturated, or similar lightness when either is grayish. */
export function tooClose(a: string, b: string): boolean {
  const ha = hue(hexToRgb(a)), hb = hue(hexToRgb(b));
  const la = lum(hexToRgb(a)), lb = lum(hexToRgb(b));
  const dh = Math.min(Math.abs(ha.h - hb.h), 360 - Math.abs(ha.h - hb.h));
  if (ha.s > 0.25 && hb.s > 0.25) return dh < 40 && Math.abs(la - lb) < 0.25;
  if (ha.s <= 0.25 && hb.s <= 0.25) return Math.abs(la - lb) < 0.45;
  return Math.abs(la - lb) < 0.1;
}

export function pairColors(teamA: string | null | undefined, teamB: string | null | undefined): { a: string; b: string } {
  const oa = options(teamA);
  const ob = options(teamB);
  const a = oa[0] ?? DEFAULT_A;
  const candidates = [...ob, DEFAULT_B, DEFAULT_A];
  const b = candidates.find((c) => !tooClose(a, c)) ?? DEFAULT_B;
  return { a, b };
}

/** CSS custom properties for a container: bars, legend swatches and values read --series-a / --series-b. */
export function seriesVars(teamA: string | null | undefined, teamB: string | null | undefined): Record<string, string> {
  const { a, b } = pairColors(teamA, teamB);
  return { "--series-a": a, "--series-b": b };
}
