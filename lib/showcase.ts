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
 * Shot Profiles preview on the homepage (owner, Dec 15, Phase C): the historical shooting comparison Klay Thompson
 * 2015-16 -> Buddy Hield 2018-19 (Shot Patterns, frozen method). SHOT_FEATURE stays the Shot Profiles page's own example.
 */
export const SHOT_MATCH_FEATURE: { a: FeaturedSeason; b: FeaturedSeason } = {
  a: { id: "thompkl01", season: 2016, team: "GSW" },
  b: { id: "hieldbu01", season: 2019, team: "SAC" },
};

/** Players per showcase section, for the no-repeats rule. */
export function showcasePlayers(): Record<string, string[]> {
  return {
    compare: COMPARE_MATCHUPS.flatMap((m) => [m.a.id, m.b.id]),
    map: [MAP_FEATURE.id],
    career: [CAREER_FEATURE.id],
    lineup: LINEUP_FEATURE.map((p) => p.id),
    shots: [SHOT_MATCH_FEATURE.a.id, SHOT_MATCH_FEATURE.b.id],
  };
}
