import { teamLogo } from "./teamLogos";

/**
 * The team logo on a player portrait (PlayerPhoto) -- one treatment for every headshot on the site.
 *
 * The logo always sits in the same place: the portrait's top-right corner, as a square mark sized to the frame. That
 * corner is clear of the face in every source we use (NBA/ESPN cut-outs are centred head-and-shoulders; Basketball-
 * Reference and Commons portraits are drawn centred at 50% 18%), so the mark never covers a face and nothing is cut out
 * of the photo. Layering depends on the image so the mark is always visible:
 *  - a transparent cut-out (or the fallback tile): the logo sits *behind* the player, on the team-color field;
 *  - an opaque photo (older Basketball-Reference / Commons portraits): the logo sits *on* the photo's corner, with a
 *    soft shadow so it reads on any background.
 *
 * Era-correct only: the season's team decides the mark (lib/teamLogos.ts), never the photo, and nothing is shown
 * without an explicit season context. Strength follows the portrait size: most visible on large hero portraits,
 * quieter on cards, smallest on compact cards, none below PORTRAIT_LOGO_MIN_SIZE where it would be clutter.
 */
export type LogoTier = "hero" | "card" | "compact";
export interface PortraitLogo {
  src: string;
  tier: LogoTier;
  /** Opacity behind a cut-out (on the team field) and over an opaque photo. */
  opacity: number;
  overOpacity: number;
  /** Mark size as % of the frame's shorter side, and its inset from the top-right corner (% of the frame). */
  scale: number;
  inset: number;
}
export const PORTRAIT_LOGO_MIN_SIZE = 32;

export function portraitLogoTier(size: number): LogoTier | null {
  if (size >= 180) return "hero";
  if (size >= 96) return "card";
  if (size >= PORTRAIT_LOGO_MIN_SIZE) return "compact";
  return null;
}

const STYLE: Record<LogoTier, Omit<PortraitLogo, "src" | "tier">> = {
  hero: { opacity: 0.62, overOpacity: 0.85, scale: 26, inset: 5 },
  card: { opacity: 0.55, overOpacity: 0.8, scale: 30, inset: 5 },
  compact: { opacity: 0.5, overOpacity: 0.75, scale: 36, inset: 4 },
};

export function portraitLogo(o: { team?: string | null; teamId?: string | null; season?: number | "current" | null; size: number }): PortraitLogo | null {
  if (o.season == null || !o.team) return null;
  const tier = portraitLogoTier(o.size);
  if (!tier) return null;
  const src = o.season === "current" ? teamLogo({ abbrev: o.team, teamId: o.teamId ?? null }) : teamLogo({ abbrev: o.team, season: o.season });
  return src ? { src, tier, ...STYLE[tier] } : null;
}
