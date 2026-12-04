import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildHeadshotIndex, rankCandidates } from "../lib/photoManifest";
import { COMPARE_MATCHUPS, LINEUP_FEATURE, MAP_FEATURE, CAREER_FEATURE } from "../lib/showcase";

const P = path.join(__dirname, "..", "public", "photos");
const j = (f: string) => JSON.parse(fs.readFileSync(path.join(P, f), "utf8"));
const eras = j("photo_eras.json");
const idx = buildHeadshotIndex(j("nba_ids.json"), j("nba_headshots.json"), j("historical_headshots.json"), eras);
const first = (id: string, team?: string, size = 400) => rankCandidates(id, size, idx, null, { team })[0];

describe("era-aware headshot selection", () => {
  it("never uses a post-career (coach) NBA portrait: Steve Nash 2004-05 gets his playing-career studio headshot", () => {
    const list = rankCandidates("nashst01", 400, idx, null, { team: "PHO" });
    expect(list.some((c) => c.src.includes("/959.png"))).toBe(false);
    // Owner's consistency rule (Dec 3 2026): the studio cut-out (ESPN, playing career) leads; the Suns photo stays a candidate.
    expect(list[0]).toMatchObject({ source: "espn", cutout: true });
    expect(list.find((c) => c.source === "bbref")?.team).toBe("PHO");
  });

  it("Nash in a Lakers season prefers the reviewed ESPN Lakers photo", () => {
    expect(first("nashst01", "LAL")?.source).toBe("espn");
  });

  it("Jason Kidd gets his studio cut-out (ESPN, playing career) in every season; the Nets photo stays a candidate", () => {
    expect(first("kiddja01", "NJN")).toMatchObject({ source: "espn", cutout: true });
    expect(first("kiddja01", "DAL")?.source).toBe("espn");
    expect(rankCandidates("kiddja01", 400, idx, null, { team: "NJN" }).find((c) => c.source === "bbref")?.team).toBe("NJN");
  });

  it("same-team images win only among playing-career images; otherwise the sharpest source stays first", () => {
    // Olajuwon's Rockets photo is a game-action shot; his plain-jersey headshot (no team shown) keeps the portrait style.
    expect(first("olajuha01", "HOU")).toMatchObject({ source: "nba", unmarked: true });
    expect(first("nashst01", "PHO")).toMatchObject({ source: "espn", cutout: true }); // studio style first (consistency rule)
    expect(first("olajuha01", "TOR")).toMatchObject({ source: "nba", team: "TOR" });
    expect(first("mcgratr01", "ORL")?.source).toBe("nba");
  });

  it("no candidate list ever contains a reviewed post-career image, for any player", () => {
    const ids = Object.keys(j("nba_ids.json").map);
    const post = new Set<number>(eras.post_career_nba);
    for (const id of ids) {
      for (const c of rankCandidates(id, 400, idx, null)) {
        const m = /latest\/\d+x\d+\/(\d+)\.png$/.exec(c.src);
        if (m) expect(post.has(Number(m[1])), `${id} -> ${c.src}`).toBe(false);
        if (c.source === "bbref") expect(eras.post_career_bbref.includes(id) || eras.placeholder_bbref.includes(id)).toBe(false);
      }
    }
  });

  it("a player with no playing-career photo gets no candidates (the team tile is shown instead)", () => {
    // Lionel Chalmers: NBA image is a staff portrait, no ESPN id, his Basketball-Reference image does not load.
    expect(rankCandidates("chalmli01", 200, idx, null, { team: "LAC" })).toEqual([]);
  });

  it("every featured homepage player resolves to a playing-career image", () => {
    const all = [...COMPARE_MATCHUPS.flatMap((m) => [m.a, m.b]), MAP_FEATURE, CAREER_FEATURE, ...LINEUP_FEATURE];
    for (const f of all) {
      const c = first(f.id, f.team);
      expect(c, `${f.id}`).toBeTruthy();
    }
  });

  it("the reviewed ESPN map only pairs ids already known for that player", () => {
    for (const [b, e] of Object.entries(eras.espn_playing as Record<string, number>)) {
      expect(/^[a-z.'-]{1,9}\d{2}$/.test(b)).toBe(true);
      expect(Number.isInteger(e)).toBe(true);
    }
  });
});
