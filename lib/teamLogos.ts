/**
 * Team logos, era-safe.
 *
 * Current-season views (DNA Daily, Game DNA, a player's current season) show the team's official logo from the NBA's
 * logo CDN, keyed by the NBA team id the live data already carries -- so it is always the team of that game.
 *
 * A historical player-season gets a logo only when the franchise's current primary logo was already in use that season
 * (LOGO_SINCE, each with its source). Every other historical season shows the team-color monogram instead: a modern
 * logo is never back-dated onto an older season, and relocated or renamed franchises (NJN, SEA, VAN, NOH, CHA Bobcats,
 * CHH...) never inherit today's mark. Multi-team rows ("2TM", "TOT") get no logo.
 */

/** Current franchise abbreviations (Basketball-Reference and NBA spellings) -> NBA team id. */
export const CURRENT_TEAM_IDS: Readonly<Record<string, string>> = {
  ATL: "1610612737", BOS: "1610612738", BRK: "1610612751", BKN: "1610612751", CHO: "1610612766", CHA: "1610612766",
  CHI: "1610612741", CLE: "1610612739", DAL: "1610612742", DEN: "1610612743", DET: "1610612765", GSW: "1610612744",
  HOU: "1610612745", IND: "1610612754", LAC: "1610612746", LAL: "1610612747", MEM: "1610612763", MIA: "1610612748",
  MIL: "1610612749", MIN: "1610612750", NOP: "1610612740", NYK: "1610612752", OKC: "1610612760", ORL: "1610612753",
  PHI: "1610612755", PHO: "1610612756", PHX: "1610612756", POR: "1610612757", SAC: "1610612758", SAS: "1610612759",
  TOR: "1610612761", UTA: "1610612762", WAS: "1610612764",
};

/**
 * First season (end year) in which today's primary logo was in use, for the franchises where that could be confirmed.
 * Keys are the historical data's own abbreviation for that era. Sources: SportsLogos.net primary-logo pages
 * (MIA "Primary Logo 1999/00-Pres", PHO "Primary Logo 2013-Pres") and the franchise's own launch of the identity
 * (CHI logo unchanged since 1966; OKC from its 2008-09 debut; BRK from the 2012-13 move; NOP from the 2013-14 rename;
 * CHO from the 2014-15 return of the Hornets name).
 */
export const LOGO_SINCE: Readonly<Record<string, number>> = {
  CHI: 1967, MIA: 2000, OKC: 2009, BRK: 2013, NOP: 2014, CHO: 2015, PHO: 2014,
  // Added Dec 2026 from SportsLogos.net primary-logo pages: POR "Primary Logo (2017/18-Pres)", GSW "Primary Logo
  // (2019/20-Pres)", SAS "Primary Logo (2017-Pres)". The Lakers stay on the monogram: the mark dates from 2001-02 but
  // its purple was darkened in 2017-18 and again in 2023-24, so today's file isn't that season's logo.
  POR: 2018, GSW: 2020, SAS: 2018,
};

export const NBA_TEAM_ID = /^16106127\d{2}$/;

export function logoUrl(teamId: string): string {
  return `https://cdn.nba.com/logos/nba/${teamId}/primary/L/logo.svg`;
}

/**
 * The logo for a team in context, or null (the caller shows the monogram).
 *  - `season` omitted / null: a current-season view -> the official current logo (by NBA team id, else by abbreviation).
 *  - `season` given: a historical season -> a logo only when LOGO_SINCE confirms that logo was in use that season.
 */
export function teamLogo(opts: { abbrev?: string | null; teamId?: string | null; season?: number | null }): string | null {
  const ab = (opts.abbrev ?? "").toUpperCase();
  if (opts.season == null) {
    if (opts.teamId && NBA_TEAM_ID.test(opts.teamId)) return logoUrl(opts.teamId);
    return Object.prototype.hasOwnProperty.call(CURRENT_TEAM_IDS, ab) ? logoUrl(CURRENT_TEAM_IDS[ab]) : null;
  }
  const since = Object.prototype.hasOwnProperty.call(LOGO_SINCE, ab) ? LOGO_SINCE[ab] : null;
  if (since == null || opts.season < since) return null;
  return logoUrl(CURRENT_TEAM_IDS[ab]);
}
