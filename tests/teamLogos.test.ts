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
