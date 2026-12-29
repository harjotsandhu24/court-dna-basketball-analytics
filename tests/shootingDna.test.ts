import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { decodeShots, type ShotBaseline, type ShotFile } from "@/lib/shotLocations";
import { ACCURACY_Z, MIN_COMPARE_FGA, rank, shootingDnaSummary, shootingProfile, ZONE_LABEL, type SeasonBenchmark } from "@/lib/shootingDna";

/**
 * Shooting DNA V1 (owner-approved Dec 14, 2026). Real shot files only; every displayed number is re-derived here from
 * the raw shots, and every comparison from the season benchmark built by scripts/build_shooting_dna_benchmarks.py.
 */
const file = (season: number, id: string): ShotFile => JSON.parse(fs.readFileSync(`public/data/shots/${season}/${id}.json`, "utf8"));
const bench = (season: number): SeasonBenchmark => JSON.parse(fs.readFileSync(`public/data/shooting_dna/${season}.json`, "utf8"));
const baselines = JSON.parse(fs.readFileSync("public/data/shot_baselines.json", "utf8"));
const league = (season: number): ShotBaseline => baselines.seasons[String(season)].shots;
const label = (season: number) => `${season - 1}-${String(season).slice(2)}`;
const summary = (season: number, id: string, opts: { trusted?: number | null } = {}) => {
  const f = file(season, id);
  return shootingDnaSummary({ shots: decodeShots(f), seasonLabel: label(season), trustedFga: opts.trusted === undefined ? (f as unknown as { trusted_fga: number }).trusted_fga : opts.trusted, bench: bench(season), league: league(season) });
};

export const CASES: Array<[string, number, string]> = [
  ["curryst01", 2016, "Curry"], ["lillada01", 2020, "Lillard"], ["duranke01", 2014, "Durant"], ["derozde01", 2017, "DeRozan"],
  ["antetgi01", 2020, "Giannis"], ["onealsh01", 2000, "Shaq"], ["jamesle01", 2013, "LeBron"],
];

describe("Shooting DNA: counts", () => {
  it("puts every shot in exactly one group and one zone (no double counting)", () => {
    for (const [id, season] of CASES) {
      const p = shootingProfile(decodeShots(file(season, id)));
      const g = p.groups.close.attempts + p.groups.mid.attempts + p.groups.three.attempts;
      const z = Object.values(p.zones).reduce((a, v) => a + v.attempts, 0);
      expect(g).toBe(p.n);
      expect(z).toBe(p.n);
      expect(p.groups.three.attempts).toBe(p.threes);
      expect(p.corner).toBeLessThanOrEqual(p.zones.x3p.attempts); // a corner three is never 30+ ft
    }
  });
  it("matches the season benchmark the builder wrote for the same player-season", () => {
    const p = shootingProfile(decodeShots(file(2017, "derozde01")));
    const b = bench(2017);
    expect(b.mid).toContain(Math.round((p.groups.mid.attempts / p.n) * 1e4) / 1e4);
    expect(b.players).toBeGreaterThan(150);
  });
  it("ranks against the same season with strict comparisons", () => {
    expect(rank([0.1, 0.2, 0.2, 0.3], 0.2)).toEqual({ below: 25, above: 25 });
  });
});

describe("Shooting DNA: representative seasons", () => {
  const s = Object.fromEntries(CASES.map(([id, season, who]) => [who, summary(season, id)]));
  const rows = (who: string) => s[who].observations.map((o) => o.text);
  it("leads with the most distinctive supported fact, in one short sentence", () => {
    expect(s.Curry.headline).toBe("He made 45.3% of his threes from inside 30 feet. The league made 35.9%.");
    expect(s.Lillard.headline).toBe("Only 4% of his threes came from the corners.");
    expect(s.DeRozan.headline).toBe("55% of his shots came from mid-range (10 ft to the 3-point line).");
    expect(s.Shaq.headline).toBe("91% of his shots came within 10 ft of the basket.");
    expect(s.Durant.headline).toBe("He made 79.8% of his shots at the rim (0–3 ft). The league made 63.5%.");
    expect(s.Giannis.headline).toBe("He made 77.7% of his shots at the rim (0–3 ft). The league made 66.7%.");
    expect(s.LeBron.headline).toBe("He made 77.6% of his shots at the rim (0–3 ft). The league made 63.1%.");
    expect(s.DeRozan.kicker).toBe("Unusual for 2016-17");
    expect(s.Curry.kicker).toBe("Well above the 2015-16 league rate");
  });
  it("gives the headline as structured display data with the same values (owner, Dec 15)", () => {
    expect(s.Curry.lead).toMatchObject({ type: "accuracy", zone: "x3p", zoneLabel: "on threes inside 30 ft" });
    const c = s.Curry.lead as { player: number; league: number };
    expect((c.player * 100).toFixed(1)).toBe("45.3");
    expect((c.league * 100).toFixed(1)).toBe("35.9");
    expect(s.Lillard.lead).toMatchObject({ type: "share", figure: "4%", caption: "of his three-point attempts came from the corners", group: null, title: "Few of his threes come from the corners" });
    expect(s.DeRozan.lead).toMatchObject({ type: "share", figure: "55%", caption: "of his shots came from mid-range (10 ft to the 3-point line)", group: "mid", title: "He lives in the mid-range" });
    expect(s.Shaq.lead).toMatchObject({ type: "share", figure: "91%", caption: "of his shots came within 10 ft of the basket", group: "close", title: "He does his damage inside" });
    // The comparison group is named beside the discovery (owner, Dec 28).
    expect((s.Shaq.lead as { context: string }).context).toMatch(/^A higher share than \d+% of players with 300\+ shots in 1999-00\.$/);
    // Rows carry the same figure their text starts with, and a caption without it.
    for (const who of Object.keys(s)) for (const o of s[who].observations.filter((x) => x.figure)) {
      expect(o.text).toContain(o.figure!);
      expect(o.caption).not.toContain(o.figure!);
    }
  });
  it("never repeats the headline's number in the rows, and keeps at most 3 short rows", () => {
    for (const x of Object.values(s)) {
      const nums = x.headline.match(/\d+(\.\d)?%/g) ?? [];
      expect(x.observations.length).toBeGreaterThanOrEqual(2);
      expect(x.observations.length).toBeLessThanOrEqual(3);
      for (const o of x.observations) {
        for (const n of nums) expect(o.text.includes(n), `${x.headline} / ${o.text}`).toBe(false);
        expect(o.text.length).toBeLessThanOrEqual(90);
      }
    }
    expect(rows("DeRozan")[0]).toBe("37% within 10 ft · 8% threes");
    expect(rows("Curry")[0]).toBe("55% threes, unusually high · 31% within 10 ft · 14% mid-range (10 ft–3-pt line)");
  });
  it("keeps the full comparisons for the details, re-derived from the raw shots", () => {
    expect(s.DeRozan.details[0]).toMatch(/^55% of his shots came from mid-range \(10 ft to the 3-point line\) \(843 of 1,545\), a higher share than 9\d% of 2016-17 players with 300\+ shots\.$/);
    expect(s.Lillard.details).toContain("Corner threes: 27 of 674 (4%), a lower share than 97% of 2019-20 players with 50+ threes.");
    expect(s.Curry.details.find((d) => d.startsWith("Accuracy"))).toMatch(/^Accuracy: 380 of 839 \(45\.3%\) on threes inside 30 ft; the league made 35\.9%/);
    expect(s.Giannis.details).toContain("Field-goal points: 1,066 of 1,459 (73%) came within 10 ft of the basket; free throws aren't included.");
  });
  it("never states 100%: he is part of the comparison group", () => {
    expect(summary(2025, "derozde01").details[0]).toMatch(/a higher share than 99% of 2024-25/);
  });
  it("leaves 30+ ft threes out of accuracy notes (heaves can't be separated)", () => {
    for (const [id, season] of CASES) expect(summary(season, id).observations.find((o) => o.kind === "accuracy")?.zones[0]).not.toBe("x3d");
  });
  it("every accuracy fact clears 2.5 standard errors on 75+ attempts, and is positive", () => {
    for (const [id, season] of CASES) {
      const x = summary(season, id);
      const d = x.details.find((t) => t.startsWith("Accuracy"));
      if (!d) continue;
      const [, made, att] = d.match(/^Accuracy: ([\d,]+) of ([\d,]+)/)!;
      const a = Number(att.replace(",", "")), m = Number(made.replace(",", ""));
      const z = (Object.keys(ZONE_LABEL) as (keyof typeof ZONE_LABEL)[]).find((k) => shootingProfile(decodeShots(file(season, id))).zones[k].attempts === a)!;
      const lg = league(season).zones[z].fg_pct!;
      expect(a).toBeGreaterThanOrEqual(75);
      expect((m / a - lg) / Math.sqrt((lg * (1 - lg)) / a)).toBeGreaterThanOrEqual(ACCURACY_Z);
    }
  });
  it("never states defense, difficulty or intent", () => {
    for (const x of Object.values(s)) for (const t of [x.headline, ...x.observations.map((o) => o.text), ...x.details]) expect(t).not.toMatch(/contest|difficult|tough|defen|pressure|wants|prefers|likes|loves|elite|best/i);
  });
});

describe("Shooting DNA: safeguards", () => {
  it("gives no summary under 100 located shots", () => {
    const small = fs.readdirSync("public/data/shots/2016").map((f) => f.replace(".json", "")).find((id) => id !== "manifest" && file(2016, id).attempts < 100)!;
    const x = summary(2016, small);
    expect(x.status).toBe("too_few");
    expect(x.observations).toHaveLength(0);
  });
  it("shows where the shots come from but no comparisons between 100 and 299 located shots", () => {
    const mid = fs.readdirSync("public/data/shots/2016").map((f) => f.replace(".json", "")).find((id) => id !== "manifest" && file(2016, id).attempts >= 150 && file(2016, id).attempts < MIN_COMPARE_FGA)!;
    const x = summary(2016, mid);
    expect(x.status).toBe("limited");
    expect(x.observations.every((o) => o.kind === "selection" || o.kind === "scoring")).toBe(true);
    expect(x.withheld.join(" ")).toMatch(/need 300\+ located shots/);
  });
  it("discloses a shot-file gap, and withholds comparisons past a 2% gap", () => {
    const f = file(2017, "mbahalu01"); // 368 located of 378 (2.6%)
    const x = summary(2017, "mbahalu01");
    expect(f.attempts).toBe(368);
    expect(x.coverageNote).toMatch(/recorded for 368 of his 378 field-goal attempts \(10 without a location\)/);
    expect(x.status).toBe("limited");
    const near = summary(2016, "curryst01"); // 1,596 of 1,598
    expect(near.coverageNote).toMatch(/1,596 of his 1,598/);
    expect(near.status).toBe("ok");
  });
});

// Owner, Dec 28 (approved rule): when a season is unusual both ways, the discovery is what he does (the high share),
// not what he avoids. Same ranks and thresholds; across every fixture season, a tendency lead is never a low share
// while a high one is also unusual.
describe("Shooting DNA: high share leads over low", () => {
  it("never leads with a low share when a high share is also unusual", () => {
    for (const [id, season] of CASES) {
      const x = summary(season, id);
      if (x.lead?.type !== "share" || !x.lead.group) continue;
      const high = x.observations.some((o) => o.kind === "selection" && /unusually high/.test(o.text));
      if (high) expect(x.lead.title).toMatch(/inside|beyond the arc|mid-range/);
    }
  });
});
