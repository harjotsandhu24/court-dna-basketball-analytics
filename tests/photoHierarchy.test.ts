import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildHeadshotIndex, rankCandidates, wikimediaWidth, wikimediaOriginalUrl, MAX_FACE_UPSCALE } from "../lib/photoManifest";
import { franchiseKey } from "../lib/teamLogos";
import { COMPARE_MATCHUPS, LINEUP_FEATURE, MAP_FEATURE, CAREER_FEATURE, SHOT_FEATURE } from "../lib/showcase";

// Owner's photo hierarchy (Dec 3 2026): right player always; the season's own team; the same franchise under another
// name; a clear playing-era headshot; and only then a same-team photo too small for the frame it is drawn in.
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

describe("Jason Kidd 2001-02 Nets", () => {
  it("the Compare hero gets a sharp Nets photo, kept with its background and cropped around the face", () => {
    const c = hero("kiddja01", "NJN");
    expect(c.src).toContain("KiddFTline.jpg");
    expect(c.teams).toEqual(["NJN"]);
    expect(c.mask).toBeUndefined(); // arms raised: no cut-out
    expect(c.face).toHaveLength(4);
    expect(c.lowRes).toBe(false);
    expect(c.credit).toMatchObject({ license_name: "CC BY 2.0", source_page: "https://commons.wikimedia.org/wiki/File:KiddFTline.jpg" });
    expect(c.credit?.attribution_text).toContain("The CJM");
  });
  it("small cards keep the Nets Basketball-Reference headshot, which is sharp at that size", () => {
    expect(card("kiddja01", "NJN")).toMatchObject({ source: "bbref", team: "NJN", mask: "/photos/masks/bbref/kiddja01.png", lowRes: false });
  });
  it("the 120x180 headshot is marked too small for the hero, not for the card", () => {
    const all = rankCandidates("kiddja01", 320, idx, null, { team: "NJN", shape: "wide" });
    expect(all.find((c) => c.source === "bbref")).toMatchObject({ lowRes: true });
    expect((all.find((c) => c.source === "bbref")?.facePx ?? 0) * MAX_FACE_UPSCALE).toBeLessThan(0.397 * 320 * 0.73);
  });
  it("his other teams keep their photos", () => {
    expect(hero("kiddja01", "DAL").src).not.toContain("KiddFTline");
    expect(hero("kiddja01", "NYK").src).not.toContain("KiddFTline");
  });
});

describe("Kevin Durant 2007-08 SuperSonics", () => {
  it("gets his Thunder-era photo (same franchise) at every size, never the Rockets headshot", () => {
    for (const c of [hero("duranke01", "SEA"), card("duranke01", "SEA")]) {
      expect(c.src).toContain("Kevin_Durant_Feb_2014");
      expect(c.lowRes).toBe(false);
    }
  });
  it("his Rockets season still gets the Rockets headshot", () => {
    expect(hero("duranke01", "HOU")).toMatchObject({ source: "nba", team: "HOU" });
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
    const c = hero("paulch01", "NOH");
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

describe("featured seasons (homepage, Compare matchups, Build a Five, Player Map, Career, Shot Profiles)", () => {
  const featured = [...COMPARE_MATCHUPS.flatMap((m) => [m.a, m.b]), ...LINEUP_FEATURE, MAP_FEATURE, CAREER_FEATURE, SHOT_FEATURE];
  // Checked by eye on Dec 3 2026: no verified, licensed photo from that team or franchise exists on Wikimedia Commons.
  // McGrady: no Magic photo at all. Deron Williams: the only Jazz photo has his head tilted ~25 degrees as he leans
  // toward a child at a school event, which doesn't work as a portrait.
  const documented: Record<string, string> = { "mcgratr01 ORL": "HOU", "willide01 UTA": "CLE" };
  it("each shows a sharp photo from that team or franchise, a team-neutral one, or a documented exception", () => {
    for (const f of featured) {
      const c = hero(f.id, f.team);
      expect(c, f.id).toBeTruthy();
      expect(c.lowRes, `${f.id} ${f.team} sharp`).toBeFalsy();
      const shown = [c.team, ...(c.teams ?? [])].filter(Boolean) as string[];
      const ok = shown.length === 0 || c.unmarked || shown.some((t) => franchiseKey(t) === franchiseKey(f.team)) || documented[`${f.id} ${f.team}`] === shown[0];
      expect(ok, `${f.id} ${f.team} shows ${shown.join("/")}`).toBe(true);
    }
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
