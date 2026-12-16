/**
 * Featured player-seasons for the homepage's historical showcases. Every entry is checked against the real season
 * files, the qualified comparison pool and the Player Map by tests/showcase.test.ts (exists, qualified, team, on the
 * map), and no player appears in two showcase sections. Numbers are never stored here: they are loaded at view time.
 */
export type FeaturedSeason = { id: string; season: number; team: string };

export const COMPARE_MATCHUPS: ReadonlyArray<{ tag: string; a: FeaturedSeason; b: FeaturedSeason }> = [
  { tag: "2008-09", a: { id: "jamesle01", season: 2009, team: "CLE" }, b: { id: "wadedw01", season: 2009, team: "MIA" } },
  { tag: "Scorers", a: { id: "iversal01", season: 2001, team: "PHI" }, b: { id: "mcgratr01", season: 2003, team: "ORL" } },
  { tag: "Twin Towers", a: { id: "duncati01", season: 2003, team: "SAS" }, b: { id: "robinda01", season: 1998, team: "SAS" } },
  { tag: "Point guards", a: { id: "paulch01", season: 2008, team: "NOH" }, b: { id: "willide01", season: 2008, team: "UTA" } },
];

export const MAP_FEATURE: FeaturedSeason = { id: "curryst01", season: 2016, team: "GSW" };

export const CAREER_FEATURE = { id: "nowitdi01", season: 2011, team: "DAL" };

/** In Build a Five's own slot order: PG, SG, SF, PF, C. */
export const LINEUP_FEATURE: ReadonlyArray<FeaturedSeason & { pos: "PG" | "SG" | "SF" | "PF" | "C" }> = [
  { pos: "PG", id: "rosede01", season: 2011, team: "CHI" },
  { pos: "SG", id: "bryanko01", season: 2006, team: "LAL" },
  { pos: "SF", id: "duranke01", season: 2014, team: "OKC" },
  { pos: "PF", id: "garneke01", season: 2004, team: "MIN" },
  { pos: "C", id: "onealsh01", season: 2000, team: "LAL" },
];

/** Shot Profiles: a full season of recorded shot locations (public/data/shots/2020/lillada01.json). */
export const SHOT_FEATURE: FeaturedSeason = { id: "lillada01", season: 2020, team: "POR" };

/**
 * Shooting DNA preview on the homepage (owner, Dec 16): four switchable star comparisons, Tatum-Kyrie first. Each pair
 * is the query season's closest season in the frozen Shot Patterns files (`public/data/shot_patterns`); the preview reads
 * the percentile, band and numbers from those files at view time. `story` is the editorial headline only.
 */
export interface ShotMatchPreset {
  tag: string;
  a: FeaturedSeason;
  b: FeaturedSeason;
  story: string;
}
export const SHOT_MATCH_PRESETS: ShotMatchPreset[] = [
  { tag: "Tatum & Kyrie", a: { id: "tatumja01", season: 2020, team: "BOS" }, b: { id: "irvinky01", season: 2018, team: "BOS" }, story: "Different positions. Surprisingly similar shots." },
  { tag: "Harden & Edwards", a: { id: "hardeja01", season: 2018, team: "HOU" }, b: { id: "edwaran01", season: 2022, team: "MIN" }, story: "Two generations of star scorers, both living above the break." },
  { tag: "Giannis & Rondo", a: { id: "antetgi01", season: 2015, team: "MIL" }, b: { id: "rondora01", season: 2009, team: "BOS" }, story: "Before the MVPs, a 20-year-old Giannis shot like Rajon Rondo." },
  { tag: "Kobe & Booker", a: { id: "bryanko01", season: 2013, team: "LAL" }, b: { id: "bookede01", season: 2017, team: "PHO" }, story: "Two generations of scorers with remarkably similar shooting patterns." },
];
/** Players the owner allowed to appear in two homepage previews (Dec 16: Kobe, here and in Build a Five). */
export const SHOWCASE_REPEAT_EXCEPTIONS = ["bryanko01"];

/** Players per showcase section, for the no-repeats rule. */
export function showcasePlayers(): Record<string, string[]> {
  return {
    compare: COMPARE_MATCHUPS.flatMap((m) => [m.a.id, m.b.id]),
    map: [MAP_FEATURE.id],
    career: [CAREER_FEATURE.id],
    lineup: LINEUP_FEATURE.map((p) => p.id),
    shots: SHOT_MATCH_PRESETS.flatMap((p) => [p.a.id, p.b.id]),
  };
}
