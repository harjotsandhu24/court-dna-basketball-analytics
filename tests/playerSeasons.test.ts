import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { playerSeasonOptions, resolvePlayerSeason, seasonParam } from "@/lib/playerSeasons";
import { lineupSeasons } from "@/lib/lineup";
import type { PlayersIndex, PlayerSeasonRecord } from "@/lib/types";

// Phase 2 (owner): O'Neal's season lists ran to 2025-26. Every player-specific list comes from the player's own records,
// checked here against the real players index and career files.
const idx = JSON.parse(readFileSync("public/data/players_index.json", "utf8")) as PlayersIndex;
const career = (id: string) => (JSON.parse(readFileSync(`public/data/career/${id}.json`, "utf8")) as PlayerSeasonRecord[]).map((r) => r.season);

describe("player-specific season options (real records)", () => {
  it("O'Neal: 1996-97 to 2010-11 only, nothing after his last season", () => {
    const s = playerSeasonOptions(idx.onealsh01, "profile");
    expect(s[0]).toBe(1997);
    expect(s[s.length - 1]).toBe(2011);
    expect(s).toHaveLength(15);
    expect(s.some((y) => y >= 2012)).toBe(false);
    expect(playerSeasonOptions(idx.onealsh01, "map").every((y) => y <= 2011)).toBe(true);
  });
  it("Jordan: keeps the 1999-2001 retirement gap (no seasons invented between 1997-98 and 2001-02)", () => {
    expect(playerSeasonOptions(idx.jordami01, "profile")).toEqual([1997, 1998, 2002, 2003]);
  });
  it("Curry: 2009-10 to 2025-26; the 2019-20 season (5 games, under the minutes floor) isn't offered", () => {
    const s = playerSeasonOptions(idx.curryst01, "profile");
    expect(s[0]).toBe(2010);
    expect(s[s.length - 1]).toBe(2026);
    expect(s).not.toContain(2020);
  });
  it("LeBron: every season 2003-04 to 2025-26; Livingston and Rose keep their injury gaps", () => {
    expect(playerSeasonOptions(idx.jamesle01, "profile")).toEqual(Array.from({ length: 23 }, (_, i) => 2004 + i));
    expect(playerSeasonOptions(idx.livinsh01, "profile")).not.toContain(2008);
    expect(playerSeasonOptions(idx.rosede01, "profile")).not.toContain(2013);
  });
  it("the map offers only qualified seasons; the other features every displayable season", () => {
    for (const id of ["onealsh01", "curryst01", "rosede01", "wembavi01"]) {
      expect(playerSeasonOptions(idx[id], "map")).toEqual([...idx[id].qualified_seasons].sort((a, b) => a - b));
      expect(playerSeasonOptions(idx[id], "shots")).toEqual([...idx[id].seasons].sort((a, b) => a - b));
      expect(lineupSeasons(idx[id])).toEqual(playerSeasonOptions(idx[id], "lineup"));
    }
  });
  it("the index agrees with each player's career file (the Career Explorer's own records)", () => {
    for (const id of ["onealsh01", "jordami01", "curryst01", "jamesle01", "livinsh01", "rosede01", "wembavi01"]) {
      expect(playerSeasonOptions(idx[id], "career")).toEqual(career(id));
    }
  });
  it("no player in the index is offered a season outside his own records", () => {
    for (const [id, e] of Object.entries(idx)) {
      const own = new Set(e.seasons);
      for (const y of playerSeasonOptions(e, "profile")) if (!own.has(y)) throw new Error(`${id} ${y}`);
    }
  });
});

describe("resolving a requested season", () => {
  const shaq = playerSeasonOptions(idx.onealsh01, "profile");
  it("keeps a valid request, defaults to the latest, and replaces a season he never played", () => {
    expect(resolvePlayerSeason(shaq, 2000)).toEqual({ season: 2000, how: "requested" });
    expect(resolvePlayerSeason(shaq, null)).toEqual({ season: 2011, how: "default" });
    expect(resolvePlayerSeason(shaq, 2020)).toEqual({ season: 2011, how: "replaced" });
    expect(resolvePlayerSeason([], 2020).season).toBeNull();
  });
  it("reads only four-digit seasons from a link", () => {
    expect(seasonParam("2001")).toBe(2001);
    expect(seasonParam("abc")).toBeNull();
    expect(seasonParam("")).toBeNull();
    expect(seasonParam(null)).toBeNull();
    expect(seasonParam("20011")).toBeNull();
  });
});
