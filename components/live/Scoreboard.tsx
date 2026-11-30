"use client";

import { teamColors } from "@/lib/teamColors";
import Link from "next/link";
import { useState } from "react";
import { toggleFavorite, useFavorites } from "@/lib/favorites";
import { StarIcon } from "./Icons";
import type { GameRowView, TeamView } from "@/lib/live/view";

/**
 * Score rows for one date. Away team first, home team second, always in that order. Scores appear only when
 * the final box score exists; a legitimate 0 is shown as 0. Status is always words (never color alone).
 * "My teams" filters to locally saved favorite teams; the full slate stays one tap away.
 */
export default function Scoreboard({ games, emptyMessage, caption, emptyAction }: { games: GameRowView[]; emptyMessage: string; caption: string; emptyAction?: { href: string; label: string } | null }) {
  const favs = useFavorites();
  const [mine, setMine] = useState(false);
  const shown = mine ? games.filter((g) => (g.home.id && favs.teams.includes(g.home.id)) || (g.away.id && favs.teams.includes(g.away.id))) : games;

  return (
    <section aria-labelledby="scoreboard-h">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="scoreboard-h" className="text-sm font-semibold text-ink-light">{caption}</h2>
        {games.length > 0 && (
          <div className="flex items-center gap-1 text-sm" role="group" aria-label="Which games">
            <button type="button" aria-pressed={!mine} onClick={() => setMine(false)} className={`seg ${!mine ? "seg-on" : ""}`}>All games</button>
            <button type="button" aria-pressed={mine} onClick={() => setMine(true)} className={`seg ${mine ? "seg-on" : ""}`}>My teams</button>
          </div>
        )}
      </div>
      {games.length === 0 ? (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-stone">{emptyMessage}</p>
          {emptyAction && <Link href={emptyAction.href} className="link-accent mt-2 inline-flex min-h-11 items-center">{emptyAction.label} <span aria-hidden="true" className="ml-1">→</span></Link>}
        </div>
      ) : mine && shown.length === 0 ? (
        <p className="mt-4 border-t border-line pt-4 text-sm text-stone">
          {favs.teams.length === 0
            ? "You haven't saved any teams yet. Tap the star next to a team to follow it on this device."
            : "None of your saved teams play on this date."}
        </p>
      ) : (
        <ul className={`relative mt-2 flex snap-x gap-2 overflow-x-auto pb-2 ${shown.length > 4 ? "edge-fade" : ""}`} aria-label="Games (scroll sideways for more)" tabIndex={0}>
          {shown.map((g) => (
            <li key={g.id} className="relative w-[14.5rem] shrink-0 snap-start rounded-2xl bg-arena-panel/80 px-3 transition-colors hover:bg-arena-panel">
              <ScoreRow g={g} favTeams={favs.teams} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ScoreRow({ g, favTeams }: { g: GameRowView; favTeams: string[] }) {
  const final = g.homeScore != null && g.awayScore != null;
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 py-2.5">
      <div className="min-w-0">
        <TeamLine team={g.away} score={g.awayScore} won={g.winner === "away"} final={final} fav={!!g.away.id && favTeams.includes(g.away.id)} />
        <TeamLine team={g.home} score={g.homeScore} won={g.winner === "home"} final={final} fav={!!g.home.id && favTeams.includes(g.home.id)} home={!g.neutralSite} />
      </div>
      <div className="max-w-[6.5rem] text-right text-xs">
        <span className={`status-chip justify-end text-right ${g.status === "final" ? "status-final" : g.status === "in_progress" ? "status-live" : g.status === "postponed" || g.status === "cancelled" ? "status-off" : ""}`}>
          <StatusMark status={g.status} />
          {g.statusLabel}
        </span>
        {g.note && <span className="mt-1 block truncate text-xs text-stone-light">{g.note}</span>}
      </div>
      {/* The whole card opens the game; the follow stars sit above this link. */}
      <Link href={`/game/${g.id}`} className="absolute inset-0 rounded-2xl" aria-label={`${g.status === "final" ? "Game DNA" : "Preview"}: ${g.away.name} at ${g.home.name}`} />
    </div>
  );
}

function TeamLine({ team, score, won, final, fav, home }: { team: TeamView; score: number | null; won: boolean; final: boolean; fav: boolean; home?: boolean }) {
  return (
    <div className="flex items-baseline gap-2 py-0.5">
      {team.id ? (
        <button
          type="button"
          onClick={() => toggleFavorite("teams", team.id!)}
          aria-pressed={fav}
          aria-label={fav ? `Remove ${team.name} from my teams` : `Add ${team.name} to my teams`}
          className="tap-target-44 relative z-10 -ml-1 flex h-6 w-6 shrink-0 items-center justify-center self-center rounded text-stone-light hover:text-ink"
        >
          <StarIcon filled={fav} className={fav ? "text-court-orange-bright" : ""} />
        </button>
      ) : (
        <span className="h-6 w-6 shrink-0 self-center" />
      )}
      <span aria-hidden="true" className="h-3 w-1.5 shrink-0 self-center rounded-sm" style={{ background: teamColors(team.abbrev)[0] === "#000000" ? teamColors(team.abbrev)[1] : teamColors(team.abbrev)[0] }} />
      <span className={`font-display w-11 shrink-0 text-lg leading-none tabular ${won ? "text-ink" : "text-ink-light"}`}>{team.abbrev}</span>
      <span className="sr-only">
        {team.name}
        {home && <span className="sr-only"> (home)</span>}
      </span>
      <span className={`font-display ml-auto w-12 text-right text-2xl leading-none tabular ${final ? (won ? "font-semibold text-ink" : "text-stone") : "text-transparent"}`} aria-hidden={!final}>
        {final ? score : "–"}
      </span>
    </div>
  );
}

function StatusMark({ status }: { status: GameRowView["status"] }) {
  // shape plus text, never color alone: ■ final, ● in progress, ○ scheduled, ✕ postponed/cancelled
  const m = status === "final" ? "■" : status === "in_progress" ? "●" : status === "postponed" || status === "cancelled" ? "✕" : "○";
  return <span aria-hidden="true" className="mr-1.5 text-[0.65rem]">{m}</span>;
}
