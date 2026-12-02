import { teamLogo } from "./teamLogos";

/**
 * The faint team logo behind a player portrait (PlayerPhoto). Era-correct only: a historical player-season gets a logo
 * only when lib/teamLogos.ts confirms that logo was in use that season; otherwise the portrait keeps its plain
 * team-color field. Never shown without an explicit season context, so a modern logo can't be back-dated by accident.
 *
 * Strength follows the portrait's size (the user's preference: noticeable behind large portraits, subtle on small
 * cards, absent on the tiniest, where a logo would just be clutter).
 */
export type LogoTier = "hero" | "card" | "compact";
export interface PortraitLogo {
  src: string;
  tier: LogoTier;
  opacity: number;
  /** Logo size as % of the frame, and its offset (% of the frame) up and to the right of centre. */
  scale: number;
  dx: number;
  dy: number;
}
export const PORTRAIT_LOGO_MIN_SIZE = 44;

export function portraitLogoTier(size: number): LogoTier | null {
  if (size >= 180) return "hero";
  if (size >= 96) return "card";
  if (size >= PORTRAIT_LOGO_MIN_SIZE) return "compact";
  return null;
}

const STYLE: Record<LogoTier, Omit<PortraitLogo, "src" | "tier">> = {
  hero: { opacity: 0.2, scale: 92, dx: 6, dy: -8 },
  card: { opacity: 0.13, scale: 96, dx: 8, dy: -10 },
  compact: { opacity: 0.08, scale: 104, dx: 10, dy: -12 },
};

export function portraitLogo(o: { team?: string | null; teamId?: string | null; season?: number | "current" | null; size: number }): PortraitLogo | null {
  if (o.season == null || !o.team) return null;
  const tier = portraitLogoTier(o.size);
  if (!tier) return null;
  const src = o.season === "current" ? teamLogo({ abbrev: o.team, teamId: o.teamId ?? null }) : teamLogo({ abbrev: o.team, season: o.season });
  return src ? { src, tier, ...STYLE[tier] } : null;
}
