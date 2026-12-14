/**
 * How strongly each team logo shows on its own team-color field, so the faded logo behind portraits can be evened out.
 *
 * Measured Dec 2026 in the browser: each logo drawn (contained in a 200px square) at full opacity on the portrait's
 * field color (the team's primary color mixed 44% into the page background), then the mean RGB distance between the
 * logo-covered square and the bare field, as a share of the maximum. A red Rockets ball on a red field scores 0.05; the
 * Timberwolves' light-and-green mark on navy scores 0.31 -- a 7x spread in visibility at the same opacity.
 * portraitLogo divides by this so every logo lands near the same visible weight (within limits; see LOGO_GAIN_RANGE).
 */
export const LOGO_WEIGHT: Readonly<Record<string, number>> = {
  // Current marks, by NBA team id (cdn.nba.com primary logos)
  "1610612737": 0.2772, "1610612738": 0.1858, "1610612739": 0.0845, "1610612740": 0.0656, "1610612741": 0.0739,
  "1610612742": 0.1366, "1610612743": 0.1436, "1610612744": 0.1255, "1610612745": 0.0455, "1610612746": 0.2511,
  "1610612747": 0.2073, "1610612748": 0.0887, "1610612749": 0.0838, "1610612750": 0.3082, "1610612751": 0.2781,
  "1610612752": 0.203, "1610612753": 0.1192, "1610612754": 0.1214, "1610612755": 0.0488, "1610612756": 0.1386,
  "1610612757": 0.1283, "1610612758": 0.1918, "1610612759": 0.0652, "1610612760": 0.1187, "1610612761": 0.0574,
  "1610612762": 0.0424, "1610612763": 0.0677, "1610612764": 0.193, "1610612765": 0.1813, "1610612766": 0.1173,
  // Former identities (public/logos/historical)
  "NJN-1991": 0.3606, "NJN-1998": 0.2168, "SEA-1996": 0.1681, "SEA-2002": 0.2726, "VAN-1996": 0.1361,
  "CHH-1989": 0.1019, "NOH-2003": 0.1483, "NOH-2009": 0.152, "CHA-2005": 0.1195, "CHA-2008": 0.1156,
  "CHA-2013": 0.1739, "WSB-1988": 0.0361,
  // Badge and backdrop versions of four eras (Dec 2026 legibility fix), measured the same way
  "UTA-2017-note": 0.0752, "UTA-2017-dark": 0.0807, "UTA-2023-note": 0.1801, "UTA-2023-white": 0.2608, "HOU-2004-r": 0.0366,
  "HOU-2004-r-white": 0.1261, "POR-1991-pin": 0.1899,
  // Current franchises' earlier marks (Dec 2026), measured the same way
  "ATL-1996": 0.0499, "ATL-2008": 0.0654, "ATL-2016": 0.3524, "CLE-1995": 0.1748, "CLE-2004": 0.1121, "CLE-2011": 0.1208, "CLE-2018": 0.143, "DAL-1994": 0.0594, "DAL-2002": 0.2626, "DEN-1994": 0.1845, "DEN-2004": 0.3019, "DEN-2009": 0.2689, "DET-1997": 0.1894, "DET-2002": 0.1987, "DET-2006": 0.2755, "GSW-1989": 0.2038, "GSW-1998": 0.1669, "GSW-2011": 0.1973, "HOU-1996": 0.1553, "HOU-2004": 0.0134, "HOU-2020": 0.1526, "IND-1991": 0.1598, "IND-2006": 0.185, "IND-2018": 0.4488, "LAC-1985": 0.3625, "LAC-2011": 0.3616, "LAC-2016": 0.1014, "LAL-1976": 0.2444, "LAL-2000": 0.2295, "MEM-2002": 0.1456, "MEM-2005": 0.0945, "MIA-1989": 0.0899, "MIL-1994": 0.1428, "MIL-2007": 0.1572, "MIN-1997": 0.1391, "MIN-2009": 0.1574, "MIN-2018": 0.1872, "NYK-1996": 0.1836, "NYK-2012": 0.2118, "ORL-1990": 0.068, "ORL-2001": 0.1662, "ORL-2011": 0.1368, "PHI-1978": 0.4574, "PHI-1998": 0.1437, "PHI-2010": 0.4066, "PHO-1993": 0.2401, "PHO-2001": 0.2898, "POR-1991": 0.0375, "POR-2003": 0.1064, "POR-2004": 0.1918, "POR-2005": 0.127, "SAC-1995": 0.1697, "SAS-1990": 0.1127, "SAS-2003": 0.1001, "TOR-1996": 0.1631, "TOR-2009": 0.1461, "TOR-2016": 0.2409, "UTA-1997": 0.1555, "UTA-2005": 0.1755, "UTA-2011": 0.1817, "UTA-2017": 0.024, "UTA-2023": 0.038, "WAS-1998": 0.0968, "WAS-2012": 0.1736, "BRK-2013": 0.1483, "NOP-2014": 0.1717,
};

/** The typical logo's weight; logos are scaled toward it. */
export const LOGO_WEIGHT_TARGET = 0.13;
/** Never fade a strong logo below 55% of the base opacity, or lift a weak one above 2.2x. */
export const LOGO_GAIN_RANGE: readonly [number, number] = [0.55, 2.2];

/** The key of a logo URL in LOGO_WEIGHT (team id for NBA CDN marks, file name for historical ones). */
export function logoKey(src: string): string | null {
  const nba = /\/logos\/nba\/(\d+)\//.exec(src);
  if (nba) return nba[1];
  const hist = /\/logos\/historical\/([A-Z]+-\d{4}(?:-[a-z]+)*)\.webp$/.exec(src);
  return hist ? hist[1] : null;
}

/** Opacity multiplier that brings this logo to the typical visible weight. */
export function logoGain(src: string): number {
  const k = logoKey(src);
  const w = k && Object.prototype.hasOwnProperty.call(LOGO_WEIGHT, k) ? LOGO_WEIGHT[k] : LOGO_WEIGHT_TARGET;
  const [lo, hi] = LOGO_GAIN_RANGE;
  return Math.min(hi, Math.max(lo, LOGO_WEIGHT_TARGET / w));
}
