import { describe, expect, it } from "vitest";
import { careerDiscovery } from "@/lib/careerCallouts";
import type { PlayerSeasonRecord } from "@/lib/types";

// Career Explorer lead (owner, Dec 28): one data-supported change from existing calculations, in a fixed order, never
// a forced storyline. Shot-selection change (5+ points) → largest style-rank change (15+) → best scoring season.
const rec = (i: number, o: { three?: number; rim?: number; traits?: Record<string, number>; pts?: number; qualified?: boolean }) =>
  ({
    season: 2000 + i,
    season_label: `${2000 + i}-${String((i + 1) % 100).padStart(2, "0")}`,
    qualified: o.qualified ?? true,
    shot_dna: { percent_fga_from_x3p_range: o.three ?? 0.3, percent_fga_from_x0_3_range: o.rim ?? 0.3 },
    traits: o.traits ?? {},
    basic: { pts: o.pts ?? 10 },
  }) as unknown as PlayerSeasonRecord;

describe("career discovery", () => {
  it("leads with a real shot-selection change, before and after, naming the seasons", () => {
    const s = [0.2, 0.2, 0.2, 0.3, 0.4, 0.4, 0.4].map((t, i) => rec(i, { three: t }));
    const d = careerDiscovery(s)!;
    expect(d.kind).toBe("shots");
    expect(d.headline).toMatch(/more on three-pointers/);
    expect(d.before).toMatchObject({ label: "First 3 seasons", value: "20%" });
    expect(d.after).toMatchObject({ label: "Last 3 seasons", value: "40%" });
    expect(d.measure).toMatch(/^Playing tendency/);
  });
  it("falls back to the largest style-rank change, naming the comparison group", () => {
    const s = [rec(0, { traits: { Rebounding: 80, Scoring: 50 } }), rec(1, { traits: { Rebounding: 40, Scoring: 60 } })];
    const d = careerDiscovery(s)!;
    expect(d.kind).toBe("rank");
    expect(d.before?.value).toBe("80th");
    expect(d.after?.value).toBe("40th");
    // Owner, Dec 28: a percentile change is worded as a rank, never as a change in his totals or in quality.
    expect(d.headline).toBe("His rebounding rank fell relative to other eligible players.");
    expect(d.measure).toMatch(/^Relative rank/);
    expect(d.unit).toMatch(/eligible players in each season \(500\+ minutes, 20\+ games\)/);
    expect(d.unit).toMatch(/not better basketball/);
  });
  it("forces no storyline: with no real change it states the best scoring season", () => {
    const s = [rec(0, { pts: 12 }), rec(1, { pts: 18.44 }), rec(2, { pts: 15 })];
    const d = careerDiscovery(s)!;
    expect(d.kind).toBe("best");
    expect(d.headline).toMatch(/18\.4 points per game/);
    expect(d.measure).toMatch(/^Actual statistic/);
    expect(d.before).toBeUndefined();
  });
});
