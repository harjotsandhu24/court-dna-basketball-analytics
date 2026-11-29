/**
 * Links a current-season player (NBA id) to their historical COURT DNA profile (Basketball-Reference id).
 * Two independent checks must agree: the reviewed id map (lib/live/data/historical-bridge.json) AND the
 * current-season name matching COURT DNA's name for that id. Anything else stays unlinked. A name alone
 * never creates a link.
 */
import bridge from "./data/historical-bridge.json";

type BridgeEntry = [bbrefId: string, courtDnaName: string, method: string];
const MAP = (bridge as unknown as { map: Record<string, BridgeEntry> }).map;

import { normalizeName } from "./nameKey";
export { normalizeName };

export type HistoricalLink =
  | { status: "linked"; courtDnaId: string; name: string }
  | { status: "name_mismatch"; courtDnaId: string; name: string }
  | { status: "none" };

export function historicalLink(nbaId: string, currentName: string | null): HistoricalLink {
  const e = MAP[nbaId];
  if (!e) return { status: "none" };
  const [courtDnaId, name] = e;
  if (!currentName || normalizeName(currentName) !== normalizeName(name)) return { status: "name_mismatch", courtDnaId, name };
  return { status: "linked", courtDnaId, name };
}

/** Reverse direction: a COURT DNA id's NBA id, for "this season" links from historical pages. */
const REVERSE: Map<string, string> = new Map(Object.entries(MAP).map(([nba, [bbref]]) => [bbref, nba]));
export function nbaIdFor(courtDnaId: string): string | null {
  return REVERSE.get(courtDnaId) ?? null;
}

export const BRIDGE_COUNTS = (bridge as unknown as { counts: Record<string, unknown> }).counts;

/** The id PlayerPhoto should use for a current player: the verified historical id when linked (its licensed photo,
 *  if any), otherwise a key with no photo so the team-colored fallback tile is shown. */
export function photoIdFor(nbaId: string, currentName: string | null): string {
  const l = historicalLink(nbaId, currentName);
  return l.status === "linked" ? l.courtDnaId : `nba-${nbaId}`;
}
