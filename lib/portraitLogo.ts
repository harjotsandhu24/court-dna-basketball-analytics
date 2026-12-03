import { teamLogo } from "./teamLogos";

/**
 * The team mark on a player portrait (PlayerPhoto) -- one treatment for every headshot on the site.
 *
 * A small, crisp chip on the portrait's bottom-right corner: the official logo (or, for a season whose identity has no
 * official mark today -- the SuperSonics, the New Jersey Nets -- the team-color monogram) on a dark rounded plate. It
 * sits on top of the photo's corner, so it is equally visible on a transparent cut-out and on an opaque older photo,
 * never hidden behind the image, and it covers only the shoulder corner: no face is covered or cut out.
 *
 * Era-correct only: the season's team decides the mark (lib/teamLogos.ts), never the photo, and nothing is shown
 * without an explicit season context. Size follows the portrait: larger on hero portraits, quiet on cards and compact
 * rows, none below PORTRAIT_LOGO_MIN_SIZE. Sizes are CSS clamps on the photo's width, so a portrait drawn smaller on
 * phones (ResponsivePhoto) gets a proportionally smaller chip.
 */
export type LogoTier = "hero" | "card" | "compact";
export interface PortraitLogo {
  /** Official logo, or null: show the team-color monogram. */
  src: string | null;
  team: string;
  tier: LogoTier;
  /** Chip width/height as a CSS length (a clamp on the portrait's width). */
  chip: string;
}
export const PORTRAIT_LOGO_MIN_SIZE = 32;

export function portraitLogoTier(size: number): LogoTier | null {
  if (size >= 180) return "hero";
  if (size >= 96) return "card";
  if (size >= PORTRAIT_LOGO_MIN_SIZE) return "compact";
  return null;
}

export const CHIP: Record<LogoTier, { min: number; pct: number; max: number }> = {
  hero: { min: 18, pct: 15, max: 44 },
  card: { min: 14, pct: 17, max: 28 },
  compact: { min: 14, pct: 36, max: 20 },
};

export function portraitLogo(o: { team?: string | null; teamId?: string | null; season?: number | "current" | null; size: number }): PortraitLogo | null {
  if (o.season == null || !o.team) return null;
  const team = o.team.toUpperCase();
  if (/^(\dTM|TOT)$/.test(team)) return null;
  const tier = portraitLogoTier(o.size);
  if (!tier) return null;
  const src = o.season === "current" ? teamLogo({ abbrev: team, teamId: o.teamId ?? null }) : teamLogo({ abbrev: team, season: o.season });
  const c = CHIP[tier];
  return { src, team, tier, chip: `clamp(${c.min}px, ${c.pct}%, ${c.max}px)` };
}
