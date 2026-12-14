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
  it("earlier seasons get the franchise's own mark for that era (never today's, never another identity's)", () => {
    expect(teamLogoInfo({ abbrev: "PHO", season: 2005 })).toMatchObject({ kind: "historical", src: "/logos/historical/PHO-2001.webp" });
    expect(teamLogoInfo({ abbrev: "CLE", season: 2009 })).toMatchObject({ kind: "historical", src: "/logos/historical/CLE-2004.webp" });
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
    // Dec 2026: seasons before a franchise's current mark show that era's logo.
    const era: Record<string, string> = { "LAL 2006": "LAL-2000", "LAL 2001": "LAL-2000", "LAL 2000": "LAL-2000", "MIN 2004": "MIN-1997", "PHO 2005": "PHO-2001",
      "SAS 2003": "SAS-2003", "PHI 2001": "PHI-1998", "DAL 2011": "DAL-2002", "LAC 2014": "LAC-2011" };
    for (const [who, ab, season, id] of want) {
      const f = era[`${ab} ${season}`];
      expect(teamLogo({ abbrev: ab, season }), `${who} ${ab} ${season}`).toBe(f ? `/logos/historical/${f}.webp` : `https://cdn.nba.com/logos/nba/${id}/primary/L/logo.svg`);
    }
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
    const logos = cases.map(([t, s]) => portraitLogo({ team: t, season: s, size: 160 })!);
    // Before: a 7x spread at the same opacity. After: within 2.5x. A mark that barely shows on its own field (the thin
    // Bullets wordmark) is lifted only to the opacity ceiling, which keeps every logo a background element. (The 2016-22
    // Jazz now use the team's "on dark" version behind portraits, Dec 2026, so they are no longer held at the ceiling.)
    const capped = logos.filter((l) => l.opacity >= 0.36);
    expect(capped.map((l) => logoKey(l.src))).toEqual(["WSB-1988"]);
    const shown = logos.filter((l) => l.opacity < 0.36).map((l) => l.opacity * LOGO_WEIGHT[logoKey(l.src)!]);
    expect(Math.max(...shown) / Math.min(...shown)).toBeLessThan(2.5);
    // The Rockets' red ball on a red field is lifted; the Timberwolves' bright mark is toned down.
    // (today's marks, in use from 2026-27)
    expect(portraitLogo({ team: "HOU", season: 2027, size: 160 })!.opacity).toBeGreaterThan(portraitLogo({ team: "MIN", season: 2027, size: 160 })!.opacity * 2.5);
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
    expect(portraitLogo({ team: "LAL", season: 2020, size: 160 })?.src).toBe("/logos/historical/LAL-2000.webp"); // LeBron 2019-20 Lakers (that era's mark)
    expect(portraitLogo({ team: "LAL", season: 2024, size: 160 })?.src).toContain("1610612747"); // today's Lakers mark from 2023-24
    expect(portraitLogo({ team: "CLE", season: 2009, size: 160 })?.src).toBe("/logos/historical/CLE-2004.webp"); // LeBron 2008-09 Cavaliers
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
    expect(teamLogo({ abbrev: "BRK", season: 2013 })).toBe("/logos/historical/BRK-2013.webp"); // Brooklyn's 2012-24 shield
    expect(teamLogo({ abbrev: "BRK", season: 2025 })).toContain("/1610612751/"); // today's mark from 2024-25
    expect(teamLogo({ abbrev: "OKC", season: 2009 })).toContain("/1610612760/");
    expect(teamLogo({ abbrev: "WAS", season: 1998 })).toBe("/logos/historical/WAS-1998.webp"); // Wizards' first mark, 1997-98
  });
  it("current-season views are unaffected (CHA today is the Hornets)", () => {
    expect(teamLogo({ abbrev: "CHA" })).toContain("/1610612766/");
  });
});

describe("era-correct logos for every current franchise (Dec 2026)", async () => {
  const fs = await import("fs");
  const { HISTORICAL_LOGOS } = await import("../lib/teamLogos");
  const { LOGO_WEIGHT } = await import("../lib/logoWeight");
  const FORMER = new Set(["NJN", "SEA", "VAN", "CHH", "NOH", "NOK", "CHA", "WSB"]);
  it("the owner's examples show the mark used that season", () => {
    expect(teamLogo({ abbrev: "GSW", season: 2016 })).toBe("/logos/historical/GSW-2011.webp"); // Curry 2015-16: the bridge
    expect(teamLogo({ abbrev: "CLE", season: 2009 })).toBe("/logos/historical/CLE-2004.webp"); // LeBron 2008-09
    expect(teamLogo({ abbrev: "MIN", season: 2004 })).toBe("/logos/historical/MIN-1997.webp"); // Garnett 2003-04
  });
  it("every era's first and last season use its file; the next season moves on to the next mark", () => {
    for (const [ab, eras] of Object.entries(HISTORICAL_LOGOS)) {
      if (FORMER.has(ab)) continue;
      eras.forEach((e, i) => {
        for (const season of [Math.max(e.from, 1997), e.to]) expect(teamLogo({ abbrev: ab, season }), `${ab} ${season}`).toBe(`/logos/historical/${e.file}.webp`);
        const next = eras[i + 1];
        if (next) expect(next.from, `${ab} ${e.file}`).toBe(e.to + 1);
        else {
          expect(LOGO_SINCE[ab], `${ab} today's mark follows ${e.file}`).toBe(e.to + 1);
          expect(teamLogoInfo({ abbrev: ab, season: e.to + 1 }), `${ab} ${e.to + 1}`).toMatchObject({ kind: "exact" });
        }
      });
    }
  });
  it("no player-season in the data (1996-97 on) falls back to today's mark by identity alone", () => {
    const misses: string[] = [];
    for (const f of fs.readdirSync("public/data/seasons")) {
      const season = parseInt(f);
      for (const r of JSON.parse(fs.readFileSync(`public/data/seasons/${f}`, "utf8")) as { team: string }[]) {
        if (teamLogoInfo({ abbrev: r.team, season })?.kind === "identity") misses.push(`${r.team} ${season}`);
      }
    }
    expect([...new Set(misses)]).toEqual([]);
  });
  it("every era file has a measured weight, so it fades like the others", () => {
    for (const eras of Object.values(HISTORICAL_LOGOS)) for (const e of eras) expect(LOGO_WEIGHT[e.file], e.file).toBeGreaterThan(0);
  });
  it("current-season views still use the NBA's official logo", () => {
    for (const [ab, id] of Object.entries(CURRENT_TEAM_IDS)) expect(teamLogo({ abbrev: ab }), ab).toBe(`https://cdn.nba.com/logos/nba/${id}/primary/L/logo.svg`);
    expect(teamLogo({ teamId: "1610612745" })).toContain("/1610612745/");
  });
});

describe("legibility versions for four eras (Dec 2026)", async () => {
  const fs = await import("fs");
  const { HISTORICAL_LOGOS, historicalLogoUrl } = await import("../lib/teamLogos");
  const { LOGO_WEIGHT } = await import("../lib/logoWeight");
  const { portraitLogo } = await import("../lib/portraitLogo");
  const cases: [string, number, string, string, string][] = [
    // team, a season in the era, primary, badge, backdrop
    ["UTA", 2018, "UTA-2017", "UTA-2017-note", "UTA-2017-dark"],
    ["UTA", 2024, "UTA-2023", "UTA-2023-note", "UTA-2023-white"],
    ["HOU", 2018, "HOU-2004", "HOU-2004-r", "HOU-2004-r-white"],
    ["POR", 2000, "POR-1991", "POR-1991-pin", "POR-1991"],
  ];
  const url = (f: string) => `/logos/historical/${f}.webp`;
  it("badges and portrait backdrops get the legible version of that same era; the primary stays the default", () => {
    for (const [ab, season, primary, badge, backdrop] of cases) {
      expect(teamLogo({ abbrev: ab, season }), `${ab} ${season}`).toBe(url(primary));
      expect(teamLogo({ abbrev: ab, season, use: "badge" }), `${ab} ${season} badge`).toBe(url(badge));
      expect(teamLogo({ abbrev: ab, season, use: "backdrop" }), `${ab} ${season} backdrop`).toBe(url(backdrop));
      expect(portraitLogo({ team: ab, season, size: 280 })?.src, `${ab} ${season} portrait`).toBe(url(backdrop));
    }
  });
  it("the versions cover exactly those eras' seasons", () => {
    for (const [ab, s, from] of [["UTA", 2017, "UTA-2017-note"], ["UTA", 2022, "UTA-2017-note"], ["UTA", 2023, "UTA-2023-note"], ["UTA", 2025, "UTA-2023-note"],
      ["HOU", 2004, "HOU-2004-r"], ["HOU", 2019, "HOU-2004-r"], ["POR", 1997, "POR-1991-pin"], ["POR", 2002, "POR-1991-pin"]] as [string, number, string][])
      expect(teamLogo({ abbrev: ab, season: s, use: "badge" }), `${ab} ${s}`).toBe(url(from));
    expect(teamLogo({ abbrev: "UTA", season: 2016, use: "badge" })).toBe(url("UTA-2011"));
    expect(teamLogo({ abbrev: "HOU", season: 2020, use: "badge" })).toBe(url("HOU-2020"));
    expect(teamLogo({ abbrev: "POR", season: 2003, use: "badge" })).toBe(url("POR-2003"));
    expect(teamLogo({ abbrev: "UTA", season: 2026, use: "badge" })).toContain("/1610612762/"); // today's mark
  });
  it("no other era changes: badge and backdrop are its primary file", () => {
    const fixed = new Set(cases.map((c) => c[2]));
    for (const [ab, eras] of Object.entries(HISTORICAL_LOGOS)) for (const e of eras) {
      if (fixed.has(e.file)) continue;
      expect(e.badge ?? e.backdrop, e.file).toBeUndefined();
      expect(teamLogo({ abbrev: ab, season: Math.max(e.from, 1997), use: "badge" }), e.file).toBe(historicalLogoUrl(e.file));
    }
  });
  it("every version file exists, is small and has a measured weight", () => {
    for (const [, , , badge, backdrop] of cases) for (const f of [badge, backdrop]) {
      const p = `public${url(f)}`;
      expect(fs.existsSync(p), f).toBe(true);
      expect(fs.statSync(p).size, f).toBeLessThan(50 * 1024);
      expect(LOGO_WEIGHT[f], f).toBeGreaterThan(0);
    }
  });
  it("current-season badges are unaffected", () => {
    expect(teamLogo({ abbrev: "UTA", use: "badge" })).toContain("/1610612762/");
    expect(teamLogo({ teamId: "1610612745", use: "badge" })).toContain("/1610612745/");
  });
});
