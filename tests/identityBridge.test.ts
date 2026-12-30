/**
 * Dec 30 audit: before 2003 most players had no NBA -> Basketball-Reference bridge entry (8% of 1996-97 games), so a
 * historical game could be matched to the same player's own seasons (a 1997 Jordan game -> Jordan 2002). The bridge now
 * also carries the shot import's verified crosswalk (name and box-score counts per season).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const bridge = JSON.parse(readFileSync("lib/live/data/historical-bridge.json", "utf8")) as { map: Record<string, [string, string, string]>; crosswalk: { added: number } };
const index = JSON.parse(readFileSync("public/data/players_index.json", "utf8")) as Record<string, unknown>;

describe("historical identity bridge", () => {
  it("links every COURT DNA player, one to one", () => {
    const ids = Object.values(bridge.map).map((v) => v[0]);
    expect(new Set(ids).size).toBe(ids.length); // no Basketball-Reference id claimed by two NBA ids
    for (const id of ids) expect(index[id]).toBeDefined();
    expect(new Set(ids).size).toBe(Object.keys(index).length);
  });
  it("covers the 1990s stars the audit found unlinked", () => {
    expect(bridge.map["893"]?.[0]).toBe("jordami01");
    expect(bridge.map["947"]?.[0]).toBe("iversal01");
  });
  it("records how each link was made", () => {
    for (const [, , m] of Object.values(bridge.map)) expect(["name_team", "player_page", "manual", "crosswalk_name_stats", "crosswalk_stats"]).toContain(m);
    expect(bridge.crosswalk.added).toBeGreaterThan(600);
  });
});
