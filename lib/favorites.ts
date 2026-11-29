/**
 * Local-only favorites (teams and current players), kept in this browser under a versioned key. Separate from
 * the lineup and simulation storage, never sent anywhere. If storage is blocked or the saved value is
 * malformed, favorites are simply empty and everything else keeps working.
 */
import { useSyncExternalStore } from "react";

export const FAVORITES_KEY = "courtdna:favorites:v1";

export interface Favorites {
  teams: string[];
  players: string[];
}

const EMPTY: Favorites = { teams: [], players: [] };
const ID = /^\d{1,12}$/;

export function parseFavorites(raw: string | null): Favorites {
  if (!raw) return EMPTY;
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object") return EMPTY;
    const pick = (a: unknown) => (Array.isArray(a) ? [...new Set(a.filter((x): x is string => typeof x === "string" && ID.test(x)))].slice(0, 60) : []);
    return { teams: pick((v as Favorites).teams), players: pick((v as Favorites).players) };
  } catch {
    return EMPTY;
  }
}

let cache: { raw: string | null; value: Favorites } = { raw: null, value: EMPTY };
const listeners = new Set<() => void>();

function read(): Favorites {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(FAVORITES_KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== cache.raw) cache = { raw, value: parseFavorites(raw) };
  return cache.value;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === FAVORITES_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Returns false if the browser refused to store it. */
export function writeFavorites(next: Favorites): boolean {
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  listeners.forEach((l) => l());
  return true;
}

export function toggleFavorite(kind: "teams" | "players", id: string): boolean {
  const cur = read();
  const list = cur[kind].includes(id) ? cur[kind].filter((x) => x !== id) : [...cur[kind], id];
  return writeFavorites({ ...cur, [kind]: list });
}

export function clearFavorites(): boolean {
  return writeFavorites(EMPTY);
}

export function useFavorites(): Favorites {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
