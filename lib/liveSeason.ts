/**
 * Client side of the season in progress for the historical tools (Phase A, owner Dec 15, 2026). One request per player
 * (`/api/live/season/<id>`), cached for the page's life. Priming hands its shot file, Shooting DNA benchmark and league
 * baseline to the existing loaders, so Shot Profiles' court and Shooting DNA V1 run on 2026-27 unchanged.
 */
import { SEASON_MAX } from "./config";
import { addSeasonBaseline } from "./dataLoader";
import { primeShotFile } from "./shotLocations";
import { primeBenchmark } from "@/components/ShootingDna";
import type { LiveSeasonPayload } from "./live/seasonPlayer";
import type { PlayerSeasonRecord } from "./types";
import { shotDnaFromLocations } from "./live/seasonPlayer";

export type { LiveSeasonPayload };

/** The season in progress, one past the archive. */
export const LIVE_SEASON = SEASON_MAX + 1;

export const liveSeasonsOn = (): boolean => process.env.NEXT_PUBLIC_LIVE_ENABLED === "1";

const cache = new Map<string, Promise<LiveSeasonPayload | null>>();
/** Why a player's season in progress is missing, as the season API reported it (owner, Dec 29: never guess). */
export type LiveMissReason = "disabled" | "not_linked" | "no_games" | "error";
const missReason = new Map<string, LiveMissReason>();
export const liveSeasonMissReason = (playerId: string): LiveMissReason | undefined => (liveSeasonsOn() ? missReason.get(playerId) : "disabled");

/** His season in progress, or null when there is none to show (current-season data off, not linked, no games). */
export function loadLiveSeason(playerId: string): Promise<LiveSeasonPayload | null> {
  if (!liveSeasonsOn()) return Promise.resolve(null);
  const hit = cache.get(playerId);
  if (hit) return hit;
  const p = fetch(`/api/live/season/${playerId}`).then(async (r) => {
    if (r.status === 404 || r.status === 400) {
      const reason = (await r.json().catch(() => null))?.reason;
      missReason.set(playerId, reason === "disabled" || reason === "not_linked" || reason === "no_games" ? reason : "error");
      return null;
    }
    if (!r.ok) { missReason.set(playerId, "error"); throw new Error(`season in progress ${r.status}`); }
    const payload = (await r.json()) as LiveSeasonPayload;
    prime(payload);
    return payload;
  });
  cache.set(playerId, p);
  p.catch(() => cache.delete(playerId));
  return p;
}

function prime(p: LiveSeasonPayload) {
  if (p.file.attempts > 0) primeShotFile(p.file);
  primeBenchmark(p.season, p.bench);
  if (p.baseline) addSeasonBaseline(p.season, p.baseline);
}

/** The record Shot Profiles reads (player card and court); analytics fields stay empty for a season in progress. */
export function liveRecord(p: LiveSeasonPayload): PlayerSeasonRecord {
  return {
    player_id: p.courtDnaId,
    player: p.name,
    season: p.season,
    season_label: p.season_label,
    team: p.team,
    pos: "",
    pos_group: "",
    age: null,
    g: p.basic.g,
    gs: null,
    mp: p.minutes,
    qualified: false,
    small_sample: false,
    basic: p.basic.basic,
    vector: {},
    traits: {},
    archetype: "",
    trait_tags: [],
    shot_dna: shotDnaFromLocations(p.locations),
    galaxy: null,
    career: { ht_in_in: null, wt: null, birth_date: null, hof: false, from_year: null, to_year: null },
    team_stints: p.teams,
  };
}

/** "Through Sat, Dec 13" style date for the in-progress labels (league dates are plain YYYY-MM-DD). */
export function throughLabel(date: string | null): string {
  if (!date) return "";
  const d = new Date(`${date}T12:00:00Z`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
