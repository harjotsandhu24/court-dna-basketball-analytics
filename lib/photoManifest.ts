/**
 * Photo manifest access. The manifest itself (public/data/photo_manifest.json)
 * is generated offline by scripts/resolve_photos.py -- the production app
 * never calls Wikimedia directly and never depends on it being online. See
 * docs/photo-attribution.md for how entries are resolved and verified.
 */

import { franchiseKey } from "./teamLogos";
import { NBA_FACE, ESPN_FACE } from "./portraitLogo";

export interface PhotoEntry {
  player_id: string;
  player_name: string;
  wikidata_id: string | null;
  commons_filename: string | null;
  thumbnail_url: string | null;
  source_page: string | null;
  creator: string | null;
  license_name: string | null;
  license_url: string | null;
  attribution_text: string | null;
  verification_status: "usable" | "unresolved" | "ambiguous";
  /** The original Commons file's size in pixels, when recorded; no thumbnail wider than it is requested. */
  width?: number;
  height?: number;
}

type Manifest = Record<string, PhotoEntry>;

let manifestPromise: Promise<Manifest> | null = null;

function loadManifest(): Promise<Manifest> {
  if (!manifestPromise) {
    manifestPromise = fetch("/data/photo_manifest.json")
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));
  }
  return manifestPromise;
}

export async function getPhotoEntry(playerId: string): Promise<PhotoEntry | null> {
  const manifest = await loadManifest();
  return manifest[playerId] ?? null;
}

export async function getAllPhotoEntries(): Promise<Manifest> {
  return loadManifest();
}

/** All verified era photos, for the credits page. */
export async function getEraPhotos(): Promise<Record<string, EraPhoto[]>> {
  return fetch("/photos/era_photos.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => j?.photos ?? {})
    .catch(() => ({}));
}

/* ------------------------------------------------------------------------------------------------------------------
 * Centralized headshot resolver.
 *
 * One ordered list of image candidates per player, shared by every page through <PlayerPhoto>:
 *   0. Era first: images reviewed as post-career (coach/staff portraits) are dropped, and an image whose jersey matches
 *      the season's own team is preferred (see rankCandidates below and public/photos/photo_eras.json).
 *   1. NBA headshot CDN -- only for NBA person ids whose image was checked and is a real headshot (not the generic
 *      silhouette the CDN returns with HTTP 200 for unknown ids). See public/photos/nba_headshots.json.
 *   2. ESPN headshot -- only where the Basketball-GM community map pairs the player with an ESPN id AND ESPN's own
 *      athlete record for that id carries the same name (both checked; see public/photos/historical_headshots.json).
 *   3. Basketball-Reference headshot -- keyed by the player's own Basketball-Reference id (the id is the identity),
 *      only for ids whose image was checked to load.
 *   4. The verified Wikimedia Commons manifest entry (standard thumbnail widths only).
 *   5. Nothing -> the caller draws the team-color fallback tile.
 * Ids are matched exactly (Basketball-Reference id -> NBA id via the reviewed map in public/photos/nba_ids.json);
 * there is no name matching here, so a photo can never be attached to the wrong person.
 * ---------------------------------------------------------------------------------------------------------------- */

export interface PhotoCandidate {
  src: string;
  source: "nba" | "espn" | "bbref" | "wikimedia";
  /** The NBA and ESPN images are cut-outs on a transparent background; Basketball-Reference and Wikimedia photos are full-bleed portraits. */
  cutout: boolean;
  /** Team jersey visible in the image, when it was checked by eye (public/photos/photo_eras.json). Used only for ranking. */
  team?: string;
  /** Every abbreviation that team used (an era photo of the New Orleans Hornets matches "NOH" and "NOK"). */
  teams?: string[];
  /** Its own credit, for era photos (public/photos/era_photos.json); manifest photos use the manifest entry. */
  credit?: { attribution_text: string; license_name: string; license_url: string; source_page: string };
  /**
   * A reviewed player-silhouette mask for a full-bleed photo (public/photos/portrait_masks.json): the photo is drawn
   * through it, so it reads as a portrait cut-out on the team field like the NBA/ESPN headshots. Only the mask is
   * stored here; the photo itself still loads from its source.
   */
  mask?: string;
  /** The main face in the photo (fractions of the image: x, y, width, height), for a consistent chest-up crop. */
  face?: [number, number, number, number];
  /** The image's width / height. */
  aspect?: number;
  /** A game-action photo (portrait_masks.json action): framed a little tighter, ranked below an unmarked clean headshot. */
  action?: boolean;
  /** The jersey shows no team identity, so the image never reads as another team (photo_eras.json jersey_unmarked). */
  unmarked?: boolean;
  /** ESPN cut-outs: where the head starts in the image (fraction of its height), so the alignment never crops it. */
  headTop?: number;
  /** The original file's width (Commons photos), which caps the thumbnail width. */
  origWidth?: number;
  /** Height of the face in the image's own pixels at the URL chosen, when known (see FACE_PX in rankCandidates). */
  facePx?: number;
  /** The face would be drawn larger than ~1.25x its own pixels at this display size, so it would look soft. */
  lowRes?: boolean;
}

/**
 * Portrait classes (owner's rule: one visual system per component).
 *  - preferred:  a studio cut-out (NBA or ESPN headshot): chest-up, facing the camera, transparent background.
 *  - acceptable: a Basketball-Reference studio headshot drawn through its reviewed mask (reads as the same cut-out).
 *  - fallback:   anything else -- a game/action photo (every Commons photo, Basketball-Reference action shots), a photo
 *                kept with its own background, or an unmasked photo.
 * Sharpness never changes the class; it only breaks ties inside one.
 */
export type PortraitClass = "preferred" | "acceptable" | "fallback";
export const PORTRAIT_CLASS_RANK: Readonly<Record<PortraitClass, number>> = { preferred: 0, acceptable: 1, fallback: 2 };
export function portraitClass(c: Pick<PhotoCandidate, "cutout" | "source" | "mask" | "action">): PortraitClass {
  if (c.cutout) return "preferred";
  if (c.source === "bbref" && c.mask && !c.action) return "acceptable";
  return "fallback";
}

/** A reviewed portrait mask (public/photos/portrait_masks.json). */
export interface PortraitMask {
  file: string;
  face: [number, number, number, number];
  aspect: number;
  action?: boolean;
  /** The outline doesn't work for this photo (raised arms, background left behind): show it uncut, cropped around the face. */
  keep_background?: boolean;
}

/** Key of a full-bleed photo in portrait_masks.json: "bbref:<id>" or "wm:<Commons file name>". */
export function maskKey(source: "bbref" | "wikimedia", idOrUrl: string): string {
  if (source === "bbref") return `bbref:${idOrUrl}`;
  const m = /\/\d+px-([^/]+)$/.exec(idOrUrl);
  return `wm:${decodeURIComponent(m ? m[1] : idOrUrl).replace(/_/g, " ")}`;
}

/** A verified playing-era Commons photo in a given team's uniform (public/photos/era_photos.json). */
export interface EraPhoto {
  player_name: string;
  teams: string[];
  taken: string;
  photo_season: number;
  description: string;
  commons_filename: string;
  thumbnail_url: string;
  source_page: string;
  creator: string;
  license_name: string;
  license_url: string;
  attribution_text: string;
  /** The original file's size in pixels; a thumbnail wider than the original is never requested. */
  width?: number;
  height?: number;
  /**
   * For a photo that keeps its own background (no mask): the face box (fractions of the image) and the image's
   * width / height, so it is cropped around the face like every other portrait instead of centre-cropped.
   */
  face?: [number, number, number, number];
  aspect?: number;
}

/** Which player-season the picture is for. The team is the season's own team from the data (never inferred from a photo). */
export interface PhotoContext {
  team?: string | null;
  /** The frame the photo is drawn in, so a photo too small for it can give way to a sharper one (see rankCandidates). */
  shape?: "square" | "wide";
  /** @deprecated Every view now ranks the same way (see rankCandidates); kept so older call sites still compile. */
  prefer?: "cutout" | null;
}

interface HeadshotIndex {
  bbrefToNba: Record<string, number | string>;
  verified: Set<number>;
  espn: Record<string, number>;
  bbref: Set<string>;
  postCareerNba: Set<number>;
  postCareerBbref: Set<string>;
  espnPlaying: Record<string, number>;
  espnHeadTop: Record<string, number>;
  bbrefPlaying: Set<string>;
  imageTeam: Record<string, string>;
  /** "source:playerId" keys of headshots whose jersey shows no team identity (photo_eras.json jersey_unmarked). */
  unmarked: Set<string>;
  era: Record<string, EraPhoto[]>;
  masks: Record<string, PortraitMask>;
}

let indexPromise: Promise<HeadshotIndex> | null = null;

function loadHeadshotIndex(): Promise<HeadshotIndex> {
  if (!indexPromise) {
    const get = (u: string) =>
      fetch(u)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    indexPromise = Promise.all([get("/photos/nba_ids.json"), get("/photos/nba_headshots.json"), get("/photos/historical_headshots.json"), get("/photos/photo_eras.json"), get("/photos/era_photos.json"), get("/photos/portrait_masks.json")]).then(([ids, shots, hist, eras, era, masks]) =>
      buildHeadshotIndex(ids, shots, hist, eras, era, masks),
    );
  }
  return indexPromise;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function buildHeadshotIndex(ids: any, shots: any, hist: any, eras: any, era: any = null, masks: any = null): HeadshotIndex {
  return {
    bbrefToNba: (ids && ids.map) || {},
    verified: new Set<number>((shots && shots.ids) || []),
    espn: (hist && hist.espn) || {},
    bbref: new Set<string>(((hist && hist.bbref) || []).filter((b: string) => !(eras?.placeholder_bbref ?? []).includes(b))),
    postCareerNba: new Set<number>(eras?.post_career_nba ?? []),
    postCareerBbref: new Set<string>([...(eras?.post_career_bbref ?? []), ...(eras?.placeholder_bbref ?? [])]),
    espnPlaying: eras?.espn_playing ?? {},
    espnHeadTop: eras?.espn_head_top ?? {},
    bbrefPlaying: new Set<string>(eras?.bbref_playing_fallback ?? []),
    imageTeam: eras?.image_team ?? {},
    unmarked: new Set<string>(eras?.jersey_unmarked ?? []),
    era: era?.photos ?? {},
    masks: masks?.masks ?? {},
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** NBA person id for a COURT DNA player key ("nba-1629029" or a Basketball-Reference id), or null. */
export function nbaIdFromKey(playerId: string, bbrefToNba: Record<string, number | string>): number | null {
  const m = /^nba-(\d{1,10})$/.exec(playerId);
  if (m) return Number(m[1]);
  const n = Object.prototype.hasOwnProperty.call(bbrefToNba, playerId) ? String(bbrefToNba[playerId]) : "";
  return /^\d{1,10}$/.test(n) ? Number(n) : null;
}

export function nbaHeadshotUrl(nbaId: number, large: boolean): string {
  return `https://cdn.nba.com/headshots/nba/latest/${large ? "1040x760" : "260x190"}/${nbaId}.png`;
}

export function bbrefHeadshotUrl(bbrefId: string): string {
  return `https://www.basketball-reference.com/req/202106291/images/headshots/${bbrefId}.jpg`;
}

export function espnHeadshotUrl(espnId: number): string {
  return `https://a.espncdn.com/i/headshots/nba/players/full/${espnId}.png`;
}

/** Wikimedia serves only its standard thumbnail widths; the smallest that covers 2x the frame, never wider than the original. */
export function wikimediaWidth(size: number, originalWidth?: number): number {
  const steps = originalWidth ? [250, 330, 500, 960].filter((w) => w <= originalWidth) : [250, 330, 500];
  const max = steps.length ? steps[steps.length - 1] : 250;
  return steps.find((w) => w >= size * 2) ?? max;
}

export function wikimediaUrl(entry: PhotoEntry | null, size: number, originalWidth?: number): string | null {
  if (!entry || entry.verification_status !== "usable" || !entry.thumbnail_url) return null;
  return entry.thumbnail_url.replace(/\/\d+px-/, `/${wikimediaWidth(size, originalWidth)}px-`);
}

/** The original file behind a Commons thumbnail URL (.../thumb/a/ab/File.jpg/330px-File.jpg -> .../a/ab/File.jpg). */
export function wikimediaOriginalUrl(thumb: string): string {
  return thumb.replace(/\/thumb(\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+)\/\d+px-[^/]+$/, "$1");
}

/** Source images with fixed sizes: NBA 1040x760 / 260x190 and ESPN 600x436 cut-outs, Basketball-Reference 120x180. */
const NBA_H = { large: 760, small: 190 };
const ESPN_H = 436;
const BBREF_H = 180;
/** A photo counts as too small for a frame when its face would be drawn larger than its own pixels (CSS px). */
export const MAX_FACE_UPSCALE = 1;

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/**
 * The ordered, era-aware candidate list (pure; exported for tests).
 *  - A photo that shows the player after his career (coach or staff portrait) is never used: every COURT DNA view of a
 *    player is a view of a playing season. When the NBA image is post-career, the reviewed ESPN and Basketball-Reference
 *    playing-career photos take its place; when neither exists the caller shows the team tile instead.
 *  - Among the remaining (all playing-career) images: the season's own team first, then the cleanest portrait
 *    (see the key below).
 */
export function rankCandidates(playerId: string, size: number, idx: HeadshotIndex, entry: PhotoEntry | null, ctx: PhotoContext = {}): PhotoCandidate[] {
  const out: PhotoCandidate[] = [];
  const tag = (source: PhotoCandidate["source"]) => (own(idx.imageTeam, `${source}:${playerId}`) ? idx.imageTeam[`${source}:${playerId}`] : undefined);
  const nbaId = nbaIdFromKey(playerId, idx.bbrefToNba);
  const nbaPost = nbaId !== null && idx.postCareerNba.has(nbaId);
  if (nbaId !== null && idx.verified.has(nbaId) && !nbaPost) out.push({ src: nbaHeadshotUrl(nbaId, size > 130), source: "nba", cutout: true, team: tag("nba") });
  const espnId = own(idx.espnPlaying, playerId) ? idx.espnPlaying[playerId] : own(idx.espn, playerId) ? idx.espn[playerId] : null;
  if (typeof espnId === "number") out.push({ src: espnHeadshotUrl(espnId), source: "espn", cutout: true, team: tag("espn"), headTop: idx.espnHeadTop?.[String(espnId)] });
  const bbrefOk = /^[a-z.'-]{1,9}\d{2}$/.test(playerId) && !idx.postCareerBbref.has(playerId) && (idx.bbref.has(playerId) || (nbaPost && idx.bbrefPlaying.has(playerId)) || own(idx.imageTeam, `bbref:${playerId}`));
  if (bbrefOk) out.push({ src: bbrefHeadshotUrl(playerId), source: "bbref", cutout: false, team: tag("bbref") });
  const wm = wikimediaUrl(entry, size, entry?.width);
  if (wm) out.push({ src: wm, source: "wikimedia", cutout: false, team: tag("wikimedia"), origWidth: entry?.width });
  // Era photos last in source order: they only move up when their team is the season's own team (below).
  for (const e of own(idx.era, playerId) ? idx.era[playerId] : []) {
    const src = wikimediaUrl({ verification_status: "usable", thumbnail_url: e.thumbnail_url } as PhotoEntry, size, e.width);
    // A photo that keeps its background carries its own face box (era_photos.json); a masked one gets it from its mask.
    if (src) out.push({ src, source: "wikimedia", cutout: false, team: e.teams[0], teams: e.teams, origWidth: e.width, credit: { attribution_text: e.attribution_text, license_name: e.license_name, license_url: e.license_url, source_page: e.source_page }, ...(e.face && e.aspect ? { face: e.face, aspect: e.aspect } : {}) });
  }
  // Full-bleed photos with a reviewed silhouette mask are drawn as portrait cut-outs (see PortraitMask).
  for (const c of out) {
    if (c.cutout) continue;
    const k = c.source === "bbref" ? maskKey("bbref", playerId) : maskKey("wikimedia", c.src);
    const m = own(idx.masks, k) ? idx.masks[k] : null;
    if (m) Object.assign(c, m.keep_background ? { face: m.face, aspect: m.aspect, action: !!m.action } : { mask: `/photos/masks/${m.file}`, face: m.face, aspect: m.aspect, action: !!m.action });
  }
  for (const c of out) if (idx.unmarked?.has(`${c.source}:${playerId}`)) c.unmarked = true;
  // How sharp each photo is at this size: the face's own pixels against the face size it is drawn at (NBA geometry).
  const frameH = ctx.shape === "wide" ? size * 0.73 : size;
  const faceCss = NBA_FACE.height * frameH;
  // A Commons photo whose face is a small part of the frame needs a wider thumbnail than the frame alone suggests:
  // ask for enough pixels to draw the face sharp on a 2x screen, up to the original's width.
  for (const c of out) {
    if (c.source !== "wikimedia" || !c.face || !c.aspect) continue;
    const needW = (2 * faceCss * c.aspect) / Math.max(c.face[3], 0.01);
    const w = wikimediaWidth(Math.max(size, needW / 2), c.origWidth);
    // When even the largest standard thumbnail falls short and the original is wider, use the original file itself.
    c.src = c.origWidth && needW > w && c.origWidth > w ? wikimediaOriginalUrl(c.src) : c.src.replace(/\/\d+px-/, `/${w}px-`);
  }
  for (const c of out) {
    const fh = c.face ? c.face[3] : null;
    let px: number | null = null;
    if (c.source === "nba") px = NBA_FACE.height * (size > 130 ? NBA_H.large : NBA_H.small);
    else if (c.source === "espn") px = ESPN_FACE.height * ESPN_H;
    else if (c.source === "bbref") px = (fh ?? NBA_FACE.height) * BBREF_H;
    else if (fh && c.aspect) {
      const w = Number(/\/(\d+)px-/.exec(c.src)?.[1] ?? 0) || (c.src.includes("/thumb/") ? 0 : c.origWidth ?? 0);
      if (w) px = fh * (w / c.aspect);
    }
    // A Commons photo whose original size isn't recorded: sharpness unknown, so it is never marked as too small.
    if (c.source === "wikimedia" && !c.origWidth) px = null;
    if (px !== null) {
      c.facePx = Math.round(px);
      c.lowRes = px < faceCss * MAX_FACE_UPSCALE;
    }
  }
  const want = ctx.team ? ctx.team.toUpperCase() : null;
  const wantFranchise = franchiseKey(want);
  // Priority (owner's order): 1. the right player -- every candidate is, by id; 2. the season's own team when a
  // reviewed photo of it exists (LeBron 2019-20 -> his Lakers photo, never the current 76ers headshot); 3. a clean
  // portrait: native NBA/ESPN cut-outs, then masked portraits, then masked game-action photos, then unmasked photos;
  // 4. among equals, an image not known to show another team, then the source order (sharpest first).
  // One exception keeps the headshot style: a clean cut-out whose jersey shows no team at all (jersey_unmarked) ranks
  // above a same-team *action* photo -- Olajuwon 1996-97 gets his plain-jersey headshot, not an angled game shot.
  // Owner's rule (Dec 3 2026, evening): visual consistency within a component matters more than photo accuracy.
  // So the portrait CLASS decides first (see portraitClass): a studio cut-out beats any game photo, whatever the team.
  // Within a class: the season's own team, then the same franchise under another name, then a photo of unknown team,
  // then a photo known to show another team; a photo too small for the frame goes after a sharp one of the same rank.
  const key = (c: PhotoCandidate) => {
    const same = !!want && ((!!c.team && c.team === want) || !!c.teams?.includes(want));
    const fr = !!wantFranchise && !same && [c.team, ...(c.teams ?? [])].some((t) => !!t && franchiseKey(t) === wantFranchise);
    const other = !!want && !same && !c.unmarked && (!!c.team || !!c.teams?.length);
    const teamRank = same ? 0 : fr ? 1 : other ? 3 : 2;
    const cls = PORTRAIT_CLASS_RANK[portraitClass(c)];
    // Inside the fallback class: a cut-out game photo, then one kept with its background, then an uncropped photo.
    const sub = cls === 2 ? (c.mask ? 0 : c.face ? 1 : 2) : 0;
    return cls * 100 + teamRank * 10 + (c.lowRes ? 5 : 0) + sub;
  };
  return out.map((c, i) => ({ c, i, k: key(c) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.c);
}

export async function resolvePhoto(playerId: string, size: number, ctx: PhotoContext = {}): Promise<{ candidates: PhotoCandidate[]; entry: PhotoEntry | null }> {
  const [idx, entry] = await Promise.all([loadHeadshotIndex(), getPhotoEntry(playerId)]);
  return { candidates: rankCandidates(playerId, size, idx, entry, ctx), entry };
}
