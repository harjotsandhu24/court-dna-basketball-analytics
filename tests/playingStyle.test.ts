import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ordinal, ppgScale, seasonChange, seasonSummary, signed, styleBand, styleRows, STYLE_ORDER } from "@/lib/playingStyle";
import { TRAIT_DIMENSIONS } from "@/lib/config";
import type { PlayerSeasonRecord } from "@/lib/types";

const career = (id: string) => JSON.parse(readFileSync(`public/data/career/${id}.json`, "utf8")) as PlayerSeasonRecord[];

describe("Playing Style rows show the stored percentiles, unchanged", () => {
  it("covers the seven real dimensions, in a fixed order", () => {
    expect([...STYLE_ORDER].sort()).toEqual([...TRAIT_DIMENSIONS].sort());
  });
  it("Curry 2015-16: every value is the stored trait (only rounded for display)", () => {
    const r = career("curryst01").find((x) => x.season === 2016)!;
    for (const row of styleRows(r.traits)) {
      expect(row.value).toBe(r.traits[row.dim]);
      expect(row.shown).toBe(Math.round(r.traits[row.dim] as number));
    }
  });
  it("a missing statistic stays missing (never a 0 bar)", () => {
    const rows = styleRows({ Scoring: 50, Rebounding: null });
    const reb = rows.find((x) => x.dim === "Rebounding")!;
    expect(reb.value).toBeNull();
    expect(reb.band).toBeNull();
  });
});

describe("benchmarks are what the numbers mean", () => {
  it("bands follow the percentile: top 10% means 90th or above; the middle band straddles 50", () => {
    expect(styleBand(90).label).toBe("Top 10%");
    expect(styleBand(89).label).toBe("Top 25%");
    expect(styleBand(75).label).toBe("Top 25%");
    // owner, Dec 21: no "Above/Near/Below middle" labels; the 26th-74th show the number alone
    expect(styleBand(74).label).toBeNull();
    expect(styleBand(50).label).toBeNull();
    expect(styleBand(26).label).toBeNull();
    expect(styleBand(25).label).toBe("Bottom 25%");
    expect(styleBand(10).label).toBe("Bottom 10%");
    // the band uses the number shown: 74.6 (shown "75th") is Top 25%, 10.4 (shown "10th") is Bottom 10%
    expect(styleRows({ Efficiency: 74.6 }).find((x) => x.dim === "Efficiency")!.band!.label).toBe("Top 25%");
    expect(styleRows({ Efficiency: 10.4 }).find((x) => x.dim === "Efficiency")!.band!.label).toBe("Bottom 10%");
  });
  it("ordinals", () => {
    expect([1, 2, 3, 11, 12, 13, 21, 22, 97, 100].map(ordinal)).toEqual(["1st", "2nd", "3rd", "11th", "12th", "13th", "21st", "22nd", "97th", "100th"]);
  });
});

describe("the PPG scale is shared, zero-based, round and never clips a season", () => {
  it("Curry tops out at 32.0: 0-40 in tens", () => {
    expect(ppgScale(career("curryst01").map((r) => r.basic.pts))).toEqual({ max: 40, ticks: [0, 10, 20, 30, 40] });
  });
  it("every real career in a sample: the top tick is at or above his best season, with at most five steps", () => {
    for (const id of ["onealsh01", "jordami01", "jamesle01", "bryanko01", "wembavi01", "livinsh01", "rosede01"]) {
      const pts = career(id).map((r) => r.basic.pts ?? 0);
      const { max, ticks } = ppgScale(pts);
      expect(ticks[0]).toBe(0);
      expect(ticks[ticks.length - 1]).toBe(max);
      expect(max).toBeGreaterThanOrEqual(Math.max(...pts));
      expect(ticks.length - 1).toBeLessThanOrEqual(5);
      const steps = ticks.slice(1).map((t, i) => t - ticks[i]);
      expect(new Set(steps).size).toBe(1);
    }
  });
  it("small and empty inputs still give a usable axis", () => {
    expect(ppgScale([4.2])).toEqual({ max: 5, ticks: [0, 1, 2, 3, 4, 5] });
    expect(ppgScale([]).max).toBeGreaterThan(0);
  });
});

describe("season summary and change notes come only from stored data", () => {
  const c = career("curryst01");
  it("summary is the archetype and its trait tags", () => {
    const r = c.find((x) => x.season === 2016)!;
    expect(seasonSummary(r)).toBe(`${r.archetype}: elite scoring, elite efficiency and elite playmaking for that season.`);
  });
  it("Curry 2015-16 vs 2014-15: the PPG change is the real difference", () => {
    const i = c.findIndex((x) => x.season === 2016);
    const ch = seasonChange(c, i)!;
    expect(ch.fromLabel).toBe("2014-15");
    expect(ch.gap).toBe(false);
    expect(ch.ppg).toEqual({ from: c[i - 1].basic.pts, to: c[i].basic.pts });
    for (const m of ch.moves) expect(Math.abs(m.to - m.from)).toBeGreaterThanOrEqual(15);
  });
  it("Curry 2020-21 is compared with 2018-19, flagged as his previous season on record (2019-20 isn't in the data)", () => {
    const ch = seasonChange(c, c.findIndex((x) => x.season === 2021))!;
    expect(ch.fromLabel).toBe("2018-19");
    expect(ch.gap).toBe(true);
  });
  it("Jordan 2001-02 follows 1997-98 across the retirement gap; a first season has no comparison", () => {
    const j = career("jordami01");
    const ch = seasonChange(j, j.findIndex((x) => x.season === 2002))!;
    expect(ch.fromLabel).toBe("1997-98");
    expect(ch.gap).toBe(true);
    expect(seasonChange(j, 0)).toBeNull();
  });
  it("signed differences", () => {
    expect(signed(6.3)).toBe("+6.3");
    expect(signed(-1.24)).toBe("−1.2");
    expect(signed(0.01)).toBe("no change");
  });
});
