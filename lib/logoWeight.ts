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
};

/** The typical logo's weight; logos are scaled toward it. */
export const LOGO_WEIGHT_TARGET = 0.13;
/** Never fade a strong logo below 55% of the base opacity, or lift a weak one above 2.2x. */
export const LOGO_GAIN_RANGE: readonly [number, number] = [0.55, 2.2];

/** The key of a logo URL in LOGO_WEIGHT (team id for NBA CDN marks, file name for historical ones). */
export function logoKey(src: string): string | null {
  const nba = /\/logos\/nba\/(\d+)\//.exec(src);
  if (nba) return nba[1];
  const hist = /\/logos\/historical\/([A-Z]+-\d{4})\.webp$/.exec(src);
  return hist ? hist[1] : null;
}

/** Opacity multiplier that brings this logo to the typical visible weight. */
export function logoGain(src: string): number {
  const k = logoKey(src);
  const w = k && Object.prototype.hasOwnProperty.call(LOGO_WEIGHT, k) ? LOGO_WEIGHT[k] : LOGO_WEIGHT_TARGET;
  const [lo, hi] = LOGO_GAIN_RANGE;
  return Math.min(hi, Math.max(lo, LOGO_WEIGHT_TARGET / w));
}
