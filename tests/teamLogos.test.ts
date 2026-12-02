import { describe, expect, it } from "vitest";
import { teamLogo, CURRENT_TEAM_IDS, LOGO_SINCE } from "../lib/teamLogos";

describe("era-safe team logos", () => {
  it("current-season views use the NBA team id the game carries", () => {
    expect(teamLogo({ teamId: "1610612741" })).toBe("https://cdn.nba.com/logos/nba/1610612741/primary/L/logo.svg");
    expect(teamLogo({ abbrev: "SAC" })).toContain("/1610612758/");
  });
  it("never back-dates a modern logo onto a historical season", () => {
    expect(teamLogo({ abbrev: "CLE", season: 2009 })).toBeNull();
    expect(teamLogo({ abbrev: "PHO", season: 2005 })).toBeNull(); // Nash's Suns wore the 2000-13 logo
    expect(teamLogo({ abbrev: "PHO", season: 2014 })).toContain("/1610612756/");
    expect(teamLogo({ abbrev: "MIA", season: 2009 })).toContain("/1610612748/"); // Heat logo since 1999-00
    expect(teamLogo({ abbrev: "MIA", season: 1997 })).toBeNull();
  });
  it("relocated or renamed franchises never inherit today's mark", () => {
    for (const ab of ["NJN", "SEA", "VAN", "NOH", "NOK", "CHH", "WSB", "CHA"]) {
      for (const season of [1997, 2003, 2008, 2012]) expect(teamLogo({ abbrev: ab, season }), `${ab} ${season}`).toBeNull();
    }
  });
  it("multi-team rows and unknown teams get no logo", () => {
    expect(teamLogo({ abbrev: "2TM", season: 2010 })).toBeNull();
    expect(teamLogo({ abbrev: "TOT" })).toBeNull();
  });
  it("every LOGO_SINCE franchise maps to a current team id", () => {
    for (const ab of Object.keys(LOGO_SINCE)) expect(CURRENT_TEAM_IDS[ab]).toMatch(/^16106127\d\d$/);
  });
});

describe("portrait logos", async () => {
  const { portraitLogo, portraitLogoTier } = await import("../lib/portraitLogo");
  it("strength follows portrait size: hero > card > compact, none on tiny photos", () => {
    expect([400, 180, 160, 96, 56, 44, 40, 28].map(portraitLogoTier)).toEqual(["hero", "hero", "card", "card", "compact", "compact", null, null]);
    const h = portraitLogo({ team: "CHI", season: 2011, size: 260 })!;
    const c = portraitLogo({ team: "CHI", season: 2011, size: 56 })!;
    expect(h.opacity).toBeGreaterThan(c.opacity);
    expect(c.opacity).toBeLessThanOrEqual(0.1);
  });
  it("era-correct only: the season decides, never the photo", () => {
    expect(portraitLogo({ team: "CHI", season: 2011, size: 160 })?.src).toContain("1610612741"); // Rose 2010-11 Bulls
    expect(portraitLogo({ team: "POR", season: 2020, size: 160 })?.src).toContain("1610612757"); // Lillard 2019-20
    expect(portraitLogo({ team: "CLE", season: 2009, size: 160 })).toBeNull(); // LeBron 2008-09: older Cavs logo -> colour field
    expect(portraitLogo({ team: "CHH", season: 1997, size: 160 })).toBeNull(); // Glen Rice 1996-97 Hornets: never today's mark
    expect(portraitLogo({ team: "MIA", season: 2009, size: 160 })?.src).toContain("1610612748"); // Wade 2008-09
    expect(portraitLogo({ team: "POR", season: 2016, size: 160 })).toBeNull(); // before the 2017-18 logo
    expect(portraitLogo({ team: "CHI", season: null, size: 160 })).toBeNull(); // no season context, no logo
    expect(portraitLogo({ team: "DET", season: "current", size: 160 })?.src).toContain("1610612765");
  });
});
