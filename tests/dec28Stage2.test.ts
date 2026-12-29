import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PlayingStyleBars from "@/components/PlayingStyleBars";
import { eligibleSeason } from "@/lib/archetypeFan";
import { featuredReasonTag, type FeaturedStory } from "@/lib/live/derive";
import { ZONE_LABEL } from "@/lib/shotPatterns";
import { ZONE_FAN, ZONE_SHORT } from "@/lib/shotPatternsStory";
import { BANDS } from "@/lib/shotZones";
import { shotZone } from "@/lib/shotLocations";
import type { PlayerSeasonRecord } from "@/lib/types";

/** Dec 28 brief: navigation, zone names, discovery-first sections, two Shooting DNA actions, duplicate column. */
const ROOT = path.join(__dirname, "..");
const src = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const season = (y: number): PlayerSeasonRecord[] => JSON.parse(src(`public/data/seasons/${y}.json`));
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("1. navigation keeps the player, season and game", () => {
  it("Game DNA has a way back to that night's DNA Daily", () => {
    expect(src("app/game/[gameId]/page.tsx")).toMatch(/<Link href=\{`\/daily\/\$\{g\.date\}`\}[^>]*>.*DNA Daily/);
  });
  it("Player Map's Career links keep the selected season", () => {
    const s = src("app/galaxy/page.tsx");
    expect(s).not.toMatch(/href=\{`\/career\/\$\{selectedEntry\.player_id\}`\}/);
    expect(s.match(/\/career\/\$\{selectedEntry\.player_id\}\?season=\$\{selectedEntry\.season\}/g)?.length).toBe(2);
  });
  it("Game Shooting DNA opens the player the visitor came for and links to his season, Shot Profile and Career", () => {
    const s = src("components/live/GameShootingDna.tsx");
    expect(s).toContain('new URLSearchParams(window.location.search).get("player")');
    expect(s).toContain("/players/${who.playerId}/current?game=${gameId}");
    expect(s).toContain("/shots?player=${who.courtDnaId}&season=${LIVE_SEASON}");
    expect(s).toContain("/career/${who.courtDnaId}?season=${LIVE_SEASON}");
  });
});

describe("2. one name per zone, only where the definitions are identical", () => {
  it("the 7-zone and 6-band systems use the same distance boundaries for the four two-point zones", () => {
    // shotZone (tenths of a foot): < 3 ft, < 10 ft, < 16 ft, beyond; both systems index from it (zoneIndex)
    expect([shotZone(0, 29, false), shotZone(0, 30, false), shotZone(0, 99, false), shotZone(0, 100, false), shotZone(0, 159, false), shotZone(0, 160, false)])
      .toEqual(["x0_3", "x3_10", "x3_10", "x10_16", "x10_16", "x16_3p"]);
  });
  it("identical zones read the same: at the rim, close range, mid-range", () => {
    const band = Object.fromEntries(BANDS.map((b) => [b.key, b.label.replace(/[–-]/g, "-")]));
    expect(ZONE_LABEL.rim.replace(/[–-]/g, "-")).toBe(band.x0_3);
    expect(ZONE_LABEL.short.replace(/[–-]/g, "-")).toBe(band.x3_10);
    expect(ZONE_LABEL.mid.replace(/[–-]/g, "-")).toBe(band.x10_16);
    expect(ZONE_SHORT.short).toBe("Close range");
    expect(ZONE_FAN.short.noun).toBe("close-range shots (3–10 ft)");
    expect(src("components/live/GameShootingDna.tsx")).toContain('short: "close-range shots (3–10 ft)"');
  });
  it("distinct zones stay distinct: above-the-break threes are not 'three-pointers' (which include corners)", () => {
    expect(ZONE_LABEL.ab3).toBe("Above-the-break three");
    expect(BANDS.find((b) => b.key === "x3p")!.label).toBe("Three-pointers");
    expect(ZONE_SHORT.ab3).toBe("Non-corner threes*"); // owner's preview wording, kept with its footnote
  });
});

describe("3. discovery first", () => {
  it("Playing Style: a compact 'Stands out' line with his top/bottom-25% traits, every bar kept", () => {
    const r = season(2020).find((x) => x.player === "Jayson Tatum")!;
    const h = renderToStaticMarkup(createElement(PlayingStyleBars, { traits: r.traits, seasonLabel: r.season_label, eligible: eligibleSeason(r), inlineMeans: false }));
    expect(text(h.split('data-style-standout="true"')[1].split("</div>")[0])).toMatch(/Stands out .*Scoring 94th \(top 10%\).*Steals &amp; Blocks 83rd \(top 25%\)/);
    expect(h.match(/data-style-value=/g)!.length).toBe(7);
  });
  it("Playing Style: no standout line for a reference (unranked) season", () => {
    const r = season(2020).find((x) => x.player === "Jayson Tatum")!;
    const h = renderToStaticMarkup(createElement(PlayingStyleBars, { traits: r.traits, seasonLabel: r.season_label, eligible: false, inlineMeans: false }));
    expect(h).not.toContain("data-style-standout");
  });
  it("What made this special: the visible tag is the rule that chose the card", () => {
    const base = { gameScore: 40, pool: 10526, standout: null } as unknown as FeaturedStory;
    expect(featuredReasonTag({ ...base, kind: "fallback", percentile: 90, higher: 400 })).toBe("Best of the night");
    expect(featuredReasonTag({ ...base, kind: "exceptional", percentile: 99.66, higher: 31 })).toBe("Top 0.4% this season");
    expect(featuredReasonTag({ ...base, kind: "exceptional", percentile: 100, higher: 0 })).toBe("#1 this season so far");
    expect(featuredReasonTag({ ...base, kind: "rare", percentile: 98.2, higher: 190, standout: { matching: 4, reached: [] } as never })).toBe("Rare stat line + top 2% this season");
    expect(src("components/live/DailyEdition.tsx").match(/data-featured-reason-tag/g)?.length).toBe(2);
  });
  it("Game Shooting DNA leads with his biggest supported zone change (same zoneLines rule), verdict kept above it", () => {
    const s = src("components/live/GameShootingDna.tsx");
    expect(s).toContain("[...lines.more, ...lines.fewer]");
    expect(s).toContain('b.verdict !== "unusual" && b.verdict !== "usual"');
    expect(s).toContain('"Within his usual range overall"');
    expect(s).toContain("Share of his shots that were {NOUN[top.zone]}.");
  });
  it("Shooting Identity: the league gap is said as makes per 100 attempts (same number as percentage points)", () => {
    expect(src("components/ShootingDnaVisual.tsx")).toContain("About {Math.round(gap)} more makes per 100 attempts than the league");
  });
});

describe("4. Shooting DNA: find similar players vs compare any two", () => {
  const s = src("components/shooting/SeasonShootingDna.tsx");
  it("two clearly named actions", () => {
    expect(s).toContain('["similar", "Find similar players"');
    expect(s).toContain('["compare", "Compare any two"');
    expect(s).toContain("How do two players’ shot patterns differ?");
  });
  it("a chosen pair is descriptive: no score computed, no 'similar' claim, a listed match keeps its validated percentile", () => {
    const fn = s.slice(s.indexOf("function CompareAnyTwo"));
    expect(fn).not.toMatch(/percentileOf|patternPercentile|distance\(/);
    expect(fn).toContain("No similarity score here");
    expect(fn).toContain("file.matches.find((x) => x.id === other.id && x.season === season)");
    expect(s).toContain('!l.startsWith("Their shots spread across the court in a similar way")');
    expect(s).toContain('custom ? "Where they’re alike" : "Why their shooting patterns match"');
  });
});

describe("6. Player Evolution game log", () => {
  it("no second PTS/REB/AST/MIN/TOV column when the chart shows one of them", () => {
    const s = src("components/live/PlayerEvolution.tsx");
    expect(s).toContain('new Set<MetricKey>(["pts", "reb", "ast", "min", "tov"])');
    expect(s).toContain("{extra && <th scope=\"col\" className=\"num\" data-log-metric-col>{def.short}</th>}");
  });
});
