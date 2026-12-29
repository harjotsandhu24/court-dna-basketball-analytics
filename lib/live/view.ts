/**
 * Serializable view models for the live pages (plain objects only: they cross the server/client boundary).
 */
import { formatInstantET, formatLeagueDate, formatTipTime } from "./dates";
import type { Freshness, LiveGame, LiveSeason, LiveTeam } from "./types";

export interface TeamView {
  id: string | null;
  abbrev: string;
  name: string;
}

export interface GameRowView {
  id: string;
  date: string;
  away: TeamView;
  home: TeamView;
  awayScore: number | null;
  homeScore: number | null;
  status: LiveGame["status"];
  /** Short status label always shown in words ("Final", "Final/2OT", "7:30 PM ET", "Postponed"). */
  statusLabel: string;
  /** The same status split for a narrow card: a short primary ("In progress", "Final", "7:30 PM ET") and an optional
   *  secondary line ("as of 9:41 PM ET", "box score pending", "awaiting result"). */
  statusPrimary: string;
  statusDetail: string | null;
  winner: "home" | "away" | null;
  neutralSite: boolean;
  note: string | null;
  hasBox: boolean;
}

export function teamView(teams: Map<string, LiveTeam>, id: string | null): TeamView {
  if (!id) return { id: null, abbrev: "TBD", name: "To be determined" };
  const t = teams.get(id);
  return { id, abbrev: t?.abbrev ?? id, name: t?.name ?? id };
}

/** A scheduled game whose tip-off was more than 10 minutes before the last data check. */
export function tipOffPassed(g: Pick<LiveGame, "status" | "startTime">, checkedAt: string): boolean {
  if (g.status !== "scheduled" || !g.startTime) return false;
  const tip = Date.parse(g.startTime), now = Date.parse(checkedAt);
  return Number.isFinite(tip) && Number.isFinite(now) && now - tip > 10 * 60 * 1000;
}

export function statusLabel(g: LiveGame, checkedAt: string): string {
  switch (g.status) {
    case "final":
      if (g.homeScore == null) return "Final · box score pending";
      return g.overtimes ? `Final/${g.overtimes === 1 ? "OT" : `${g.overtimes}OT`}` : "Final";
    case "in_progress":
      return `In progress (${formatInstantET(checkedAt).split(",")[0]})`;
    case "postponed":
      return "Postponed";
    case "cancelled":
      return "Cancelled";
    case "scheduled":
      // The source publishes results only after a game, so a game past its tip-off still reads "scheduled". Say so
      // instead of showing a start time that has already gone by (a live score isn't available from this source).
      return tipOffPassed(g, checkedAt) ? `${formatTipTime(g.startTime)} · awaiting result` : formatTipTime(g.startTime);
    default:
      return g.statusText ?? "Status unknown";
  }
}

/**
 * statusLabel split in two for the scoreboard card (ChatGPT Work, Dec 2026: "In progress (9:41 PM ET)" broke into
 * several short lines in the card's narrow status column). The primary part is the status itself; the update time or
 * the caveat goes on a second, smaller line. Same words as statusLabel.
 */
export function statusParts(g: LiveGame, checkedAt: string): { primary: string; detail: string | null } {
  switch (g.status) {
    case "final":
      if (g.homeScore == null) return { primary: "Final", detail: "box score pending" };
      return { primary: statusLabel(g, checkedAt), detail: null };
    case "in_progress":
      return { primary: "In progress", detail: `as of ${formatInstantET(checkedAt).split(",")[0]}` };
    case "scheduled":
      return tipOffPassed(g, checkedAt) ? { primary: formatTipTime(g.startTime), detail: "awaiting result" } : { primary: formatTipTime(g.startTime), detail: null };
    default:
      return { primary: statusLabel(g, checkedAt), detail: null };
  }
}

export function gameRow(s: LiveSeason, g: LiveGame): GameRowView {
  const final = g.status === "final" && g.homeScore != null && g.awayScore != null;
  return {
    id: g.id,
    date: g.date,
    away: teamView(s.teams, g.awayTeamId),
    home: teamView(s.teams, g.homeTeamId),
    awayScore: final ? g.awayScore : null,
    homeScore: final ? g.homeScore : null,
    status: g.status,
    statusLabel: statusLabel(g, s.freshness.checkedAt),
    statusPrimary: statusParts(g, s.freshness.checkedAt).primary,
    statusDetail: statusParts(g, s.freshness.checkedAt).detail,
    winner: final ? (g.homeScore! > g.awayScore! ? "home" : g.awayScore! > g.homeScore! ? "away" : null) : null,
    neutralSite: g.neutralSite,
    note: [g.label, g.subLabel].filter(Boolean).join(" · ") || null,
    hasBox: final,
  };
}

export interface FreshnessView {
  providerLabel: string;
  dataThrough: string | null;
  updated: string;
  checked: string;
  delayed: boolean;
  stale: boolean;
}

export function freshnessView(f: Freshness): FreshnessView {
  return {
    providerLabel: f.providerLabel,
    dataThrough: f.dataThrough ? formatLeagueDate(f.dataThrough, { weekday: false }) : null,
    updated: formatInstantET(f.datasets.games?.updated ?? null),
    checked: formatInstantET(f.checkedAt),
    delayed: f.delayed,
    stale: !!f.stale,
  };
}

export function seasonText(season: number): string {
  return `${season - 1}-${String(season).slice(2)}`;
}
