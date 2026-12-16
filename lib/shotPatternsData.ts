"use client";

import type { EvolutionFile, PatternFile } from "./shotPatterns";

/** Cached loaders for the Season Shooting DNA files. A missing file (no qualifying season) resolves to null. */
const patterns = new Map<string, Promise<PatternFile | null>>();
const evolutions = new Map<string, Promise<EvolutionFile | null>>();

function cached<T>(map: Map<string, Promise<T | null>>, key: string, url: string): Promise<T | null> {
  const hit = map.get(key);
  if (hit) return hit;
  const p = fetch(url).then((r) => {
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`${url} ${r.status}`);
    return r.json() as Promise<T>;
  });
  map.set(key, p);
  p.catch(() => map.delete(key));
  return p;
}

export function loadPatternFile(playerId: string, season: number): Promise<PatternFile | null> {
  return cached(patterns, `${season}/${playerId}`, `/data/shot_patterns/${season}/${playerId}.json`);
}

export function loadEvolutionFile(playerId: string): Promise<EvolutionFile | null> {
  return cached(evolutions, playerId, `/data/shot_patterns/players/${playerId}.json`);
}
