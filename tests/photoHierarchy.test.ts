import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildHeadshotIndex, rankCandidates, wikimediaWidth, wikimediaOriginalUrl, portraitClass } from "../lib/photoManifest";
import { franchiseKey } from "../lib/teamLogos";
import { COMPARE_MATCHUPS, LINEUP_FEATURE, MAP_FEATURE, CAREER_FEATURE, SHOT_FEATURE } from "../lib/showcase";

// Owner's rules (Dec 3 2026): right player always, never a post-career portrait; then visual consistency first -- the
// portrait class (studio cut-out > masked studio headshot > game photo) -- and within a class the season's own team,
// the same franchise, then others, with a photo too small for its frame after a sharp one.
const P = path.join(__dirname, "..", "public", "photos");
const j = (f: string) => JSON.parse(fs.readFileSync(path.join(P, f), "utf8"));
const idx = buildHeadshotIndex(j("nba_ids.json"), j("nba_headshots.json"), j("historical_headshots.json"), j("photo_eras.json"), j("era_photos.json"), j("portrait_masks.json"));
const manifest = JSON.parse(fs.readFileSync(path.join(P, "..", "data", "photo_manifest.json"), "utf8"));
const hero = (id: string, team: string) => rankCandidates(id, 320, idx, manifest[id] ?? null, { team, shape: "wide" })[0];
const card = (id: string, team: string) => rankCandidates(id, 112, idx, manifest[id] ?? null, { team, shape: "wide" })[0];

describe("franchise lineage", () => {
  it("former identities belong to today's franchise", () => {
    for (const [old, cur] of [["SEA", "OKC"], ["NJN", "BRK"], ["VAN", "MEM"], ["WSB", "WAS"], ["NOH", "NOP"], ["NOK", "NOP"], ["CHH", "CHO"], ["CHA", "CHO"]]) {
      expect(franchiseKey(old), old).toBe(franchiseKey(cur));
    }
    expect(franchiseKey("SEA")).not.toBe(franchiseKey("HOU"));
    expect(franchiseKey("NJN")).not.toBe(franchiseKey("NYK"));
  });
});

describe("portrait classes", () => {
  it("studio cut-outs are preferred, masked Basketball-Reference studio headshots acceptable, everything else fallback", () => {
    expect(portraitClass({ cutout: true, source: "nba" })).toBe("preferred");
    expect(portraitClass({ cutout: true, source: "espn" })).toBe("preferred");
    expect(portraitClass({ cutout: false, source: "bbref", mask: "/m.png" })).toBe("acceptable");
    expect(portraitClass({ cutout: false, source: "bbref", mask: "/m.png", action: true })).toBe("fallback");
    expect(portraitClass({ cutout: false, source: "wikimedia", mask: "/m.png" })).toBe("fallback"); // Commons game photos
    expect(portraitClass({ cutout: false, source: "bbref" })).toBe("fallback"); // kept with its background
  });
});

describe("the four players the owner flagged (LeBron, Paul, Rose, Durant) and Kidd", () => {
  for (const [id, team] of [["jamesle01", "CLE"], ["paulch01", "NOH"], ["rosede01", "CHI"], ["duranke01", "OKC"], ["duranke01", "SEA"], ["kiddja01", "NJN"]] as const) {
    it(`${id} ${team}: a studio cut-out at hero and card size, matching the players beside him`, () => {
      for (const c of [hero(id, team), card(id, team)]) {
        expect(portraitClass(c), `${id} ${team}`).toBe("preferred");
        expect(c.lowRes).toBeFalsy();
      }
    });
  }
  it("the era photos stay in the list as fallbacks (Kidd's Nets photo with its credit)", () => {
    const k = rankCandidates("kiddja01", 320, idx, null, { team: "NJN", shape: "wide" }).find((c) => c.src.includes("KiddFTline"));
    expect(k?.credit?.license_name).toBe("CC BY 2.0");
    expect(k?.mask).toBeUndefined();
  });
});

describe("resolution", () => {
  it("never asks Wikimedia for a thumbnail wider than the original", () => {
    expect(wikimediaWidth(400, 780)).toBe(500);
    expect(wikimediaWidth(400, 2000)).toBe(960);
    expect(wikimediaWidth(100)).toBe(250);
    expect(wikimediaWidth(400)).toBe(500); // original size unknown: the old 500px cap
  });
  it("uses the original file when even the largest thumbnail is too small (Chris Paul's 780px Hornets photo)", () => {
    const c = rankCandidates("paulch01", 320, idx, null, { team: "NOH", shape: "wide" }).find((x) => x.src.includes("Chris_Paul_02"))!;
    expect(c.src).toBe("https://upload.wikimedia.org/wikipedia/commons/d/d6/Chris_Paul_02.jpg");
    expect(wikimediaOriginalUrl("https://upload.wikimedia.org/wikipedia/commons/thumb/d/d6/Chris_Paul_02.jpg/330px-Chris_Paul_02.jpg")).toBe(c.src);
    expect(c.src).not.toContain("/thumb/");
    expect(c.lowRes).toBe(false);
  });
  it("an era photo is never pushed onto another team's season (Hamilton's Pistons photo, Bulls season)", () => {
    expect(hero("hamilri01", "CHI").src).not.toContain("pregame");
    expect(card("hamilri01", "CHI").src).not.toContain("pregame");
  });
});

describe("featured seasons (homepage matchups and five, Player Map, Career, Shot Profiles)", () => {
  const featured = [...COMPARE_MATCHUPS.flatMap((m) => [m.a, m.b]), ...LINEUP_FEATURE, MAP_FEATURE, CAREER_FEATURE, SHOT_FEATURE];
  it("every one gets a sharp studio cut-out, so each section reads as one portrait set", () => {
    for (const f of featured) {
      for (const c of [hero(f.id, f.team), card(f.id, f.team)]) {
        expect(portraitClass(c), `${f.id} ${f.team}`).toBe("preferred");
        expect(c.lowRes, `${f.id} ${f.team}`).toBeFalsy();
      }
    }
  });
  it("each matchup pair shares one portrait class", () => {
    for (const m of COMPARE_MATCHUPS) expect(portraitClass(hero(m.a.id, m.a.team)), m.tag).toBe(portraitClass(hero(m.b.id, m.b.team)));
  });
});

describe("masks reviewed on a contact sheet (Dec 3 2026)", () => {
  it("game photos whose outline failed keep their background and are cropped around the face", () => {
    for (const id of ["willico02", "horryro01", "hunteli01", "foxri01", "mcinnje01", "mercero01", "delkto01"]) {
      const c = rankCandidates(id, 112, idx, null, { team: null, shape: "wide" }).find((x) => x.source === "bbref");
      expect(c, id).toBeTruthy();
      expect(c!.mask, id).toBeUndefined();
      expect(c!.face, id).toHaveLength(4);
    }
  });
  it("every other Basketball-Reference photo keeps its reviewed mask", () => {
    const c = rankCandidates("mariosh01", 112, idx, null, { team: null, shape: "wide" }).find((x) => x.source === "bbref");
    expect(c?.mask).toBe("/photos/masks/bbref/mariosh01.png");
  });
});
