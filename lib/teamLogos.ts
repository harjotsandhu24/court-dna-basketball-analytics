/**
 * Team logos, era-aware.
 *
 * Current-season views (DNA Daily, Game DNA, a player's current season) show the team's official logo from the NBA's
 * logo CDN, keyed by the NBA team id the live data already carries -- so it is always the team of that game.
 *
 * A historical player-season gets the franchise's official logo from the same CDN when the team that season had the
 * same identity (name and city) it has today:
 *  - LOGO_SINCE: today's primary logo was itself in use that season (an exact, era-correct mark);
 *  - IDENTITY_SINCE: the season falls after the franchise took its current name and city, so today's official mark is
 *    the same team's own logo (the 2004 Timberwolves, the 2001 Lakers) even where the artwork has since been refreshed.
 * Relocated or renamed identities (NJN, SEA, VAN, NOH/NOK, the CHA Bobcats, WSB, KCK, SDC...) never inherit another
 * identity's mark and show the team-color monogram instead. Multi-team rows ("2TM", "TOT") get no logo. No generic or
 * look-alike art is ever used: every logo is the NBA's own file for that franchise.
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
  // (2019/20-Pres)", SAS "Primary Logo (2017-Pres)". The Lakers aren't listed as exact: the mark dates from 2001-02 but
  // its purple was darkened in 2017-18 and again in 2023-24; they get today's official mark through IDENTITY_SINCE.
  POR: 2018, GSW: 2020, SAS: 2018,
};

export const NBA_TEAM_ID = /^16106127\d{2}$/;

export function logoUrl(teamId: string): string {
  return `https://cdn.nba.com/logos/nba/${teamId}/primary/L/logo.svg`;
}

/**
 * Season (end year) from which the team had today's name and city. Sources: each franchise's own history page on
 * NBA.com (team histories) -- e.g. the Lakers moved to Los Angeles for 1960-61, the Timberwolves debuted in 1989-90,
 * the Bullets became the Wizards for 1997-98, the Clippers moved to Los Angeles for 1984-85.
 * CHH (the 1988-2002 Charlotte Hornets) is the same Charlotte Hornets identity the franchise reclaimed in 2014, so it
 * maps to today's Hornets mark (IDENTITY_ALIAS); the 2004-14 Bobcats (CHA) do not.
 */
export const IDENTITY_SINCE: Readonly<Record<string, number>> = {
  ATL: 1969, BOS: 1947, CHI: 1967, CLE: 1971, DAL: 1981, DEN: 1977, DET: 1958, GSW: 1972, HOU: 1972, IND: 1977,
  LAC: 1985, LAL: 1961, MEM: 2002, MIA: 1989, MIL: 1969, MIN: 1990, NYK: 1947, ORL: 1990, PHI: 1964, PHO: 1969,
  POR: 1971, SAC: 1986, SAS: 1977, TOR: 1996, UTA: 1980, WAS: 1998, OKC: 2009, BRK: 2013, NOP: 2014, CHO: 2015,
  CHH: 1989,
};
/** Historical abbreviations whose identity is today's franchise under another abbreviation. */
const IDENTITY_ALIAS: Readonly<Record<string, string>> = { CHH: "CHO" };

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/**
 * The logo for a team in context, or null (the caller shows the monogram).
 *  - `season` omitted / null: a current-season view -> the official current logo (by NBA team id, else by abbreviation).
 *  - `season` given: a historical season -> the franchise's official logo when LOGO_SINCE or IDENTITY_SINCE covers it.
 */
export function teamLogo(opts: { abbrev?: string | null; teamId?: string | null; season?: number | null }): string | null {
  return teamLogoInfo(opts)?.src ?? null;
}

/** As teamLogo, plus whether the mark is the exact one in use that season ("exact") or the franchise's current mark. */
export function teamLogoInfo(opts: { abbrev?: string | null; teamId?: string | null; season?: number | null }): { src: string; kind: "current" | "exact" | "identity" } | null {
  const ab = (opts.abbrev ?? "").toUpperCase();
  if (opts.season == null) {
    if (opts.teamId && NBA_TEAM_ID.test(opts.teamId)) return { src: logoUrl(opts.teamId), kind: "current" };
    return has(CURRENT_TEAM_IDS, ab) ? { src: logoUrl(CURRENT_TEAM_IDS[ab]), kind: "current" } : null;
  }
  const season = opts.season;
  if (has(LOGO_SINCE, ab) && season >= LOGO_SINCE[ab]) return { src: logoUrl(CURRENT_TEAM_IDS[ab]), kind: "exact" };
  if (has(IDENTITY_SINCE, ab) && season >= IDENTITY_SINCE[ab]) {
    const cur = has(IDENTITY_ALIAS, ab) ? IDENTITY_ALIAS[ab] : ab;
    return has(CURRENT_TEAM_IDS, cur) ? { src: logoUrl(CURRENT_TEAM_IDS[cur]), kind: "identity" } : null;
  }
  return null;
}
