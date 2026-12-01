import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { contrast, pairColors, tooClose, DEFAULT_A, DEFAULT_B } from "../lib/teamChartColors";
import { placeLabels } from "../lib/mapLabels";
import { plainCareerNote } from "../lib/careerCallouts";
import { buildHeadshotIndex, rankCandidates } from "../lib/photoManifest";
import { COMPARE_MATCHUPS, LINEUP_FEATURE } from "../lib/showcase";
import type { PlayerSeasonRecord } from "../lib/types";

const P = path.join(__dirname, "..", "public", "photos");
const j = (f: string) => JSON.parse(fs.readFileSync(path.join(P, f), "utf8"));
const idx = buildHeadshotIndex(j("nba_ids.json"), j("nba_headshots.json"), j("historical_headshots.json"), j("photo_eras.json"));

describe("team-color comparison charts", () => {
  const teams = ["ATL", "BOS", "NJN", "BRK", "CHH", "CHA", "CHI", "CLE", "DAL", "DEN", "DET", "GSW", "HOU", "IND", "LAC", "LAL", "MEM", "VAN", "MIA", "MIL", "MIN", "NOH", "NOP", "NYK", "OKC", "SEA", "ORL", "PHI", "PHO", "POR", "SAC", "SAS", "TOR", "UTA", "WAS"];
  it("every pairing is readable (4.5:1 on the lightest chart panel) and the two players are told apart", () => {
    for (const a of teams) for (const b of teams) {
      const p = pairColors(a, b);
      expect(contrast(p.a, "#1c2130"), `${a} ${p.a}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.b, "#1c2130"), `${b} ${p.b}`).toBeGreaterThanOrEqual(4.5);
      expect(tooClose(p.a, p.b), `${a} vs ${b}: ${p.a} ${p.b}`).toBe(false);
    }
  });
  it("uses the season's own team (Spurs silver, Rockets red) and the defaults for unknown or multi-team rows", () => {
    expect(pairColors("SAS", "HOU")).toEqual({ a: "#c4ced4", b: expect.stringMatching(/^#d[0-9a-f]{5}$/) });
    expect(pairColors("2TM", null)).toEqual({ a: DEFAULT_A, b: DEFAULT_B });
  });
});

describe("Player Map preview labels", () => {
  it("never overlap each other, the selected ring or a highlighted dot, and stay inside the chart", () => {
    const ring = { x: 300, y: 60, r: 16 };
    const dots = [{ x: 210, y: 70, r: 5.5 }, { x: 290, y: 100, r: 5.5 }, { x: 280, y: 112, r: 5.5 }, { x: 600, y: 20, r: 5.5 }];
    const out = placeLabels(
      [{ id: "a", text: "James Harden", x: 210, y: 70 }, { id: "b", text: "Chris Paul", x: 290, y: 100 }, { id: "c", text: "Kyle Lowry", x: 280, y: 112 }, { id: "d", text: "A Very Long Name Near The Edge", x: 600, y: 20 }],
      { width: 640, height: 400, fontSize: 13, charWidth: 7.6, ring, dots },
    );
    const hit = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const l of out) {
      expect(l.box.x).toBeGreaterThanOrEqual(0);
      expect(l.box.x + l.box.w).toBeLessThanOrEqual(640);
      expect(hit(l.box, { x: ring.x - ring.r, y: ring.y - ring.r, w: 2 * ring.r, h: 2 * ring.r })).toBe(false);
      for (const d of dots) expect(hit(l.box, { x: d.x - d.r, y: d.y - d.r, w: 2 * d.r, h: 2 * d.r })).toBe(false);
      for (const m of out) if (m !== l) expect(hit(l.box, m.box)).toBe(false);
    }
    expect(out.map((l) => l.id)).toEqual(expect.arrayContaining(["a", "b", "c"]));
  });
});

describe("plain career note", () => {
  it("states Dirk Nowitzki's change in shot selection with the real averages", () => {
    const career = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "public", "data", "career", "nowitdi01.json"), "utf8")) as PlayerSeasonRecord[];
    const note = plainCareerNote(career, "Dirk")!;
    expect(note).toBe("Dirk took more threes later in his career: about 26% of his shots in his first three seasons, 43% in his last three.");
  });
  it("says nothing for too short a career", () => {
    expect(plainCareerNote([], "X")).toBeNull();
  });
});

describe("photo sets drawn side by side", () => {
  it("lineup and homepage matchups prefer playing-career cut-outs, never a coach portrait", () => {
    for (const f of [...LINEUP_FEATURE, ...COMPARE_MATCHUPS.flatMap((m) => [m.a, m.b])]) {
      const c = rankCandidates(f.id, 280, idx, null, { team: f.team, prefer: "cutout" })[0];
      expect(c, f.id).toBeTruthy();
      expect(c.cutout, `${f.id} gets a cut-out`).toBe(true);
    }
    expect(rankCandidates("nashst01", 280, idx, null, { team: "PHO", prefer: "cutout" }).some((c) => c.src.includes("/959.png"))).toBe(false);
  });
  it("without the group preference the same-team photo still comes first (Nash 2004-05 → Suns photo)", () => {
    expect(rankCandidates("nashst01", 280, idx, null, { team: "PHO" })[0]).toMatchObject({ source: "bbref", team: "PHO" });
  });
});
