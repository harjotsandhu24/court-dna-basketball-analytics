/**
 * PROPOSAL (Dec 16, awaiting owner approval; shown only on /qa/proposals/shooting-dna): the Shooting DNA results as
 * short basketball headlines with one or two big numbers, built from the same counts as lib/shotPatterns.ts. Nothing
 * here is calculated differently; it only chooses what to say first.
 */
import { type EvolutionChange, type EvolutionPoint, type IdentityFact, type PatternProfile, type Zone7, ZONE_KEYS } from "./shotPatterns";
import { surname } from "./names";

const pc = (v: number) => (v > 0 && v < 0.005 ? `${(v * 100).toFixed(1)}%` : `${Math.round(v * 100)}%`);
const share = (p: PatternProfile, i: number) => (p.n ? p.z[i] / p.n : 0);

/** Fan words for the court zones. Above-the-break threes here are under 30 ft (deep threes are counted on their own). */
export const ZONE_FAN: Record<Zone7, { title: string; noun: string }> = {
  rim: { title: "at the rim", noun: "shots at the rim" },
  short: { title: "close to the basket (3-10 ft)", noun: "shots from 3-10 ft" },
  mid: { title: "from mid-range (10-16 ft)", noun: "mid-range shots" },
  long2: { title: "on long twos", noun: "long twos" },
  corner3: { title: "from the corners", noun: "corner threes" },
  ab3: { title: "on threes above the break", noun: "above-the-break threes" },
  deep3: { title: "from 30+ feet", noun: "deep threes (30+ ft)" },
};

export interface StoryCard {
  key: "match" | "often" | "differ";
  eyebrow: string;
  title: string;
  a?: { label: string; value: string };
  b?: { label: string; value: string };
}

/** Three cards: where they match, how often they shoot, where they differ (owner's Dec 16 example). */
export function matchStory(a: PatternProfile, b: PatternProfile): StoryCard[] {
  const A = surname(a.name), B = surname(b.name);
  const ra = A === B ? `${A} ${a.season - 1}-${String(a.season).slice(2)}` : A;
  const rb = A === B ? `${B} ${b.season - 1}-${String(b.season).slice(2)}` : B;
  const zones = ZONE_KEYS.map((k, i) => ({ k, i, sa: share(a, i), sb: share(b, i), ra: share(a, i) / a.league[i], rb: share(b, i) / b.league[i] }));
  const shared = zones.filter((z) => z.ra >= 1.3 && z.rb >= 1.3 && z.sa >= 0.05 && z.sb >= 0.05).sort((x, y) => Math.min(y.ra, y.rb) - Math.min(x.ra, x.rb))[0];
  const gaps = [...zones].sort((x, y) => Math.abs(y.sa - y.sb) - Math.abs(x.sa - x.sb));
  const maxGap = Math.abs(gaps[0].sa - gaps[0].sb);
  let match: StoryCard;
  if (shared) {
    match = { key: "match", eyebrow: "Where they match", title: `Both took far more shots ${ZONE_FAN[shared.k].title} than most players.`, a: { label: ra, value: pc(shared.sa) }, b: { label: rb, value: pc(shared.sb) } };
  } else {
    const big = [...zones].sort((x, y) => y.sa + y.sb - (x.sa + x.sb))[0];
    match = maxGap < 0.03
      ? { key: "match", eyebrow: "Where they match", title: `Nearly the same shot mix: no zone differs by more than ${Math.round(maxGap * 100)} points. Their most common shot: ${ZONE_FAN[big.k].noun}.`, a: { label: ra, value: pc(big.sa) }, b: { label: rb, value: pc(big.sb) } }
      : { key: "match", eyebrow: "Where they match", title: `Their most common shot: ${ZONE_FAN[big.k].noun}.`, a: { label: ra, value: pc(big.sa) }, b: { label: rb, value: pc(big.sb) } };
  }
  const r = b.per36 / a.per36;
  const often: StoryCard = Math.abs(r - 1) < 0.1
    ? { key: "often", eyebrow: "How often they shoot", title: a.per36.toFixed(1) === b.per36.toFixed(1) ? `${a.per36.toFixed(1)} shots per 36 minutes for both.` : "About as often as each other.", a: { label: ra, value: a.per36.toFixed(1) }, b: { label: rb, value: b.per36.toFixed(1) } }
    : { key: "often", eyebrow: "How often they shoot", title: `${r > 1 ? rb : ra} shot more often.`, a: { label: ra, value: a.per36.toFixed(1) }, b: { label: rb, value: b.per36.toFixed(1) } };
  const g = gaps[0];
  const differ: StoryCard = maxGap < 0.03
    ? { key: "differ", eyebrow: "Where they differ", title: `Barely: the biggest gap is ${Math.round(maxGap * 100) || "under 1"} point${Math.round(maxGap * 100) === 1 ? "" : "s"}, ${ZONE_FAN[g.k].noun}.` }
    : { key: "differ", eyebrow: "Where they differ", title: `${g.sb > g.sa ? rb : ra} took more ${ZONE_FAN[g.k].noun}.`, a: { label: ra, value: pc(g.sa) }, b: { label: rb, value: pc(g.sb) } };
  return [match, often, differ];
}

/** Short labels for Shooting Identity facts (only for facts that already cleared the 90th/10th percentile rule). */
export function identityLabel(f: IdentityFact & { high?: boolean }): string {
  const low = /fewer than|lowest|fewest/.test(f.caption);
  switch (f.key) {
    case "per36": return low ? "Picks his spots" : "High shooting volume";
    case "deep_of3": return low ? "Rarely shoots from deep" : "Deep-range shooter";
    case "z_ab3": return low ? "Few threes above the break" : "Lives above the break";
    case "z_corner3": return low ? "Rarely in the corners" : "Corner specialist";
    case "three": return low ? "Rarely shoots threes" : "Three-point heavy";
    case "midall": return low ? "Skips the mid-range" : "Mid-range scorer";
    case "z_long2": return low ? "Avoids long twos" : "Long-two shooter";
    case "z_rim": return low ? "Rarely at the rim" : "Lives at the rim";
    case "z_short": return low ? "Few close shots" : "Close-range scorer";
    case "unast2": return low ? "Mostly assisted twos" : "Often scores without an assist";
    default: return "Stands out";
  }
}

/** Plain sentence under the label: the caption without the percentile clause. */
export function identityPlain(f: IdentityFact): { figure: string; text: string; rank: string } {
  const [text, ...rest] = f.caption.split(", ");
  return { figure: f.figure, text, rank: rest.join(", ").replace(/ \(Basketball-Reference\)$/, "") };
}

/** The career headline for Shooting Evolution: the biggest named change, as a story. */
export function evolutionHeadline(name: string, metricNoun: string, key: string, points: EvolutionPoint[], changes: EvolutionChange[]): { title: string; from?: EvolutionPoint; to?: EvolutionPoint } | null {
  const ok = points.filter((p) => p.note === "ok" && p.value != null);
  if (ok.length < 2) return null;
  // Anchor on the biggest named change: from the season before it to his peak (or low) after it.
  const c = changes[0];
  const after = c ? ok.filter((p) => p.season >= c.to.season) : ok;
  const from = c ? c.from : ok[0];
  const to = c ? after.reduce((x, y) => (c.diff > 0 ? (y.value! > x.value! ? y : x) : (y.value! < x.value! ? y : x))) : ok[ok.length - 1];
  const rose = to.value! > from.value!;
  const span = Math.abs(to.value! - from.value!);
  if (!changes.length || (key !== "per36" && span < 0.1)) return { title: `${surname(name)}'s ${metricNoun} stayed within a narrow range.` };
  if (key === "three" && rose && from.value! < 0.1 && to.value! >= 0.4) return { title: "From an inside scorer to a three-point shooter.", from, to };
  return { title: `His ${metricNoun} ${rose ? "rose" : "fell"} over his career.`, from, to };
}
