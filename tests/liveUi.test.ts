import { describe, expect, it } from "vitest";
import { parseFavorites } from "@/lib/favorites";
import { parseGameId, parsePlayerKey } from "@/lib/live/ids";
import { defaultHighlight, teamLabel } from "@/lib/format";
import { statusLabel, statusParts } from "@/lib/live/view";
import type { LiveGame } from "@/lib/live/types";

describe("current-season route params", () => {
  it("accepts NBA game ids and derives the season end year", () => {
    expect(parseGameId("0022600298")).toEqual({ id: "0022600298", season: 2027 });
    expect(parseGameId("0042500407")).toEqual({ id: "0042500407", season: 2026 });
  });
  it("rejects anything else without coercion", () => {
    for (const bad of ["22600298", "0072600298", "0022600298x", "", "%E0%A4%A", "00226002981"]) expect(parseGameId(bad), bad).toBeNull();
    for (const bad of ["0", "012", "12a", "", "1".repeat(11), "-5"]) expect(parsePlayerKey(bad), bad).toBeNull();
    expect(parsePlayerKey("2544")).toBe("2544");
  });
});

describe("favorites storage", () => {
  it("parses defensively and keeps only id-shaped strings", () => {
    expect(parseFavorites(null)).toEqual({ teams: [], players: [] });
    expect(parseFavorites("{not json")).toEqual({ teams: [], players: [] });
    expect(parseFavorites(JSON.stringify({ teams: ["1610612738", "1610612738", 5, "<script>"], players: "x" }))).toEqual({ teams: ["1610612738"], players: [] });
    expect(parseFavorites("[]")).toEqual({ teams: [], players: [] });
  });
});

describe("search and team labels", () => {
  it("only pre-highlights an unambiguous result", () => {
    expect(defaultHighlight([{ matchType: "prefix" }])).toBe(0);
    expect(defaultHighlight([{ matchType: "prefix" }, { matchType: "prefix" }])).toBe(-1); // "kobe": Kobe Brown, Kobe Bryant
    expect(defaultHighlight([{ matchType: "exact" }, { matchType: "prefix" }])).toBe(0);
    expect(defaultHighlight([{ matchType: "exact" }, { matchType: "exact" }])).toBe(-1); // two Patrick Ewings
    expect(defaultHighlight([])).toBe(-1);
  });
  it("writes multi-team codes in words", () => {
    expect(teamLabel("2TM")).toBe("2 teams");
    expect(teamLabel("3TM")).toBe("3 teams");
    expect(teamLabel("LAL")).toBe("LAL");
    expect(teamLabel(null)).toBe("—");
  });
});

describe("game status labels", () => {
  const g = (o: Partial<LiveGame>): LiveGame => ({ id: "0022600001", season: 2027, date: "2026-11-28", startTime: "2026-11-29T00:30:00Z", type: "regular_season", homeTeamId: "1", awayTeamId: "2", neutralSite: false, status: "scheduled", statusText: null, label: null, subLabel: null, arena: null, homeScore: null, awayScore: null, overtimes: null, ...o });
  it("labels every status in words, with OT and pending box scores", () => {
    expect(statusLabel(g({}), "2026-11-28T20:00:00Z")).toBe("7:30 PM ET");
    expect(statusLabel(g({ startTime: null }), "2026-11-28T20:00:00Z")).toBe("TBD");
    // Past tip-off with no result yet (the source publishes after games): say so, never a live score.
    expect(statusLabel(g({}), "2026-11-29T00:35:00Z")).toBe("7:30 PM ET"); // within 10 minutes of tip-off
    expect(statusLabel(g({}), "2026-11-29T02:54:00Z")).toBe("7:30 PM ET · awaiting result");
    expect(statusLabel(g({ startTime: null }), "2026-11-29T02:54:00Z")).toBe("TBD");
    expect(statusLabel(g({ status: "postponed" }), "2026-11-29T02:54:00Z")).toBe("Postponed");
    expect(statusLabel(g({ status: "final", homeScore: 100, awayScore: 99, overtimes: 0 }), "x")).toBe("Final");
    expect(statusLabel(g({ status: "final", homeScore: 100, awayScore: 99, overtimes: 2 }), "x")).toBe("Final/2OT");
    expect(statusLabel(g({ status: "final" }), "x")).toBe("Final · box score pending");
    expect(statusLabel(g({ status: "postponed" }), "x")).toBe("Postponed");
    expect(statusLabel(g({ status: "in_progress" }), "2026-11-29T02:53:00Z")).toBe("In progress (9:53 PM ET)");
  });
});

import { liveConfig } from "@/lib/live/snapshot";

describe("deployment switch for current-season data", () => {
  it("is OFF in production unless explicitly enabled", () => {
    expect(liveConfig({ VERCEL_ENV: "production" }).provider).toBe("off");
    expect(liveConfig({ VERCEL_ENV: "production", LIVE_DATA_PROVIDER: "llimllib" }).provider).toBe("llimllib");
  });
  it("defaults on for previews and local development, and off always wins", () => {
    expect(liveConfig({ VERCEL_ENV: "preview" }).provider).toBe("llimllib");
    expect(liveConfig({}).provider).toBe("llimllib");
    expect(liveConfig({ VERCEL_ENV: "preview", LIVE_DATA_PROVIDER: "off" }).provider).toBe("off");
    expect(liveConfig({ LIVE_DATA_PROVIDER: "something-else" }).provider).toBe("off");
  });
  it("can turn shot charts off on their own", () => {
    expect(liveConfig({ LIVE_SHOTS: "off" }).shots).toBe(false);
    expect(liveConfig({}).shots).toBe(true);
  });
});

// ChatGPT Work, Dec 2026: an in-progress status ("In progress (9:41 PM ET)") broke into several short lines on the card.
describe("scoreboard status: short primary, details on a second line", () => {
  const base = { id: "1", date: "2026-11-28", status: "scheduled", startTime: "2026-11-29T00:30:00Z", homeTeamId: "1", awayTeamId: "2", homeScore: null, awayScore: null, overtimes: 0 } as unknown as LiveGame;
  const g = (o: Partial<LiveGame>) => ({ ...base, ...o }) as LiveGame;
  it("splits every status that carries a second fact", () => {
    expect(statusParts(g({ status: "in_progress" }), "2026-11-29T02:53:00Z")).toEqual({ primary: "In progress", detail: "as of 9:53 PM ET" });
    expect(statusParts(g({}), "2026-11-29T02:54:00Z")).toEqual({ primary: "7:30 PM ET", detail: "awaiting result" });
    expect(statusParts(g({ status: "final" }), "x")).toEqual({ primary: "Final", detail: "box score pending" });
  });
  it("leaves short statuses whole", () => {
    expect(statusParts(g({ status: "final", homeScore: 100, awayScore: 99, overtimes: 2 }), "x")).toEqual({ primary: "Final/2OT", detail: null });
    expect(statusParts(g({}), "2026-11-28T20:00:00Z")).toEqual({ primary: "7:30 PM ET", detail: null });
    expect(statusParts(g({ status: "postponed" }), "x")).toEqual({ primary: "Postponed", detail: null });
  });
});
