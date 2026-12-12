/** Route parameter validation for current-season pages (strict: no prefixes, no coercion). */

/** NBA game ids: 10 digits, "00" + type digit 1-6 + two-digit season start year + 5 digits. */
const GAME_ID = /^00[1-6]\d{7}$/;
/** NBA person ids: digits only, no leading zero. */
const PLAYER_KEY = /^[1-9]\d{0,9}$/;

export function parseGameId(raw: string): { id: string; season: number } | null {
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (!GAME_ID.test(id)) return null;
  const startYear = 2000 + Number(id.slice(3, 5));
  return { id, season: startYear + 1 };
}

export function parsePlayerKey(raw: string): string | null {
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return PLAYER_KEY.test(id) ? id : null;
}
