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
const idx = buildHeadshotIndex(j("nba_ids.json"), j("nba_headshots.json"), j("historical_headshots.json"), j("photo_eras.json"), j("era_photos.json"), j("portrait_masks.json"));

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
    // A cut-out leads unless its jersey was checked and is another team while a same-team photo exists
    // (Durant's Rockets headshot for 2013-14 OKC, LeBron's 76ers for 2008-09 CLE, Paul's Clippers for 2007-08 NOH).
    const wrongJersey = new Set(["duranke01", "jamesle01", "paulch01", "rosede01"]);
    for (const f of [...LINEUP_FEATURE, ...COMPARE_MATCHUPS.flatMap((m) => [m.a, m.b])]) {
      const c = rankCandidates(f.id, 280, idx, null, { team: f.team, prefer: "cutout" })[0];
      expect(c, f.id).toBeTruthy();
      if (wrongJersey.has(f.id)) expect(c.teams ?? [c.team], `${f.id} shows ${f.team}`).toContain(f.team);
      else expect(c.cutout, `${f.id} gets a cut-out`).toBe(true);
    }
    expect(rankCandidates("nashst01", 280, idx, null, { team: "PHO", prefer: "cutout" }).some((c) => c.src.includes("/959.png"))).toBe(false);
  });
  it("without the group preference the same-team photo comes first wherever it is sharp enough (Nash 2004-05 → Suns photo)", () => {
    // Owner's hierarchy (Dec 3 2026): the 120x180 Suns photo leads in cards; in a large frame, where it would be blown up
    // past its own pixels, a clear playing-era headshot (his ESPN Lakers photo, never the post-career NBA one) leads.
    expect(rankCandidates("nashst01", 112, idx, null, { team: "PHO" })[0]).toMatchObject({ source: "bbref", team: "PHO" });
    expect(rankCandidates("nashst01", 160, idx, null, { team: "PHO" })[0]).toMatchObject({ source: "bbref", team: "PHO" });
    const big = rankCandidates("nashst01", 280, idx, null, { team: "PHO" });
    expect(big[0]).toMatchObject({ source: "espn", cutout: true });
    expect(big[0].lowRes).toBeFalsy();
    expect(big.find((c) => c.source === "bbref")).toMatchObject({ team: "PHO", lowRes: true });
  });
});

describe("era photos (verified Commons photos in the season's own uniform)", () => {
  const first = (id: string, team: string, prefer: "cutout" | null = null) => rankCandidates(id, 160, idx, null, { team, prefer })[0];
  it("featured seasons get the photo from that team, with its own credit", () => {
    for (const [id, team, file] of [["jamesle01", "CLE", "LeBron_James_3408968580"], ["rosede01", "CHI", "Derrick_Rose_2"], ["duranke01", "OKC", "Kevin_Durant_Feb_2014"], ["paulch01", "NOH", "Chris_Paul_02"], ["paulch01", "NOK", "Chris_Paul_02"], ["hamilri01", "DET", "Rip_Hamilton_pregame"]] as const) {
      const c = first(id, team);
      expect(c.src, `${id} ${team}`).toContain(file);
      expect(c.credit?.license_name).toBe("CC BY-SA 2.0");
      expect(c.credit?.attribution_text).toContain("Keith Allison");
    }
  });
  it("other seasons keep their existing image (no era photo pushed onto another team)", () => {
    expect(first("jamesle01", "LAL").src).not.toContain("3408968580");
    expect(first("jamesle01", "LAL").src).not.toContain("LeBron_James_2011");
    expect(first("duranke01", "GSW").src).not.toContain("Feb_2014");
    expect(first("paulch01", "LAC").src).not.toContain("Chris_Paul_02");
    expect(first("hamilri01", "CHI").src).not.toContain("pregame");
  });
  it("retained images: Kidd's Nets, Nash's Suns, Wade's Heat, Rice's Hornets", () => {
    expect(first("kiddja01", "NJN")).toMatchObject({ source: "bbref", team: "NJN" });
    expect(first("nashst01", "PHO")).toMatchObject({ source: "bbref", team: "PHO" });
    expect(first("wadedw01", "MIA")).toMatchObject({ source: "nba", team: "MIA" });
    expect(first("ricegl01", "CHH").source).toBe("bbref");
  });
});

describe("wrong-jersey regressions (photo audit, Dec 2026)", () => {
  const first = (id: string, team: string | null, prefer: "cutout" | null = null) => rankCandidates(id, 160, idx, null, { team, prefer })[0];
  const lbEntry = { verification_status: "usable", thumbnail_url: "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e3/LeBron_James_-_51959723161.jpg/400px-LeBron_James_-_51959723161.jpg" } as never;
  it("LeBron 2019-20 Lakers shows his Lakers photo, never the current 76ers headshot", () => {
    for (const prefer of [null, "cutout"] as const) {
      const c = rankCandidates("jamesle01", 160, idx, lbEntry, { team: "LAL", prefer })[0];
      expect(c.src, String(prefer)).toContain("51959723161");
      expect(c.team).toBe("LAL");
    }
  });
  it("LeBron's Heat seasons show the 2011 Heat photo; his Cavaliers seasons the 2009 Cavaliers photo", () => {
    expect(first("jamesle01", "MIA").src).toContain("LeBron_James_2011_(cropped)");
    expect(first("jamesle01", "MIA").credit?.attribution_text).toContain("Keith Allison");
    expect(first("jamesle01", "CLE").src).toContain("3408968580");
    expect(first("jamesle01", "CLE", "cutout").src).toContain("3408968580");
  });
  it("his current 76ers season keeps the NBA headshot", () => {
    expect(first("jamesle01", "PHI", "cutout")).toMatchObject({ source: "nba", team: "PHI" });
    expect(first("jamesle01", "PHI")).toMatchObject({ source: "nba" });
  });
  it("a checked other-team cut-out never leads a group when a same-team photo exists", () => {
    expect(first("duranke01", "OKC", "cutout").src).toContain("Feb_2014");
    expect(first("duranke01", "HOU", "cutout").source).toBe("nba");
  });
  it("every image_team tag and era photo names a real source and a real team", () => {
    const eras = j("photo_eras.json") as { image_team: Record<string, string> };
    const teams = /^(ATL|BOS|BRK|NJN|CHI|CHO|CHA|CHH|CLE|DAL|DEN|DET|GSW|HOU|IND|LAC|LAL|MEM|VAN|MIA|MIL|MIN|NOP|NOH|NOK|NYK|OKC|SEA|ORL|PHI|PHO|POR|SAC|SAS|TOR|UTA|WAS)$/;
    for (const [k, t] of Object.entries(eras.image_team)) {
      expect(k, k).toMatch(/^(nba|espn|bbref|wikimedia):[a-z.'-]+\d{2}$/);
      expect(t, k).toMatch(teams);
    }
    const era = j("era_photos.json") as { photos: Record<string, { player_name: string; teams: string[]; commons_filename: string; thumbnail_url: string }[]> };
    for (const [id, list] of Object.entries(era.photos)) for (const e of list) {
      for (const t of e.teams) expect(t, id).toMatch(teams);
      // The file is named for the player it shows (the photo audit checked each by eye).
      const last = e.player_name.split(" ").pop()!;
      expect(e.commons_filename.includes(last) || e.commons_filename.includes(e.player_name.split(" ")[0]), `${id} ${e.commons_filename}`).toBe(true);
      expect(e.thumbnail_url).toContain(e.commons_filename.replace(/ /g, "_"));
    }
  });
});

describe("portrait system: clean cut-outs everywhere (Dec 2026 owner pass)", () => {
  const masks = (j("portrait_masks.json") as { masks: Record<string, { file: string; face: number[]; aspect: number }> }).masks;
  const first = (id: string, team: string | null) => rankCandidates(id, 160, idx, null, { team })[0];
  it("every mask file exists and every face box is inside its image", () => {
    for (const [k, m] of Object.entries(masks)) {
      expect(fs.existsSync(path.join(P, "masks", m.file)), k).toBe(true);
      const [x, y, w, h] = m.face;
      expect(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.01 && y + h <= 1.01, k).toBe(true);
    }
  });
  it("every era photo is drawn as a masked portrait", () => {
    for (const [id, team] of [["jamesle01", "CLE"], ["jamesle01", "MIA"], ["rosede01", "CHI"], ["duranke01", "OKC"], ["paulch01", "NOH"], ["hamilri01", "DET"]] as const) {
      const c = first(id, team);
      expect(c.mask, `${id} ${team}`).toMatch(/^\/photos\/masks\/wm\//);
      expect(c.face).toHaveLength(4);
    }
  });
  it("Basketball-Reference portraits are masked (no white rectangles)", () => {
    const c = first("kiddja01", "NJN");
    expect(c).toMatchObject({ source: "bbref", mask: "/photos/masks/bbref/kiddja01.png" });
  });
  it("priority: right team first, then the cleanest portrait", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(P, "..", "data", "photo_manifest.json"), "utf8"));
    const lal = rankCandidates("jamesle01", 160, idx, manifest.jamesle01, { team: "LAL" })[0];
    expect(lal.src).toContain("51959723161"); // the Lakers photo beats the 76ers cut-out
    expect(lal.mask).toBe("/photos/masks/wm/LeBron-James-51959723161.png");
    // No Sonics photo exists: the same franchise's Thunder photo (2014) beats his current Rockets headshot (Dec 3 2026).
    const sea = first("duranke01", "SEA");
    expect(sea).toMatchObject({ source: "wikimedia", teams: ["OKC"] });
    expect(sea.src).toContain("Kevin_Durant_Feb_2014");
    expect(first("curryst01", "GSW").source).toBe("nba");
    expect(first("wadedw01", "MIA").source).toBe("nba");
  });
});
