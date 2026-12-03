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
 * Relocated, renamed or discontinued identities (NJN, SEA, VAN, CHH, NOH/NOK, the CHA Bobcats, WSB) get that identity's
 * own primary logo for the era (HISTORICAL_LOGOS) -- never a successor's modern mark (Kidd's 2001-02 Nets show the New
 * Jersey Nets shield, not Brooklyn's; Durant's 2007-08 SuperSonics show the Sonics mark, not the Thunder's). Multi-team
 * rows ("2TM", "TOT") get no logo. No generic or look-alike art is ever used.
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
 */
export const IDENTITY_SINCE: Readonly<Record<string, number>> = {
  ATL: 1969, BOS: 1947, CHI: 1967, CLE: 1971, DAL: 1981, DEN: 1977, DET: 1958, GSW: 1972, HOU: 1972, IND: 1977,
  LAC: 1985, LAL: 1961, MEM: 2002, MIA: 1989, MIL: 1969, MIN: 1990, NYK: 1947, ORL: 1990, PHI: 1964, PHO: 1969,
  POR: 1971, SAC: 1986, SAS: 1977, TOR: 1996, UTA: 1980, WAS: 1998, OKC: 2009, BRK: 2013, NOP: 2014, CHO: 2015,
};
const IDENTITY_ALIAS: Readonly<Record<string, string>> = {};

/**
 * Former identities -> today's franchise, by the NBA's official lineage: the Seattle SuperSonics' history belongs to
 * Oklahoma City, the New Jersey Nets' to Brooklyn, the Vancouver Grizzlies' to Memphis, the Washington Bullets' to the
 * Wizards, the New Orleans (and Oklahoma City) Hornets' to the Pelicans, and both the 1988-2002 Charlotte Hornets' and
 * the Bobcats' to today's Charlotte Hornets (the NBA reassigned that history in 2014). Spelling variants included.
 */
const FRANCHISE_OF: Readonly<Record<string, string>> = {
  NJN: "BRK", BKN: "BRK", SEA: "OKC", VAN: "MEM", WSB: "WAS", NOH: "NOP", NOK: "NOP", CHH: "CHO", CHA: "CHO", PHX: "PHO",
};

/** One key per franchise (the NBA team id when known), so a Sonics season and a Thunder photo compare equal. */
export function franchiseKey(abbrev: string | null | undefined): string | null {
  if (!abbrev) return null;
  const ab = abbrev.toUpperCase();
  const cur = has(FRANCHISE_OF, ab) ? FRANCHISE_OF[ab] : ab;
  return has(CURRENT_TEAM_IDS, cur) ? CURRENT_TEAM_IDS[cur] : cur;
}

/**
 * Primary logos of identities that no longer exist, by era (season end years, inclusive), served from
 * public/logos/historical/. Each is the team's primary logo for exactly those seasons, as catalogued by SportsLogos.net
 * (Chris Creamer's logo archive; page id in `ref`), with transparent backgrounds trimmed and resized to 320px. Where an
 * official NBA publication of the time shows the same mark, it was cross-checked against it: the Charlotte Bobcats'
 * 2006-07 media guide (nba.com/media/bobcats, opponent pages) shows the 1997-2012 New Jersey Nets shield and the
 * 2001-08 SuperSonics mark identically. The 2005-07 New Orleans/Oklahoma City Hornets used the New Orleans Hornets'
 * 2002-08 primary logo.
 */
export const HISTORICAL_LOGOS: Readonly<Record<string, readonly { from: number; to: number; file: string; ref: string }[]>> = {
  NJN: [
    { from: 1991, to: 1997, file: "NJN-1991", ref: "2hh70mg3h40yl41tzfpn3gha2" },
    { from: 1998, to: 2012, file: "NJN-1998", ref: "hvkhsaffs9x9zre7gku4vmnte" },
  ],
  SEA: [
    { from: 1996, to: 2001, file: "SEA-1996", ref: "g98gtsog4k7deexgpo81fi0vn" },
    { from: 2002, to: 2008, file: "SEA-2002", ref: "2m7tz2iv8wjusqs6ob11nznri" },
  ],
  VAN: [{ from: 1996, to: 2001, file: "VAN-1996", ref: "7hc558rh9vls8j6fam4hly46n" }],
  CHH: [{ from: 1989, to: 2002, file: "CHH-1989", ref: "3097" }],
  NOH: [
    { from: 2003, to: 2008, file: "NOH-2003", ref: "811" },
    { from: 2009, to: 2013, file: "NOH-2009", ref: "legngwiheii4eld1u0agakxhc" },
  ],
  NOK: [{ from: 2006, to: 2007, file: "NOH-2003", ref: "ipmey2bn8qgparp4tf89" }],
  CHA: [
    { from: 2005, to: 2007, file: "CHA-2005", ref: "8qy7zreof44lznm0kfwvjmvge" },
    { from: 2008, to: 2012, file: "CHA-2008", ref: "tytgxvgwe3r0hwqaehb3lxef7" },
    { from: 2013, to: 2014, file: "CHA-2013", ref: "tmjfk4voqo1v34rm65982p2hu" },
  ],
  WSB: [{ from: 1988, to: 1997, file: "WSB-1988", ref: "emb4en3mu4f9hr0hhhkfkapxc" }],
};

export function historicalLogoUrl(file: string): string {
  return `/logos/historical/${file}.webp`;
}

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/**
 * The logo for a team in context, or null (the caller shows the monogram).
 *  - `season` omitted / null: a current-season view -> the official current logo (by NBA team id, else by abbreviation).
 *  - `season` given: a historical season -> that identity's era logo (HISTORICAL_LOGOS), else the franchise's official
 *    logo when LOGO_SINCE or IDENTITY_SINCE covers it.
 */
export function teamLogo(opts: { abbrev?: string | null; teamId?: string | null; season?: number | null }): string | null {
  return teamLogoInfo(opts)?.src ?? null;
}

/** As teamLogo, plus whether the mark is the exact one in use that season ("exact") or the franchise's current mark. */
export function teamLogoInfo(opts: { abbrev?: string | null; teamId?: string | null; season?: number | null }): { src: string; kind: "current" | "exact" | "identity" | "historical" } | null {
  const ab = (opts.abbrev ?? "").toUpperCase();
  if (opts.season == null) {
    if (opts.teamId && NBA_TEAM_ID.test(opts.teamId)) return { src: logoUrl(opts.teamId), kind: "current" };
    return has(CURRENT_TEAM_IDS, ab) ? { src: logoUrl(CURRENT_TEAM_IDS[ab]), kind: "current" } : null;
  }
  const season = opts.season;
  const hist = has(HISTORICAL_LOGOS, ab) ? HISTORICAL_LOGOS[ab].find((e) => season >= e.from && season <= e.to) : undefined;
  if (hist) return { src: historicalLogoUrl(hist.file), kind: "historical" };
  if (has(LOGO_SINCE, ab) && season >= LOGO_SINCE[ab]) return { src: logoUrl(CURRENT_TEAM_IDS[ab]), kind: "exact" };
  if (has(IDENTITY_SINCE, ab) && season >= IDENTITY_SINCE[ab]) {
    const cur = has(IDENTITY_ALIAS, ab) ? IDENTITY_ALIAS[ab] : ab;
    return has(CURRENT_TEAM_IDS, cur) ? { src: logoUrl(CURRENT_TEAM_IDS[cur]), kind: "identity" } : null;
  }
  return null;
}
