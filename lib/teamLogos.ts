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
 * Since Dec 2026 every current franchise also has its earlier primary logos from 1996-97 on (HISTORICAL_LOGOS), so a
 * season shows the mark used that season (LeBron 2008-09: the 2003-10 Cavaliers logo; Curry 2015-16: the 2010-19
 * Warriors bridge); IDENTITY_SINCE now only covers seasons before the data begins.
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
  CHI: 1967, MIA: 2000, OKC: 2009, BRK: 2025, NOP: 2024, CHO: 2015, PHO: 2014,
  // Added Dec 2026 from SportsLogos.net primary-logo pages: POR "Primary Logo (2017/18-Pres)", GSW "Primary Logo
  // (2019/20-Pres)", SAS "Primary Logo (2017-Pres)". The Lakers aren't listed as exact: the mark dates from 2001-02 but
  // its purple was darkened in 2017-18 and again in 2023-24; they get today's official mark through IDENTITY_SINCE.
  POR: 2018, GSW: 2020, SAS: 2018,
  // Added Dec 2026 from each franchise's SportsLogos.net primary-logo history (the "Pres" entry). Earlier seasons get
  // HISTORICAL_LOGOS. The Nets' and Pelicans' current marks date from 2024-25 and 2023-24 (previously 2012-13, 2013-14).
  ATL: 2021, BOS: 1997, CLE: 2023, DAL: 2018, DEN: 2019, DET: 2018, HOU: 2027, IND: 2026, LAC: 2025, LAL: 2024, MEM: 2019,
  MIL: 2016, MIN: 2027, NYK: 2024, ORL: 2026, PHI: 2016, SAC: 2017, TOR: 2021, UTA: 2026, WAS: 2016,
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
 * Primary logos by era (season end years, inclusive) -- of identities that no longer exist and, since Dec 2026, of every
 * current franchise before its present mark -- served from
 * public/logos/historical/. Each is the team's primary logo for exactly those seasons, as catalogued by SportsLogos.net
 * (Chris Creamer's logo archive; page id in `ref`), with transparent backgrounds trimmed and resized to 320px. Where an
 * official NBA publication of the time shows the same mark, it was cross-checked against it: the Charlotte Bobcats'
 * 2006-07 media guide (nba.com/media/bobcats, opponent pages) shows the 1997-2012 New Jersey Nets shield and the
 * 2001-08 SuperSonics mark identically. The 2005-07 New Orleans/Oklahoma City Hornets used the New Orleans Hornets'
 * 2002-08 primary logo.
 */
/**
 * One era's logo. `file` is the primary mark. Four eras (Dec 2026 legibility check) also name the version drawn in small
 * badges (`badge`) and/or behind portraits (`backdrop`), because the primary disappears there; every other era uses
 * `file` everywhere. Each is the same era's own artwork from SportsLogos.net (ref in the comment beside it), except two
 * contrast treatments of black artwork on the site's dark backgrounds (black drawn white, shape unchanged).
 */
export type HistoricalLogo = { from: number; to: number; file: string; ref: string; badge?: string; backdrop?: string };

export const HISTORICAL_LOGOS: Readonly<Record<string, readonly HistoricalLogo[]>> = {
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
  // Current franchises, every primary logo from 1996-97 until today's (added Dec 2026, same source and conventions).
  // Consecutive marks that differ only by a colour shade (under 3% of pixels at display size) share one file:
  // LAC 2015-16/2018-19, LAL 1999-00/2017-18, NYK 2011-12/2022-23, ORL 1989-90/1998-99, WAS 1997-98/2007-08.
  ATL: [
    { from: 1996, to: 2007, file: "ATL-1996", ref: "kqhjtzl2ik3gnxsnwsn8yf002" },
    { from: 2008, to: 2015, file: "ATL-2008", ref: "5mdhgjh3aa92kih09pgi" },
    { from: 2016, to: 2020, file: "ATL-2016", ref: "22091682016" },
  ],
  CLE: [
    { from: 1995, to: 2003, file: "CLE-1995", ref: "faemq40pf86689pq4z8550l5i" },
    { from: 2004, to: 2010, file: "CLE-2004", ref: "5zp5356wfntqosqr3ah5hmdr1" },
    { from: 2011, to: 2017, file: "CLE-2011", ref: "e4701g88mmn7ehz2baynbs6e0" },
    { from: 2018, to: 2022, file: "CLE-2018", ref: "22269212018" },
  ],
  DAL: [
    { from: 1994, to: 2001, file: "DAL-1994", ref: "9bjmx5zlk506mle5slggyeepe" },
    { from: 2002, to: 2017, file: "DAL-2002", ref: "ifk08eam05rwxr3yhol3whdcm" },
  ],
  DEN: [
    { from: 1994, to: 2003, file: "DEN-1994", ref: "tht30q65rj1sca9rhsq5zfoih" },
    { from: 2004, to: 2008, file: "DEN-2004", ref: "xghj2ef1pvufwapfkr5dnsfj2" },
    { from: 2009, to: 2018, file: "DEN-2009", ref: "xeti0fjbyzmcffue57vz5o1gl" },
  ],
  DET: [
    { from: 1997, to: 2001, file: "DET-1997", ref: "enfhamkfyk1vfvdjuzg67fpeg" },
    { from: 2002, to: 2005, file: "DET-2002", ref: "444" },
    { from: 2006, to: 2017, file: "DET-2006", ref: "3079" },
  ],
  GSW: [
    { from: 1989, to: 1997, file: "GSW-1989", ref: "cb02u6k4eyzy3zwkxmivf37hj" },
    { from: 1998, to: 2010, file: "GSW-1998", ref: "1bhcqs6l5t44lw04y1tygdsce" },
    { from: 2011, to: 2019, file: "GSW-2011", ref: "qhhir6fj8zp30f33s7sfb4yw0" },
  ],
  HOU: [
    { from: 1996, to: 2003, file: "HOU-1996", ref: "vr7yd7ghightk5f9g3jh5ltnc" },
    // Badge: the era's "R" alternate (etpzlhc48xgh58agjuln2khsl). Backdrop: its reverse version, a white R
    // (f2wtgg7p42ovwu4flwvdk04h9, red square removed). The thin red wordmark vanished on the red field and in badges.
    { from: 2004, to: 2019, file: "HOU-2004", ref: "8xe4813lzybfhfl14axgzzqeq", badge: "HOU-2004-r", backdrop: "HOU-2004-r-white" },
    { from: 2020, to: 2026, file: "HOU-2020", ref: "23068302020" },
  ],
  IND: [
    { from: 1991, to: 2005, file: "IND-1991", ref: "oj83q73haoquhxqfiurpfhsgf" },
    { from: 2006, to: 2017, file: "IND-2006", ref: "3083" },
    { from: 2018, to: 2025, file: "IND-2018", ref: "22448122018" },
  ],
  LAC: [
    { from: 1985, to: 2010, file: "LAC-1985", ref: "ioxjye9im9phdgfyfxvj1xb71" },
    { from: 2011, to: 2015, file: "LAC-2011", ref: "bvv028jd1hhr8ee8ii7a0fg4i" },
    { from: 2016, to: 2024, file: "LAC-2016", ref: "23654622016" },
  ],
  LAL: [
    { from: 1976, to: 1999, file: "LAL-1976", ref: "erj0m2f35x8mna03t78efb5bl" },
    { from: 2000, to: 2023, file: "LAL-2000", ref: "uig7aiht8jnpl1szbi57zzlsh" },
  ],
  MEM: [
    { from: 2002, to: 2004, file: "MEM-2002", ref: "efgmdqnx7x9vie7e1zkzecqv3" },
    { from: 2005, to: 2018, file: "MEM-2005", ref: "793" },
  ],
  MIA: [
    { from: 1989, to: 1999, file: "MIA-1989", ref: "5569" },
  ],
  MIL: [
    { from: 1994, to: 2006, file: "MIL-1994", ref: "800" },
    { from: 2007, to: 2015, file: "MIL-2007", ref: "0295onf2c4xsbfsxye6i" },
  ],
  MIN: [
    { from: 1997, to: 2008, file: "MIN-1997", ref: "t5mgc3aeqfofhslwi8yzua6ro" },
    { from: 2009, to: 2017, file: "MIN-2009", ref: "zq8qkfni1g087f4245egc32po" },
    { from: 2018, to: 2026, file: "MIN-2018", ref: "23296692018" },
  ],
  NYK: [
    { from: 1996, to: 2011, file: "NYK-1996", ref: "qq6jhhi515f6i5d38errfwyr1" },
    { from: 2012, to: 2023, file: "NYK-2012", ref: "2nn48xofg0hms8k326cqdmuis" },
  ],
  ORL: [
    { from: 1990, to: 2000, file: "ORL-1990", ref: "xbimzdw5yiu03525o34bvqg9g" },
    { from: 2001, to: 2010, file: "ORL-2001", ref: "th2p1ysxo6xd5i4er1vomjghe" },
    { from: 2011, to: 2025, file: "ORL-2011", ref: "wd9ic7qafgfb0yxs7tem7n5g4" },
  ],
  PHI: [
    { from: 1978, to: 1997, file: "PHI-1978", ref: "b63l7nnxd3bl0cxemi3qahbbp" },
    { from: 1998, to: 2009, file: "PHI-1998", ref: "fge4lf9ridpgum631fb0gg9tt" },
    { from: 2010, to: 2015, file: "PHI-2010", ref: "qlpk0etqwelv8artgc7tvqefu" },
  ],
  PHO: [
    { from: 1993, to: 2000, file: "PHO-1993", ref: "5329" },
    { from: 2001, to: 2013, file: "PHO-2001", ref: "g9agfgof0kzui4u445wrsj3e5" },
  ],
  POR: [
    // Badge: the era's pinwheel alternate (61thu01puuyq0kkhk9vdnsgcl); its black stripes drawn white (contrast
    // treatment) so it shows on dark. The 4:1 wordmark was 3px tall in a badge; behind portraits it stays readable.
    { from: 1991, to: 2002, file: "POR-1991", ref: "f82qlr90t1rza3c6f6sjb7phm", badge: "POR-1991-pin" },
    { from: 2003, to: 2003, file: "POR-2003", ref: "5767" },
    { from: 2004, to: 2004, file: "POR-2004", ref: "5768" },
    { from: 2005, to: 2017, file: "POR-2005", ref: "bahmh46cyy6eod2jez4g21buk" },
  ],
  SAC: [
    { from: 1995, to: 2016, file: "SAC-1995", ref: "832" },
  ],
  SAS: [
    { from: 1990, to: 2002, file: "SAS-1990", ref: "e04ylwkfdofkr2ctlerjov26s" },
    { from: 2003, to: 2017, file: "SAS-2003", ref: "827" },
  ],
  TOR: [
    { from: 1996, to: 2008, file: "TOR-1996", ref: "kqmesaae0efg3atwugmeohxga" },
    { from: 2009, to: 2015, file: "TOR-2009", ref: "yfypcwqog6qx8658sn5w65huh" },
    { from: 2016, to: 2020, file: "TOR-2016", ref: "22745782016" },
  ],
  UTA: [
    { from: 1997, to: 2004, file: "UTA-1997", ref: "8316e7nrg5xuouqqo21bjgem9" },
    { from: 2005, to: 2010, file: "UTA-2005", ref: "jy1tqovzbqgvrp2a5phwtvdfh" },
    { from: 2011, to: 2016, file: "UTA-2011", ref: "m2leygieeoy40t46n1qqv0550" },
    // The team's own "on dark" versions of the era's marks: badge, note and ball (23481572017); backdrop, the full
    // primary (23458762017). The primary is navy, invisible on the navy field and dark cards.
    { from: 2017, to: 2022, file: "UTA-2017", ref: "23467492017", badge: "UTA-2017-note", backdrop: "UTA-2017-dark" },
    // All-black marks (no dark-background version is catalogued): contrast treatment, drawn white. Badge: the note
    // alternate (23455152023); backdrop: the primary.
    { from: 2023, to: 2025, file: "UTA-2023", ref: "23485132023", badge: "UTA-2023-note", backdrop: "UTA-2023-white" },
  ],
  WAS: [
    { from: 1998, to: 2011, file: "WAS-1998", ref: "852" },
    { from: 2012, to: 2015, file: "WAS-2012", ref: "b3619brnphtx65s2th4p9eggf" },
  ],
  BRK: [
    { from: 2013, to: 2024, file: "BRK-2013", ref: "hsuff5m3dgiv20kovde422r1f" },
  ],
  NOP: [
    { from: 2014, to: 2023, file: "NOP-2014", ref: "496226812014" },
  ],
};

/** The stored era logos can be switched off with HISTORICAL_LOGOS=off (next.config.ts bakes it into the client). */
export function historicalLogosOn(): boolean {
  return process.env.NEXT_PUBLIC_HISTORICAL_LOGOS !== "0";
}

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
export function teamLogo(opts: LogoQuery): string | null {
  return teamLogoInfo(opts)?.src ?? null;
}

/** `use`: "badge" for small team badges, "backdrop" behind portraits; an era with a version for that use returns it. */
export type LogoQuery = { abbrev?: string | null; teamId?: string | null; season?: number | null; use?: "badge" | "backdrop" };

/** As teamLogo, plus whether the mark is the exact one in use that season ("exact") or the franchise's current mark. */
export function teamLogoInfo(opts: LogoQuery): { src: string; kind: "current" | "exact" | "identity" | "historical" } | null {
  const ab = (opts.abbrev ?? "").toUpperCase();
  if (opts.season == null) {
    if (opts.teamId && NBA_TEAM_ID.test(opts.teamId)) return { src: logoUrl(opts.teamId), kind: "current" };
    return has(CURRENT_TEAM_IDS, ab) ? { src: logoUrl(CURRENT_TEAM_IDS[ab]), kind: "current" } : null;
  }
  const season = opts.season;
  const hist = historicalLogosOn() && has(HISTORICAL_LOGOS, ab) ? HISTORICAL_LOGOS[ab].find((e) => season >= e.from && season <= e.to) : undefined;
  if (hist) return { src: historicalLogoUrl((opts.use === "badge" && hist.badge) || (opts.use === "backdrop" && hist.backdrop) || hist.file), kind: "historical" };
  if (has(LOGO_SINCE, ab) && season >= LOGO_SINCE[ab]) return { src: logoUrl(CURRENT_TEAM_IDS[ab]), kind: "exact" };
  if (has(IDENTITY_SINCE, ab) && season >= IDENTITY_SINCE[ab]) {
    const cur = has(IDENTITY_ALIAS, ab) ? IDENTITY_ALIAS[ab] : ab;
    return has(CURRENT_TEAM_IDS, cur) ? { src: logoUrl(CURRENT_TEAM_IDS[cur]), kind: "identity" } : null;
  }
  return null;
}
