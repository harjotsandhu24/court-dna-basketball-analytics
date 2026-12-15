import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PlayingStyleBars from "@/components/PlayingStyleBars";
import { eligibleSeason } from "@/lib/archetypeFan";
import type { PlayerSeasonRecord } from "@/lib/types";

/** Independent audit, Dec 14: an ineligible season's percentiles are reference placements, not eligible-player ranks. */
const season = (y: number): PlayerSeasonRecord[] => JSON.parse(fs.readFileSync(`public/data/seasons/${y}.json`, "utf8"));
const html = (r: PlayerSeasonRecord) => renderToStaticMarkup(createElement(PlayingStyleBars, { traits: r.traits, seasonLabel: r.season_label, smallSample: r.small_sample, eligible: eligibleSeason(r), inlineMeans: false, numbers: true }));
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&rsquo;/g, "'").replace(/\s+/g, " ");

describe("Playing Style for ineligible seasons", () => {
  it("Gobert 2013-14 (434 minutes): reference placements, no rank badges, the numbers kept", () => {
    const r = season(2014).find((x) => x.player === "Rudy Gobert")!;
    expect(eligibleSeason(r)).toBe(false);
    const h = html(r), t = text(h);
    expect(t).toContain("Reference placement, not a rank.");
    expect(t).toMatch(/under 500 minutes or 20 games in 2013-14/);
    expect(t).not.toMatch(/Top 10%|Top 25%|Bottom 10%|Bottom 25%|Above middle|Below middle|Near middle/);
    expect(t).not.toMatch(/eligible players \(500\+ min/);
    expect((h.match(/data-style-band="reference"/g) ?? []).length).toBeGreaterThan(0);
    // every stored percentile still shown, unchanged
    for (const [, v] of Object.entries(r.traits)) if (v != null) expect(h).toContain(`data-style-value="${v}"`);
  });
  it("eligible seasons keep their bands and the eligible-player wording", () => {
    const r = season(2019).find((x) => x.player === "Rudy Gobert")!;
    expect(eligibleSeason(r)).toBe(true);
    const t = text(html(r));
    expect(t).toMatch(/Percentile vs\. 2018-19 eligible players/);
    expect(t).toMatch(/Top 10%/);
    expect(t).not.toContain("Reference placement");
  });
  it("every ineligible season on record renders without a rank badge", () => {
    const bad: string[] = [];
    for (const y of [1997, 2005, 2014, 2026]) for (const r of season(y).filter((x) => !eligibleSeason(x)).slice(0, 40))
      if (/Top 10%|Top 25%|Bottom 10%|Bottom 25%/.test(text(html(r)))) bad.push(`${r.player} ${r.season}`);
    expect(bad).toEqual([]);
  });
});
