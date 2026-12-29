import { afterEach, describe, expect, it } from "vitest";
import { teamLogo } from "@/lib/teamLogos";

// Owner, Dec 29: historical logos stay, attributed, and must be easy to disable (HISTORICAL_LOGOS=off).
describe("historical logo switch", () => {
  afterEach(() => { delete process.env.NEXT_PUBLIC_HISTORICAL_LOGOS; });
  it("on by default: an older era gets its stored logo", () => {
    expect(teamLogo({ abbrev: "SEA", season: 1998 })).toMatch(/^\/logos\/historical\//);
  });
  it("off: no stored era logo (the caller shows the team colour and code); current logos unaffected", () => {
    process.env.NEXT_PUBLIC_HISTORICAL_LOGOS = "0";
    const old = teamLogo({ abbrev: "SEA", season: 1998 });
    expect(old === null || !old.startsWith("/logos/historical/")).toBe(true);
    expect(teamLogo({ abbrev: "BOS" })).toMatch(/cdn\.nba\.com/);
  });
});
