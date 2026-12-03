import { describe, expect, it } from "vitest";
import { teamLogo, teamLogoInfo, CURRENT_TEAM_IDS, LOGO_SINCE, IDENTITY_SINCE } from "../lib/teamLogos";

describe("era-safe team logos", () => {
  it("current-season views use the NBA team id the game carries", () => {
    expect(teamLogo({ teamId: "1610612741" })).toBe("https://cdn.nba.com/logos/nba/1610612741/primary/L/logo.svg");
    expect(teamLogo({ abbrev: "SAC" })).toContain("/1610612758/");
  });
  it("exact era logos where today's mark was already in use", () => {
    expect(teamLogoInfo({ abbrev: "PHO", season: 2014 })).toMatchObject({ kind: "exact" });
    expect(teamLogoInfo({ abbrev: "MIA", season: 2009 })).toMatchObject({ kind: "exact" }); // Heat logo since 1999-00
    expect(teamLogoInfo({ abbrev: "CHI", season: 2011 })).toMatchObject({ kind: "exact" });
  });
  it("otherwise the same franchise identity's official mark (never another identity's)", () => {
    expect(teamLogoInfo({ abbrev: "PHO", season: 2005 })).toMatchObject({ kind: "identity", src: expect.stringContaining("/1610612756/") });
    expect(teamLogoInfo({ abbrev: "CLE", season: 2009 })).toMatchObject({ kind: "identity", src: expect.stringContaining("/1610612739/") });
    expect(teamLogo({ abbrev: "CHH", season: 1997 })).toContain("/1610612766/"); // the 1988-2002 Charlotte Hornets
    expect(teamLogo({ abbrev: "MIN", season: 1989 })).toBeNull(); // before the Timberwolves existed
    expect(teamLogo({ abbrev: "LAC", season: 1984 })).toBeNull(); // San Diego Clippers era
    expect(teamLogo({ abbrev: "WAS", season: 1997 })).toBeNull(); // still the Bullets
  });
  it("Build a Five: real logos for the selected seasons", () => {
    const want: [string, string, number, string][] = [
      ["Rose", "CHI", 2011, "1610612741"], ["Kobe", "LAL", 2006, "1610612747"], ["Kobe", "LAL", 2001, "1610612747"],
      ["Shaq", "LAL", 2000, "1610612747"], ["Durant", "OKC", 2014, "1610612760"], ["Garnett", "MIN", 2004, "1610612750"],
      ["Nash", "PHO", 2005, "1610612756"], ["Duncan", "SAS", 2003, "1610612759"], ["Iverson", "PHI", 2001, "1610612755"],
      ["Garnett", "BOS", 2008, "1610612738"], ["Kidd", "DAL", 2011, "1610612742"], ["Paul", "LAC", 2014, "1610612746"],
    ];
    for (const [who, ab, season, id] of want) expect(teamLogo({ abbrev: ab, season }), `${who} ${ab} ${season}`).toBe(`https://cdn.nba.com/logos/nba/${id}/primary/L/logo.svg`);
  });
  it("multi-team rows and unknown teams get no logo", () => {
    expect(teamLogo({ abbrev: "2TM", season: 2010 })).toBeNull();
    expect(teamLogo({ abbrev: "TOT" })).toBeNull();
  });
  it("every LOGO_SINCE franchise maps to a current team id", () => {
    for (const ab of Object.keys(LOGO_SINCE)) expect(CURRENT_TEAM_IDS[ab]).toMatch(/^16106127\d\d$/);
    for (const ab of Object.keys(IDENTITY_SINCE)) expect(teamLogo({ abbrev: ab, season: 2030 }), ab).toMatch(/\/16106127\d\d\//);
  });
});

describe("portrait logos", async () => {
  const { portraitLogo, portraitLogoTier } = await import("../lib/portraitLogo");
  it("one large faded logo behind every portrait, quieter on small cards; none on tiny photos", () => {
    expect([400, 180, 160, 96, 56, 28, 20, 16].map(portraitLogoTier)).toEqual(["hero", "hero", "card", "card", "compact", "compact", "compact", null]);
    const h = portraitLogo({ team: "CHI", season: 2011, size: 260 })!;
    const c = portraitLogo({ team: "CHI", season: 2011, size: 40 })!;
    for (const l of [h, c]) {
      expect(l.scale).toBeGreaterThanOrEqual(85); // large, behind the player
      expect(l.opacity).toBeGreaterThan(0.1);
      expect(l.opacity).toBeLessThanOrEqual(0.2); // soft
    }
    expect(h.opacity).toBeGreaterThanOrEqual(c.opacity);
  });
  it("no official logo for the season's identity: no logo (the team-color field stays); multi-team rows: none", () => {
    expect(portraitLogo({ team: "SEA", season: 2008, size: 160 })).toBeNull();
    expect(portraitLogo({ team: "2TM", season: 2008, size: 160 })).toBeNull();
  });
  it("masked photos are placed like an NBA headshot: face centred, chest to the bottom edge", async () => {
    const { portraitPlacement } = await import("../lib/portraitLogo");
    const p = portraitPlacement([0.3, 0.1, 0.4, 0.3], 2 / 3, 1);
    expect(p.top + p.height).toBeGreaterThanOrEqual(100);
    const faceCentre = p.left + ((0.3 + 0.2) * p.width);
    expect(Math.abs(faceCentre - 50)).toBeLessThan(1);
    expect((0.3 * p.height)).toBeGreaterThanOrEqual(29);
  });
  it("the season's team decides, never the photo", () => {
    expect(portraitLogo({ team: "CHI", season: 2011, size: 160 })?.src).toContain("1610612741"); // Rose 2010-11 Bulls
    expect(portraitLogo({ team: "LAL", season: 2020, size: 160 })?.src).toContain("1610612747"); // LeBron 2019-20 Lakers
    expect(portraitLogo({ team: "CLE", season: 2009, size: 160 })?.src).toContain("1610612739"); // LeBron 2008-09 Cavaliers
    expect(portraitLogo({ team: "SEA", season: 2008, size: 160 })).toBeNull(); // Durant's SuperSonics: never the Thunder
    expect(portraitLogo({ team: "NJN", season: 2002, size: 160 })).toBeNull(); // Kidd's New Jersey Nets
    expect(portraitLogo({ team: "CHI", season: null, size: 160 })).toBeNull(); // no season context, no logo
    expect(portraitLogo({ team: "DET", season: "current", size: 160 })?.src).toContain("1610612765");
  });
});
