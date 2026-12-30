import { gamesOn, scheduleDates, slateProgress } from "./derive";
import type { LiveSeason } from "./types";

/**
 * DNA Daily calendar (owner, Dec 29, 2026): what the date picker shows for each day of a season. Computed from the same
 * season data the edition pages use, so the calendar and the page never disagree.
 *
 *  - final:       every competitive game that day is final with its box score in (results to read)
 *  - incomplete:  games today or yesterday that aren't all final yet (in progress, or box scores still coming)
 *  - scheduled:   games on a future date
 *  - unavailable: games on an earlier date whose results the data source hasn't published
 *  Dates inside the season with no entry have no games.
 */
export type DayStatus = "final" | "incomplete" | "scheduled" | "unavailable";

export interface SeasonCalendar {
  season: number;
  /** First and last scheduled dates of this season (league dates, US Eastern). */
  first: string | null;
  last: string | null;
  days: Record<string, DayStatus>;
}

export interface CalendarRange {
  /** Earliest date DNA Daily can show: the first scheduled game of the earliest season every needed table covers. */
  earliest: string;
  /** Latest date: the last scheduled game of the newest season. */
  latest: string;
  firstSeason: number;
  lastSeason: number;
}

export function shiftDate(d: string, n: number): string {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
}

export function dayStatus(s: LiveSeason, date: string, today: string): DayStatus | null {
  const games = gamesOn(s, date);
  if (!games.length) return null;
  const p = slateProgress(s, date);
  if (p.total === 0) return null; // only postponed/cancelled or non-competitive games: nothing for DNA Daily to show
  if (p.final === p.total) return "final";
  if (date > today) return "scheduled";
  return date >= shiftDate(today, -1) ? "incomplete" : "unavailable";
}

export function seasonCalendar(s: LiveSeason, today: string): SeasonCalendar {
  const dates = scheduleDates(s);
  const days: Record<string, DayStatus> = {};
  for (const d of dates) {
    const st = dayStatus(s, d, today);
    if (st) days[d] = st;
  }
  return { season: s.season, first: dates[0] ?? null, last: dates[dates.length - 1] ?? null, days };
}

/** The tables DNA Daily needs; the calendar range is where all of them have data. */
export const DAILY_TABLES = ["schedule", "games", "team_seasons", "player_seasons", "team_game_logs", "player_game_logs"] as const;

export function seasonSpan(datasets: Record<string, { first_season?: number; last_season?: number }>): { firstSeason: number; lastSeason: number } | null {
  const firsts = DAILY_TABLES.map((t) => datasets[t]?.first_season);
  const lasts = DAILY_TABLES.map((t) => datasets[t]?.last_season);
  if (firsts.some((v) => typeof v !== "number") || lasts.some((v) => typeof v !== "number")) return null;
  const firstSeason = Math.max(...(firsts as number[]));
  const lastSeason = Math.min(...(lasts as number[]));
  return firstSeason <= lastSeason ? { firstSeason, lastSeason } : null;
}
