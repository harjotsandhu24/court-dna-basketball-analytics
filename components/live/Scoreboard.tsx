"use client";

import TeamLogo from "@/components/TeamLogo";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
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
        <GameStrip count={shown.length}>
          {shown.map((g) => (
            <li key={g.id} className="ix-card group relative w-[15rem] shrink-0 snap-start rounded-2xl bg-arena-panel/80 px-3" data-score-card>
              <ScoreRow g={g} favTeams={favs.teams} />
            </li>
          ))}
        </GameStrip>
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
      <Link href={`/game/${g.id}`} className="ix-hit absolute inset-0 z-[1] rounded-2xl" aria-label={`${g.status === "final" ? "Game DNA" : "Preview"}: ${g.away.name} at ${g.home.name}`} />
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
      <TeamLogo abbrev={team.abbrev} teamId={team.id} size={22} className="self-center" />
      <span className={`ix-title font-display w-11 shrink-0 text-lg leading-none tabular ${won ? "text-ink" : "text-ink-light"}`}>{team.abbrev}</span>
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

/**
 * The day's games as a sideways strip with real previous/next buttons: each moves about one screen of cards, smooth
 * unless reduced motion is on, and is disabled at that end. Swipe, trackpad and arrow keys (the strip is focusable)
 * scroll it too; cards snap to their start.
 */
function GameStrip({ count, children }: { count: number; children: React.ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setEdges({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [count]);
  const go = (dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: reduce ? "auto" : "smooth" });
  };
  const overflow = !(edges.start && edges.end);
  const fade = !edges.start && !edges.end ? "edge-fade-both" : !edges.end ? "edge-fade" : !edges.start ? "edge-fade-start" : "";
  return (
    <div className="relative mt-2 flex items-center gap-2" data-game-strip>
      {overflow && <StripButton dir={-1} disabled={edges.start} onClick={() => go(-1)} />}
      <ul ref={ref} className={`relative flex min-w-0 flex-1 snap-x snap-proximity gap-2 overflow-x-auto scroll-smooth px-0.5 pb-2 pt-1 motion-reduce:scroll-auto ${fade}`} aria-label="Games (scroll sideways for more)" tabIndex={0}>
        {children}
      </ul>
      {overflow && <StripButton dir={1} disabled={edges.end} onClick={() => go(1)} />}
    </div>
  );
}

function StripButton({ dir, disabled, onClick }: { dir: -1 | 1; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir < 0 ? "Earlier games" : "More games"}
      data-strip={dir < 0 ? "prev" : "next"}
      className="strip-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line-strong bg-arena-panel text-stone-light"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {dir < 0 ? <path d="M12.5 4.5 7 10l5.5 5.5" /> : <path d="M7.5 4.5 13 10l-5.5 5.5" />}
      </svg>
    </button>
  );
}
