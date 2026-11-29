/**
 * Photo manifest access. The manifest itself (public/data/photo_manifest.json)
 * is generated offline by scripts/resolve_photos.py -- the production app
 * never calls Wikimedia directly and never depends on it being online. See
 * docs/photo-attribution.md for how entries are resolved and verified.
 */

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

/* ------------------------------------------------------------------------------------------------------------------
 * Centralized headshot resolver.
 *
 * One ordered list of image candidates per player, shared by every page through <PlayerPhoto>:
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
  /** The NBA image is a landscape cut-out on a transparent background; Wikimedia photos are full-bleed. */
  cutout: boolean;
}

interface HeadshotIndex {
  bbrefToNba: Record<string, number | string>;
  verified: Set<number>;
  espn: Record<string, number>;
  bbref: Set<string>;
}

let indexPromise: Promise<HeadshotIndex> | null = null;

function loadHeadshotIndex(): Promise<HeadshotIndex> {
  if (!indexPromise) {
    const get = (u: string) =>
      fetch(u)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    indexPromise = Promise.all([get("/photos/nba_ids.json"), get("/photos/nba_headshots.json"), get("/photos/historical_headshots.json")]).then(([ids, shots, hist]) => ({
      bbrefToNba: (ids && ids.map) || {},
      verified: new Set<number>((shots && shots.ids) || []),
      espn: (hist && hist.espn) || {},
      bbref: new Set<string>((hist && hist.bbref) || []),
    }));
  }
  return indexPromise;
}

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

export function wikimediaUrl(entry: PhotoEntry | null, size: number): string | null {
  if (!entry || entry.verification_status !== "usable" || !entry.thumbnail_url) return null;
  // Wikimedia serves only its standard thumbnail widths (250, 330, 500, 960...); pick the smallest that covers 2x.
  const want = size * 2 <= 250 ? 250 : size * 2 <= 330 ? 330 : 500;
  return entry.thumbnail_url.replace(/\/\d+px-/, `/${want}px-`);
}

export async function resolvePhoto(playerId: string, size: number): Promise<{ candidates: PhotoCandidate[]; entry: PhotoEntry | null }> {
  const [idx, entry] = await Promise.all([loadHeadshotIndex(), getPhotoEntry(playerId)]);
  const candidates: PhotoCandidate[] = [];
  const nbaId = nbaIdFromKey(playerId, idx.bbrefToNba);
  if (nbaId !== null && idx.verified.has(nbaId)) candidates.push({ src: nbaHeadshotUrl(nbaId, size > 130), source: "nba", cutout: true });
  const espnId = Object.prototype.hasOwnProperty.call(idx.espn, playerId) ? idx.espn[playerId] : null;
  if (typeof espnId === "number") candidates.push({ src: `https://a.espncdn.com/i/headshots/nba/players/full/${espnId}.png`, source: "espn", cutout: true });
  if (idx.bbref.has(playerId) && /^[a-z.'-]{1,9}\d{2}$/.test(playerId)) candidates.push({ src: bbrefHeadshotUrl(playerId), source: "bbref", cutout: false });
  const wm = wikimediaUrl(entry, size);
  if (wm) candidates.push({ src: wm, source: "wikimedia", cutout: false });
  return { candidates, entry };
}
