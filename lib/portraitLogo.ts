import { teamLogo } from "./teamLogos";

/**
 * The team logo behind a player portrait (PlayerPhoto) -- one treatment for every headshot on the site.
 *
 * A large, soft, low-opacity official logo centred behind the player, on the team-color field: it gives team identity
 * without competing with the face. Every portrait is drawn as a cut-out (NBA/ESPN headshots natively, other photos
 * through a reviewed silhouette mask), so the logo is visible around the player in every card. It is the same
 * treatment as the featured story's watermark, scaled to the card.
 *
 * Era-correct only: the season's team decides the logo (lib/teamLogos.ts), never the photo, and nothing is shown
 * without an explicit season context. Opacity steps down with size so small cards stay quiet.
 */
export type LogoTier = "hero" | "card" | "compact";
export interface PortraitLogo {
  src: string;
  team: string;
  tier: LogoTier;
  opacity: number;
  /** Logo box as % of the frame (centred horizontally), and its top offset (% of the frame). */
  scale: number;
  top: number;
}
export const PORTRAIT_LOGO_MIN_SIZE = 20;

export function portraitLogoTier(size: number): LogoTier | null {
  if (size >= 180) return "hero";
  if (size >= 96) return "card";
  if (size >= PORTRAIT_LOGO_MIN_SIZE) return "compact";
  return null;
}

export const LOGO_STYLE: Record<LogoTier, { opacity: number; scale: number; top: number }> = {
  hero: { opacity: 0.2, scale: 88, top: 2 },
  card: { opacity: 0.18, scale: 90, top: 2 },
  compact: { opacity: 0.17, scale: 92, top: 2 },
};

export function portraitLogo(o: { team?: string | null; teamId?: string | null; season?: number | "current" | null; size: number }): PortraitLogo | null {
  if (o.season == null || !o.team) return null;
  const team = o.team.toUpperCase();
  const tier = portraitLogoTier(o.size);
  if (!tier) return null;
  const src = o.season === "current" ? teamLogo({ abbrev: team, teamId: o.teamId ?? null }) : teamLogo({ abbrev: team, season: o.season });
  return src ? { src, team, tier, ...LOGO_STYLE[tier] } : null;
}

/**
 * Where a masked full-bleed photo goes in a frame so it reads like an NBA headshot: the face centred, its top at
 * `faceTop` of the frame, about `faceHeight` of the frame tall, and the chest reaching the bottom edge.
 * Returns the image box in % of the frame (left, top, width, height). Pure; exported for tests.
 */
export function portraitPlacement(face: [number, number, number, number], imageAspect: number, frameAspect: number, faceHeight = 0.3, faceTop = 0.2): { left: number; top: number; width: number; height: number } {
  const [fx, fy, fw, fh] = face;
  // Image height as a multiple of the frame height: the face at the target size, and tall enough to reach the bottom.
  let kh = Math.max(faceHeight / Math.max(fh, 0.01), (1 - faceTop) / Math.max(1 - fy, 0.05));
  // Cover the frame's width when that doesn't blow the face up past ~45% of the frame (no hard side edges on shoulders).
  const cover = frameAspect / imageAspect;
  if (kh < cover && cover * fh <= 0.45) kh = cover;
  const kw = (kh * imageAspect) / frameAspect;
  let left = 0.5 - (fx + fw / 2) * kw;
  if (kw >= 1) left = Math.min(0, Math.max(1 - kw, left));
  const top = faceTop - fy * kh;
  const r = (n: number) => Math.round(n * 1000) / 10;
  return { left: r(left), top: r(top), width: r(kw), height: r(kh) };
}
