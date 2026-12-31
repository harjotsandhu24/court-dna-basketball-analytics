import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fanArchetype } from "@/lib/archetypeFan";
import { featuredReasonTag, featuredTopShare, type FeaturedStory } from "@/lib/live/derive";
import { AB3_NOTE, zoneScaleMax } from "@/lib/shotPatterns";
import { NON_CORNER_NOTE, ZONE_SHORT } from "@/lib/shotPatternsStory";
import { ZONE_SHORT as LIVE_ZONE } from "@/lib/live/zoneSummary";
import type { CareerExplain, PlayerSeasonRecord, SeasonAverages } from "@/lib/types";

/** Owner's Dec 28 refinements (after stage 2). */
const ROOT = path.join(__dirname, "..");
const src = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const json = <T,>(p: string) => JSON.parse(src(p)) as T;
const AVG = json<SeasonAverages>("public/data/season_averages.json");
const rec = (y: number, name: string) => json<PlayerSeasonRecord[]>(`public/data/seasons/${y}.json`).find((r) => r.player === name)!;
const lead = (r: PlayerSeasonRecord) => fanArchetype(r, json<CareerExplain>(`public/data/career_explain/${r.player_id}.json`), AVG).lead;

describe("featured figures agree with each other (Maxey: 31 of 10,526 higher)", () => {
  const maxey = { kind: "exceptional", higher: 31, pool: 10526, percentile: (100 * (10526 - 32)) / 10526, gameScore: 33, standout: null } as unknown as FeaturedStory;
  it("rank 32 of 10,526 is 0.30%: the tag says Top 0.3%, not 0.4%", () => {
    expect(featuredTopShare(maxey)).toBe("0.3%");
    expect(featuredReasonTag(maxey)).toBe("Top 0.3% this season");
  });
  it("the share never claims less than his rank allows, and ties share his rank", () => {
    for (const [higher, pool] of [[0, 900], [4, 900], [31, 10526], [52, 10526], [190, 10526]]) {
      const v = parseFloat(featuredTopShare({ higher, pool }));
      expect(Math.abs(v - (100 * (higher + 1)) / pool)).toBeLessThanOrEqual(v < 10 ? 0.05 + 1e-9 : 0.5 + 1e-9);
    }
  });
});

describe("zone bar scales hold every displayed share", () => {
  it("Tatum 31% vs Harden 51%: the scale is 0-60%, not 0-50%", () => {
    expect(zoneScaleMax([0.31, 0.51], 0.5)).toBe(0.6);
    expect(zoneScaleMax([0.12, 0.2], 0.5)).toBe(0.5);
    expect(zoneScaleMax([0.7, 0.3], 0.6)).toBe(0.7);
  });
  it("the comparison and Game Shooting DNA bars and their scale labels use it", () => {
    const a = src("components/shooting/SeasonShootingDna.tsx"), g = src("components/live/GameShootingDna.tsx");
    expect(a).not.toMatch(/\/ 0\.5\) \* 100/);
    expect(g).not.toMatch(/\/ 0\.6\) \* 100/);
    expect(a).toContain("bars on one scale (0-{Math.round(scaleMax * 100)}%)");
    expect(g).toContain("Both bars on one scale (0-{Math.round(scaleMax * 100)}% of his shots).");
  });
});

describe("one name for above-the-break threes, explained", () => {
  it("the homepage preview uses the same name and explanation as the rest of the site", () => {
    expect(ZONE_SHORT.ab3).toBe("Above-the-break threes*");
    expect(NON_CORNER_NOTE).toBe("*" + AB3_NOTE);
    expect(AB3_NOTE).toMatch(/outside the corners, under 30 ft\. Deep threes \(30\+ ft\) are counted separately\./);
    expect(LIVE_ZONE.x3p).toBe("Threes under 30 ft");
    for (const f of ["components/shooting/SeasonShootingDna.tsx", "components/live/GameShootingDna.tsx", "components/shooting/ShootingEvolution.tsx"]) expect(src(f)).toContain("AB3_NOTE");
  });
});

describe("archetype wording: no 'big man' for archetypes open to every position (classification unchanged)", () => {
  it("Tatum, Durant and Siakam (listed PF) as Primary Creators read 'A player who…'", () => {
    for (const [y, n] of [[2025, "Jayson Tatum"], [2023, "Kevin Durant"], [2022, "Pascal Siakam"]] as const) {
      const r = rec(y, n);
      expect(r.pos_group).toBe("Big");
      expect(r.archetype).toBe("Primary Creator");
      expect(lead(r)).toMatch(/^A player who /);
    }
  });
  it("Big-only archetypes keep their wording", () => {
    const r = json<PlayerSeasonRecord[]>("public/data/seasons/2024.json").find((x) => x.archetype === "Glass-Cleaning Big" && (x.mp ?? 0) >= 500)!;
    expect(lead(r)).toMatch(/^A big man /);
  });
});

describe("Shooting DNA presentation", () => {
  const s = src("components/shooting/SeasonShootingDna.tsx");
  it("a chosen pair uses the homepage face-off with VS (no score) and leads with its biggest difference", () => {
    expect(s).toContain('<Faceoff a={me} b={pf.player} weak={false} center={<VsRing />} story={pairHeadline(me, pf.player)} band="Your comparison · no similarity score" />');
    expect(s.indexOf("<Faceoff a={me} b={pf.player}")).toBeLessThan(s.indexOf("<Comparison me={me} m={pf.player} custom />"));
    expect(s).toContain("relied more on ${ZONE_FAN[g.k].noun}");
  });
});

describe("homepage: compact jump bar, separated sections, clearer match labels", () => {
  const d = src("components/live/DailyEdition.tsx");
  it("a non-sticky jump bar to sections that exist, each with an anchor that clears the header", () => {
    const nav = d.slice(d.indexOf("data-jump-bar"), d.indexOf("</nav>", d.indexOf("data-jump-bar")));
    expect(nav).not.toMatch(/sticky|fixed/);
    for (const id of ["featured", "trending", "standouts", "matchups"]) expect(d).toMatch(new RegExp(`<section id="${id}"[^>]*scroll-mt-20`));
    expect(src("components/home/HistoricalShowcases.tsx")).toContain('<div id="explore" className="mt-12 scroll-mt-20">');
  });
  it("no 'Story 1 of 2' labels; stories separated by a band, sections by a hairline", () => {
    expect(d).not.toMatch(/Story \{?\d|of \{stories\.length\}/);
    expect(d).toContain("divide-y-[6px] divide-arena-bg border-t-[6px] border-arena-bg");
    expect(d.match(/border-t border-white\/\[0\.06\] pt-8/g)?.length).toBe(3);
  });
  it("match labels: strength-based alike heading / Where they differ / Also close", () => {
    const p = src("components/live/PlayedLike.tsx");
    expect(p).not.toMatch(/>In common<|>Biggest difference<|>Next closest /);
    // Owner, Dec 30: the alike heading follows match strength ("Why they match" only for close and very close).
    expect(p.match(/>\{alikeHeading\(m\.resemblance, weak\)\}</g)?.length).toBe(2);
    expect(p.match(/>Where they differ</g)?.length).toBe(2);
    expect(p).toContain(">Also close <");
  });
});
