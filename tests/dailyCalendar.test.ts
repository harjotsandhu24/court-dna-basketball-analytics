import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { dayStatus, seasonCalendar, seasonSpan, shiftDate, DAILY_TABLES } from "@/lib/live/calendar";
import { buildSeason, T, type FixtureGame, type FixtureLine } from "./helpers/liveFixture";

/**
 * DNA Daily calendar (owner, Dec 29, 2026). Synthetic seasons only; no real player is named. Each status must come from
 * the same season data the edition pages use.
 */
const today = "2026-12-10";
const games: FixtureGame[] = [
  { id: "0022600001", date: "2026-10-21", home: T.LAL, away: T.GSW, score: [110, 100] }, // first day, final
  { id: "0022600002", date: "2026-12-01", home: T.BOS, away: T.NYK, score: [99, 98] }, // final
  { id: "0022600003", date: "2026-12-01", home: T.LAL, away: T.BOS }, // same day, no result: results never published
  { id: "0022600004", date: "2026-12-09", home: T.NYK, away: T.GSW, score: [101, 95] }, // yesterday: final
  { id: "0022600005", date: "2026-12-09", home: T.BOS, away: T.LAL }, // yesterday: still coming in
  { id: "0022600006", date: "2026-12-10", home: T.GSW, away: T.BOS, status: "in_progress" }, // today, in progress
  { id: "0022600007", date: "2026-12-20", home: T.LAL, away: T.NYK }, // future
  { id: "0022600008", date: "2026-12-25", home: T.LAL, away: T.NYK, statusText: "PPD" }, // postponed only: nothing to show
];
const lines: FixtureLine[] = [
  { game: "0022600001", player: "A", team: T.LAL, pts: 20 },
  { game: "0022600002", player: "B", team: T.BOS, pts: 20 },
  { game: "0022600004", player: "C", team: T.NYK, pts: 20 },
];
const season = buildSeason(games, lines);

describe("DNA Daily calendar: day status", () => {
  it("results, still coming in, upcoming, unavailable, and no games", () => {
    expect(dayStatus(season, "2026-10-21", today)).toBe("final");
    expect(dayStatus(season, "2026-12-01", today)).toBe("unavailable"); // an earlier day with a missing result
    expect(dayStatus(season, "2026-12-09", today)).toBe("incomplete"); // yesterday, one game not final yet
    expect(dayStatus(season, "2026-12-10", today)).toBe("incomplete"); // today, in progress
    expect(dayStatus(season, "2026-12-20", today)).toBe("scheduled");
    expect(dayStatus(season, "2026-11-15", today)).toBeNull(); // no games
  });

  it("a final game is only 'results' once its box score is in", () => {
    const noBox = buildSeason([{ id: "0022600011", date: "2026-11-02", home: T.LAL, away: T.GSW, score: [100, 90] }], []);
    expect(dayStatus(noBox, "2026-11-02", today)).toBe("unavailable");
    expect(dayStatus(noBox, "2026-11-02", "2026-11-03")).toBe("incomplete");
  });

  it("season calendar: only game days are listed, with the season's first and last scheduled dates", () => {
    const c = seasonCalendar(season, today);
    expect(c.season).toBe(2027);
    expect(c.first).toBe("2026-10-21");
    expect(c.last).toBe("2026-12-25");
    expect(c.days["2026-11-15"]).toBeUndefined();
    expect(Object.keys(c.days).sort()).toEqual(["2026-10-21", "2026-12-01", "2026-12-09", "2026-12-10", "2026-12-20"]);
  });

  it("shiftDate crosses months and years", () => {
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDate("2027-03-01", -1)).toBe("2027-02-28");
  });
});

describe("DNA Daily calendar: supported range comes from the data source", () => {
  const all = (first: number, last: number) => Object.fromEntries(DAILY_TABLES.map((t) => [t, { first_season: first, last_season: last }]));
  it("the seasons every needed table covers", () => {
    expect(seasonSpan(all(1997, 2027))).toEqual({ firstSeason: 1997, lastSeason: 2027 });
    expect(seasonSpan({ ...all(1997, 2027), player_game_logs: { first_season: 2001, last_season: 2027 } })).toEqual({ firstSeason: 2001, lastSeason: 2027 });
    expect(seasonSpan({ ...all(1997, 2027), team_game_logs: { first_season: 1997, last_season: 2026 } })).toEqual({ firstSeason: 1997, lastSeason: 2026 });
  });
  it("no range when a table is missing or the seasons don't overlap", () => {
    const { schedule: _s, ...missing } = all(1997, 2027);
    void _s;
    expect(seasonSpan(missing)).toBeNull();
    expect(seasonSpan({ ...all(1997, 2027), games: { first_season: 2030, last_season: 2031 } })).toBeNull();
  });
  it("nothing is hard-coded: the range is read from metadata and the schedules", () => {
    const src = fs.readFileSync("lib/live/calendarRange.ts", "utf8");
    expect(src).toMatch(/seasonSpan\(meta\.datasets\)/);
    expect(src).toMatch(/readTable\("schedule", season, \["game_date", "game_type"\]\)/);
    expect(src).not.toMatch(/19\d\d-\d\d-\d\d|20\d\d-\d\d-\d\d/);
  });
});

describe("DNA Daily calendar: route and picker", () => {
  const route = fs.readFileSync("app/api/daily/calendar/[season]/route.ts", "utf8");
  const ui = fs.readFileSync("components/live/DateCalendar.tsx", "utf8");
  const page = fs.readFileSync("components/live/DailyEdition.tsx", "utf8");
  it("route: cached like the other live routes, keeps the last good calendar, rejects seasons outside the range", () => {
    expect(route).toMatch(/export const revalidate = false;/);
    expect(route).toMatch(/season < range\.firstSeason \|\| season > range\.lastSeason/);
    expect(route).toMatch(/throw new Error\(`calendar: \$\{live\.reason\}`\)/);
  });
  it("picker: Previous / Today / Next stay; the date opens it; out-of-range days are disabled", () => {
    expect(page).toMatch(/<DateCalendar date=\{date\} today=\{today\} \/>/);
    expect(page).toMatch(/<DateLink date=\{prev\} label="Previous" dir="prev" \/>/);
    expect(page).toMatch(/<DateLink date=\{next\} label="Next" dir="next" \/>/);
    expect(ui).toMatch(/disabled=\{!ok\}/);
    expect(ui).toMatch(/aria-current=\{isToday \? "date" : undefined\}/);
    expect(ui).toMatch(/aria-pressed=\{sel\}/);
    expect(ui).toMatch(/"\(max-width: 639px\)"/); // bottom sheet on phones
    expect(ui).toMatch(/router\.push\(d === today \? "\/" : `\/daily\/\$\{d\}`\)/);
  });
});

describe("DNA Daily header on narrow screens (owner, Dec 29)", () => {
  const css = fs.readFileSync("app/globals.css", "utf8");
  const ed = fs.readFileSync("components/live/DailyEdition.tsx", "utf8");
  const cal = fs.readFileSync("components/live/DateCalendar.tsx", "utf8");
  it("keeps Previous, Today and Next on one row down to the portfolio embed on a 320px phone (~256px)", () => {
    expect(ed).toMatch(/aria-label="Edition date" className="flex flex-nowrap[^"]*" data-date-links/);
    // .seg padding is unlayered CSS, so the narrow override must be too (a Tailwind utility would lose).
    expect(css).toMatch(/@media \(max-width: 299px\) \{\s*\[data-date-links\] > \.seg \{ padding-inline: 0\.5rem; \}/);
  });
  it("keeps the date on one line beside its calendar icon on narrow screens", () => {
    expect(cal).toMatch(/font-display text-\[22px\][^"]*min-\[300px\]:text-2xl sm:text-3xl/);
  });
});

describe("Historical dates show only what the data supports (owner, Dec 29)", () => {
  it("an older game without a box score says it was never published, not that it is coming", () => {
    const page = fs.readFileSync("app/game/[gameId]/page.tsx", "utf8");
    expect(page).toMatch(/g\.status === "final" && g\.date < shiftDate\(leagueDateOf\(new Date\(\)\), -1\)/);
    expect(page).toMatch(/Final: box score unavailable/);
    expect(page.indexOf("Final: box score unavailable")).toBeLessThan(page.indexOf("Final: box score pending"));
  });
});
