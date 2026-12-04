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
    expect(teamLogo({ abbrev: "CHH", season: 1997 })).toBe("/logos/historical/CHH-1989.webp"); // the 1988-2002 Hornets' own mark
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
      expect(l.opacity).toBeGreaterThan(0.08);
      expect(l.opacity).toBeLessThanOrEqual(0.36); // soft: a background element even for the weakest mark
    }
    expect(h.opacity).toBeGreaterThanOrEqual(c.opacity);
  });
  it("logos are evened out: similar visible weight on their own team color (Dec 2026)", async () => {
    const { LOGO_WEIGHT, logoKey } = await import("../lib/logoWeight");
    const cases: [string, number][] = [["HOU", 2020], ["MIN", 2020], ["UTA", 2020], ["NJN", 2002], ["SEA", 2008], ["WSB", 1997], ["LAL", 2020], ["BOS", 2020], ["VAN", 2000]];
    const shown = cases.map(([t, s]) => { const l = portraitLogo({ team: t, season: s, size: 160 })!; return l.opacity * LOGO_WEIGHT[logoKey(l.src)!]; });
    // Before: a 7x spread at the same opacity. After: within 2.5x (the thin Bullets wordmark is held back by the
    // opacity ceiling, which keeps every logo a background element).
    expect(Math.max(...shown) / Math.min(...shown)).toBeLessThan(2.5);
    // The Rockets' red ball on a red field is lifted; the Timberwolves' bright mark is toned down.
    expect(portraitLogo({ team: "HOU", season: 2020, size: 160 })!.opacity).toBeGreaterThan(portraitLogo({ team: "MIN", season: 2020, size: 160 })!.opacity * 2.5);
  });
  it("former identities get their own era logo behind the portrait; multi-team rows: none", () => {
    expect(portraitLogo({ team: "SEA", season: 2008, size: 160 })?.src).toBe("/logos/historical/SEA-2002.webp");
    expect(portraitLogo({ team: "2TM", season: 2008, size: 160 })).toBeNull();
  });
  it("masked photos are placed like an NBA headshot: face centred, chest to the bottom edge", async () => {
    const { portraitPlacement } = await import("../lib/portraitLogo");
    const p = portraitPlacement([0.3, 0.1, 0.4, 0.3], 2 / 3, 1);
    expect(p.top + p.height).toBeGreaterThanOrEqual(100);
    const faceCentre = p.left + ((0.3 + 0.2) * p.width);
    expect(Math.abs(faceCentre - 50)).toBeLessThan(1);
    expect(0.3 * p.height).toBeGreaterThanOrEqual(39); // the NBA headshot face size (39.7% of the frame)
    const { ESPN_TO_NBA_TRANSFORM } = await import("../lib/portraitLogo");
    expect(ESPN_TO_NBA_TRANSFORM).toBe("translateY(-7.9%) scale(1.091)");
    const { espnTransform } = await import("../lib/portraitLogo");
    expect(espnTransform(0.14)).toBe(ESPN_TO_NBA_TRANSFORM); // full alignment when the image has the headroom
  });
  it("the season's team decides, never the photo", () => {
    expect(portraitLogo({ team: "CHI", season: 2011, size: 160 })?.src).toContain("1610612741"); // Rose 2010-11 Bulls
    expect(portraitLogo({ team: "LAL", season: 2020, size: 160 })?.src).toContain("1610612747"); // LeBron 2019-20 Lakers
    expect(portraitLogo({ team: "CLE", season: 2009, size: 160 })?.src).toContain("1610612739"); // LeBron 2008-09 Cavaliers
    expect(portraitLogo({ team: "SEA", season: 2008, size: 160 })?.src).toBe("/logos/historical/SEA-2002.webp"); // Durant's SuperSonics: never the Thunder
    expect(portraitLogo({ team: "NJN", season: 2002, size: 160 })?.src).toBe("/logos/historical/NJN-1998.webp"); // Kidd's New Jersey Nets, never Brooklyn
    expect(portraitLogo({ team: "CHI", season: null, size: 160 })).toBeNull(); // no season context, no logo
    expect(portraitLogo({ team: "DET", season: "current", size: 160 })?.src).toContain("1610612765");
  });
});

describe("historical team identities (Dec 2026)", async () => {
  const fs = await import("fs");
  const path = await import("path");
  const { HISTORICAL_LOGOS, historicalLogoUrl } = await import("../lib/teamLogos");
  it("every era logo file exists, is small, and the eras don't overlap", () => {
    for (const [ab, eras] of Object.entries(HISTORICAL_LOGOS)) {
      let last = 0;
      for (const e of eras) {
        const f = path.join(__dirname, "..", "public", historicalLogoUrl(e.file));
        expect(fs.existsSync(f), `${ab} ${e.file}`).toBe(true);
        expect(fs.statSync(f).size, e.file).toBeLessThan(50 * 1024);
        expect(e.from).toBeLessThanOrEqual(e.to);
        expect(e.from, ab).toBeGreaterThan(last);
        last = e.to;
      }
    }
  });
  it("each former identity gets its own mark for the right era, never a successor's", () => {
    const cases: [string, number, string][] = [
      ["NJN", 2002, "NJN-1998"], ["NJN", 1997, "NJN-1991"], ["NJN", 2012, "NJN-1998"],
      ["SEA", 2008, "SEA-2002"], ["SEA", 1998, "SEA-1996"],
      ["VAN", 2000, "VAN-1996"], ["CHH", 2002, "CHH-1989"], ["WSB", 1997, "WSB-1988"],
      ["NOH", 2004, "NOH-2003"], ["NOH", 2011, "NOH-2009"], ["NOK", 2007, "NOH-2003"],
      ["CHA", 2006, "CHA-2005"], ["CHA", 2010, "CHA-2008"], ["CHA", 2014, "CHA-2013"],
    ];
    for (const [ab, season, file] of cases) expect(teamLogo({ abbrev: ab, season }), `${ab} ${season}`).toBe(`/logos/historical/${file}.webp`);
    expect(teamLogo({ abbrev: "BRK", season: 2013 })).toContain("/1610612751/"); // Brooklyn from 2012-13
    expect(teamLogo({ abbrev: "OKC", season: 2009 })).toContain("/1610612760/");
    expect(teamLogo({ abbrev: "WAS", season: 1998 })).toContain("/1610612764/"); // Wizards from 1997-98
  });
  it("current-season views are unaffected (CHA today is the Hornets)", () => {
    expect(teamLogo({ abbrev: "CHA" })).toContain("/1610612766/");
  });
});
