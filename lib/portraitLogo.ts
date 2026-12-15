import { teamLogo } from "./teamLogos";
import { logoGain } from "./logoWeight";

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

/** Even a weak logo stays a background element. */
export const MAX_LOGO_OPACITY = 0.36;

export function portraitLogo(o: { team?: string | null; teamId?: string | null; season?: number | "current" | null; size: number }): PortraitLogo | null {
  if (o.season == null || !o.team) return null;
  const team = o.team.toUpperCase();
  const tier = portraitLogoTier(o.size);
  if (!tier) return null;
  const src = o.season === "current" ? teamLogo({ abbrev: team, teamId: o.teamId ?? null }) : teamLogo({ abbrev: team, season: o.season, use: "backdrop" });
  if (!src) return null;
  // Evened out per logo: a weak mark on its own color (Rockets, Jazz) is lifted, a strong one (Timberwolves) toned down.
  const st = LOGO_STYLE[tier];
  return { src, team, tier, ...st, opacity: Math.round(Math.min(MAX_LOGO_OPACITY, st.opacity * logoGain(src)) * 1000) / 1000 };
}

/**
 * Where a masked full-bleed photo goes in a frame so it reads like an NBA headshot: the face centred, its top at
 * `faceTop` of the frame, about `faceHeight` of the frame tall, and the chest reaching the bottom edge.
 * Returns the image box in % of the frame (left, top, width, height). Pure; exported for tests.
 */
/**
 * Where the face sits in an official NBA cut-out headshot (1040x760), measured Dec 2026 with the same MediaPipe face
 * detector used for the masks, over 20 headshots: box top at 22.4% (sd 2.4) of the height, box height 39.7% (sd 1.5).
 * ESPN cut-outs sit a little lower and smaller (27.8% / 36.4%, 15 headshots). Masked photos are placed to the NBA
 * geometry and ESPN cut-outs are nudged to it, so faces match in size and height across sources.
 */
export const NBA_FACE = { top: 0.224, height: 0.397 } as const;
export const ESPN_FACE = { top: 0.278, height: 0.364 } as const;
/** CSS transform that moves an ESPN cut-out's face onto the NBA geometry (scale from the top edge, then lift). */
export const ESPN_TO_NBA_TRANSFORM = `translateY(${(Math.round((NBA_FACE.top - ESPN_FACE.top * (NBA_FACE.height / ESPN_FACE.height)) * 1000) / 10)}%) scale(${Math.round((NBA_FACE.height / ESPN_FACE.height) * 1000) / 1000})`;

/** Space kept above the head (fraction of the frame) when an ESPN cut-out is lifted. */
export const HEAD_MARGIN = 0.025;

/**
 * The ESPN-to-NBA alignment for one image: the same scale, but lifted only as far as its own headroom allows, so the
 * top of the head always stays HEAD_MARGIN inside the frame. `headTop` is where the head starts in that image
 * (photo_eras.json espn_head_top); unknown -> no lift. Many ESPN cut-outs start the head 2-5% from the top, where the
 * full 7.9% lift used to crop it (Jason Kidd, Dec 3 2026).
 */
export function espnTransform(headTop: number | null | undefined): string {
  const scale = Math.round((NBA_FACE.height / ESPN_FACE.height) * 1000) / 1000;
  const full = ESPN_FACE.top * scale - NBA_FACE.top;
  const room = headTop == null ? 0 : Math.max(0, headTop * scale - HEAD_MARGIN);
  const lift = Math.round(Math.min(full, room) * 1000) / 10;
  return `translateY(${lift ? -lift : 0}%) scale(${scale})`;
}

export function portraitPlacement(face: [number, number, number, number], imageAspect: number, frameAspect: number, faceHeight: number = NBA_FACE.height, faceTop: number = NBA_FACE.top): { left: number; top: number; width: number; height: number } {
  const [fx, fy, fw, fh] = face;
  // Image height as a multiple of the frame height: the face at the target size, and tall enough to reach the bottom.
  let kh = Math.max(faceHeight / Math.max(fh, 0.01), (1 - faceTop) / Math.max(1 - fy, 0.05));
  // Cover the frame's width when that doesn't blow the face up past ~45% of the frame (no hard side edges on shoulders).
  const cover = frameAspect / imageAspect;
  if (kh < cover && cover * fh <= faceHeight * 1.15) kh = cover;
  const kw = (kh * imageAspect) / frameAspect;
  let left = 0.5 - (fx + fw / 2) * kw;
  if (kw >= 1) left = Math.min(0, Math.max(1 - kw, left));
  const top = faceTop - fy * kh;
  const r = (n: number) => Math.round(n * 1000) / 10;
  return { left: r(left), top: r(top), width: r(kw), height: r(kh) };
}

/**
 * The approved desktop hero composition (owner, Dec 8 2026; mockups of Cunningham, White and Hendricks, after ESPN's
 * player headers): a large, clear team logo in the frame's upper corner on the side away from the text, the player
 * shifted toward the text so the logo sits in open space, and a team-colour wash with one diagonal stripe behind both.
 *
 * Reusable across portrait shapes: the logo is half the frame's width, capped so it never reaches below about two
 * thirds of the frame; the player moves ESPN_SHIFT of the frame's width. An NBA headshot's head (with ordinary hair)
 * is about 30% of the frame wide and big hair about 50%, so after the shift the head's inner edge sits at 0.49-0.41 of
 * the width: the logo (0.03-0.53) stays 70-100% visible, the hair overlapping only its inner edge, and the player's
 * whole head and hair stay in the frame (only the outer shoulder passes its edge). Shown on screens 640px and wider,
 * in frames at least ESPN_MIN_FRAME px wide (CSS .portrait-shift / .portrait-logo); smaller cards keep their badges.
 */
export const ESPN_SHIFT = 0.14;
export const ESPN_MIN_FRAME = 200;
export const ESPN_LOGO_OPACITY = 0.45; // owner, Dec 12 2026: about 45% visible (was 0.85, Dec 8)
export function espnLogoBox(frameAspect: number, side: "left" | "right") {
  const size = Math.min(0.5, 0.66 / frameAspect); // frame widths
  const pct = (v: number) => Math.round(v * 1000) / 10;
  return { [side]: 3, top: 5, width: pct(size), height: pct(size * frameAspect) } as { left?: number; right?: number; top: number; width: number; height: number };
}
/** Share of the logo's width left clear by a head of `headWidth` (frame widths) after the shift. Pure; for tests. */
export function espnLogoClear(frameAspect: number, headWidth: number): number {
  const b = espnLogoBox(frameAspect, "left");
  const headLeft = 0.5 + ESPN_SHIFT - headWidth / 2;
  return Math.max(0, Math.min(1, (headLeft * 100 - b.left!) / b.width));
}
/** The per-logo weight from portraitLogo() kept (heavy marks a touch lighter), around ESPN_LOGO_OPACITY. */
export function espnLogoOpacity(weighted: number): number {
  const scaled = weighted * (ESPN_LOGO_OPACITY / LOGO_STYLE.hero.opacity);
  return Math.round(Math.max(0.4, Math.min(0.5, scaled)) * 100) / 100;
}
