/**
 * League dates. Games are grouped by the date the NBA lists (US Eastern), so a 10:30 pm Pacific tip-off on
 * Nov 27 belongs to Nov 27 even though it is Nov 28 in UTC. All conversions go through Intl with the
 * America/New_York zone, which handles daylight-saving changes; nothing here does hour arithmetic.
 */

export const LEAGUE_TZ = "America/New_York";
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The league date (YYYY-MM-DD, Eastern) of an instant. */
export function leagueDateOf(instant: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: LEAGUE_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Strictly validates a YYYY-MM-DD route segment that is a real calendar date. */
export function parseLeagueDate(value: string): string | null {
  const m = DATE_RE.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return value;
}

/** Calendar arithmetic on a league date (no time zones involved: a date is a label). */
export function addDays(date: string, days: number): string {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Bad date ${date}`);
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return dt.toISOString().slice(0, 10);
}

/** Season end year for a league date: the NBA season runs October to June, so Aug-Dec belong to next year's season. */
export function seasonForDate(date: string): number {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Bad date ${date}`);
  const year = Number(m[1]);
  return Number(m[2]) >= 8 ? year + 1 : year;
}

/** "Fri, Nov 27" */
export function formatLeagueDate(date: string, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const m = DATE_RE.exec(date);
  if (!m) return date;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: opts.weekday === false ? undefined : "short",
    month: "short",
    day: "numeric",
    year: opts.year ? "numeric" : undefined,
  }).format(dt);
}

/** Tip-off in a named zone, with the zone shown: "7:30 PM ET". Null start time means TBD. */
export function formatTipTime(startTime: string | null, timeZone: string = LEAGUE_TZ): string {
  if (!startTime) return "TBD";
  const dt = new Date(startTime);
  if (Number.isNaN(dt.getTime())) return "TBD";
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(dt);
  return `${time} ${zoneAbbrev(timeZone, dt)}`;
}

function zoneAbbrev(timeZone: string, at: Date): string {
  if (timeZone === LEAGUE_TZ) return "ET";
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(at).find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}

/** "2:14 PM ET, Nov 28" for freshness labels. */
export function formatInstantET(iso: string | null): string {
  if (!iso) return "unknown";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "unknown";
  const time = new Intl.DateTimeFormat("en-US", { timeZone: LEAGUE_TZ, hour: "numeric", minute: "2-digit" }).format(dt);
  return `${time} ET, ${formatLeagueDate(leagueDateOf(dt), { weekday: false })}`;
}
