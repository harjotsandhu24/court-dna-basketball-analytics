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
  const src = o.season === "current" ? teamLogo({ abbrev: team, teamId: o.teamId ?? null }) : teamLogo({ abbrev: team, season: o.season });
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
 * Where the team logo goes on wider screens (owner's decision, Dec 8 2026): a larger, recognizable logo behind the
 * portrait, anchored to the side of the frame away from the text, so it shows clearly around the head and shoulders
 * while the player stays in front. Phones show a badge beside the team/season line instead.
 *
 * The head is centred; its width in frame-width units is faceHeight x (frame height / width) x 0.78 (face box w/h)
 * x 1.3 (hair and ears). The logo is a square starting 2% from the side, sized so that at least ~55% of its width lies
 * outside the head (it may pass behind the head's edge and the shoulders). Returns percentages of the frame. Pure.
 */
export function logoBehindSide(frameAspect: number, faceHeight: number, faceTop: number, side: "left" | "right") {
  const head = Math.min(0.8, (faceHeight * 0.78 * 1.3) / frameAspect); // head width, frame widths
  const headEdge = (1 - head) / 2;                                    // distance from the side to the head
  const x = 0.02;
  // largest square whose part beside the head is >= 55% of it, capped by the frame height (above mid-chest)
  const byVisibility = (headEdge - x) / 0.55;
  const byHeight = 0.6 / frameAspect;                                 // 60% of the frame height, in frame widths
  const size = Math.max(0.2, Math.min(byVisibility, byHeight, 0.62));
  const top = Math.max(0.02, faceTop - 0.12);
  const pct = (v: number) => Math.round(v * 1000) / 10;
  return { [side]: pct(x), top: pct(top), width: pct(size), height: pct(size * frameAspect) } as { left?: number; right?: number; top: number; width: number; height: number };
}

/** Share of the logo's width that lies outside the head (used by tests and the QA audit). */
export function logoVisibleShare(frameAspect: number, faceHeight: number, box: { left?: number; right?: number; width: number }) {
  const head = Math.min(0.8, (faceHeight * 0.78 * 1.3) / frameAspect) * 100;
  const edge = (100 - head) / 2;
  const from = box.left ?? box.right ?? 0;
  return Math.max(0, Math.min(1, (edge - from) / box.width));
}

/**
 * Drawn opacity of the large desktop logo behind a portrait: about 65% (owner, Dec 8 2026), so the team is recognizable
 * without overpowering the player. The per-logo weight from portraitLogo() (a heavy solid mark gets a little less, a thin
 * wordmark a little more) is kept, inside 0.58-0.7.
 */
export const DESKTOP_LOGO_OPACITY = 0.65;
export function desktopLogoOpacity(weighted: number): number {
  const scaled = weighted * (DESKTOP_LOGO_OPACITY / LOGO_STYLE.hero.opacity);
  return Math.round(Math.max(0.58, Math.min(0.7, scaled)) * 100) / 100;
}
