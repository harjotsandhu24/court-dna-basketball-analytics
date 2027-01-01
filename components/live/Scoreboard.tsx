"use client";

import TeamLogo from "@/components/TeamLogo";
import Link from "@/components/AppLink";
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
            <li key={g.id} className="ix-card group relative w-[16rem] max-w-[calc(100vw-4.5rem)] shrink-0 snap-start rounded-2xl bg-arena-panel/80" data-score-card>
              <ScoreRow g={g} favTeams={favs.teams} />
            </li>
          ))}
        </GameStrip>
      )}
    </section>
  );
}

/*
 * One game card. The card's content IS the link (a real <a> with the teams and status inside), and the follow stars are
 * separate buttons laid over its left edge, outside the link. iPhone Safari didn't reliably open games from the earlier
 * empty full-card link layered under the stars (Dec 3 2026), so no tap target here relies on an empty overlay.
 */
function ScoreRow({ g, favTeams }: { g: GameRowView; favTeams: string[] }) {
  const final = g.homeScore != null && g.awayScore != null;
  const label = `${g.status === "final" ? "Game DNA" : "Preview"}: ${g.away.name} at ${g.home.name}, ${g.statusLabel}`;
  return (
    <div className="relative">
      <Link href={`/game/${g.id}`} aria-label={label} className="block min-h-[4.75rem] rounded-2xl py-2.5 pl-8 pr-2.5 touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]" data-game-link>
        {/* The teams and scores keep their full width (max-content); a long status ("Final/2OT", "6:30 PM ET · awaiting
            result") wraps inside its own column instead of squeezing the scores under it (Dec 8 2026). Teams stay at the top
            (where the follow stars are); the status is centred beside them. */}
        <span className="grid min-h-[3.5rem] grid-cols-[minmax(max-content,1fr)_minmax(0,6.5rem)] items-start gap-x-1.5">
          <span>
            <TeamLine team={g.away} score={g.awayScore} won={g.winner === "away"} final={final} />
            <TeamLine team={g.home} score={g.homeScore} won={g.winner === "home"} final={final} home={!g.neutralSite} />
          </span>
          <span className="min-w-0 self-center text-right text-xs">
            <span className={`status-chip justify-end text-right ${g.status === "final" ? "status-final" : g.status === "in_progress" ? "status-live" : g.status === "postponed" || g.status === "cancelled" ? "status-off" : ""}`} data-score-status style={{ whiteSpace: "nowrap" }}>
              <StatusMark status={g.status} />
              {g.statusPrimary}
            </span>
            {/* The update time or caveat on its own smaller line, so the status itself never breaks into fragments. */}
            {g.statusDetail && <span className="mt-0.5 block text-[11px] leading-tight text-stone-light" data-score-status-detail>{g.statusDetail}</span>}
          </span>
        </span>
        {/* Event metadata (NBA Cup, international games) on its own full-width row below both teams, wrapping rather than
            truncating; the card grows. It used to share the status column, which a long label widened until the
            second team's score slid under it (owner / ChatGPT Work, Dec 8 2026). */}
        {g.note && <span className="mt-1.5 block border-t border-white/5 pt-1.5 text-xs leading-snug text-stone-light [overflow-wrap:anywhere]" data-score-note>{g.note}</span>}
      </Link>
      {/* Follow stars: their own buttons, one per team row, beside (not inside) the link. */}
      {/* Anchored to the team rows (top padding), not the card's middle, so a note row below doesn't misalign them. */}
      <span className="absolute left-1 top-2.5 flex flex-col" data-score-stars>
        <FavStar team={g.away} fav={!!g.away.id && favTeams.includes(g.away.id)} />
        <FavStar team={g.home} fav={!!g.home.id && favTeams.includes(g.home.id)} />
      </span>
    </div>
  );
}

function FavStar({ team, fav }: { team: TeamView; fav: boolean }) {
  if (!team.id) return <span className="h-7 w-7" />;
  return (
    <button
      type="button"
      onClick={() => toggleFavorite("teams", team.id!)}
      aria-pressed={fav}
      aria-label={fav ? `Remove ${team.name} from my teams` : `Add ${team.name} to my teams`}
      className="flex h-7 w-7 items-center justify-center rounded text-stone-light touch-manipulation hover:text-ink"
    >
      <StarIcon filled={fav} className={fav ? "text-court-orange-bright" : ""} />
    </button>
  );
}

function TeamLine({ team, score, won, final, home }: { team: TeamView; score: number | null; won: boolean; final: boolean; home?: boolean }) {
  return (
    <span className="flex items-baseline gap-2 py-0.5" aria-hidden="true">
      <TeamLogo abbrev={team.abbrev} teamId={team.id} size={22} className="self-center" />
      <span className={`ix-title font-display w-9 shrink-0 text-lg leading-none tabular ${won ? "text-ink" : "text-ink-light"}`} data-score-team>{team.abbrev}</span>
      <span className="sr-only">
        {team.name}
        {home && " (home)"}
      </span>
      <span className={`font-display ml-auto w-9 shrink-0 text-right text-2xl leading-none tabular ${final ? (won ? "font-semibold text-ink" : "text-stone") : "text-transparent"}`} data-score-value>
        {final ? score : "–"}
      </span>
    </span>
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
  return (
    <div className="relative mt-2 flex items-center gap-2" data-game-strip>
      {overflow && <StripButton dir={-1} disabled={edges.start} onClick={() => go(-1)} />}
      {/* The edge fades are overlays that ignore taps, not a CSS mask on the scroller (Safari mishandles masked scrollers). */}
      <div className="relative min-w-0 flex-1">
        <ul ref={ref} className="flex snap-x snap-proximity gap-2 overflow-x-auto scroll-smooth px-0.5 pb-2 pt-1 motion-reduce:scroll-auto" aria-label="Games (scroll sideways for more)" tabIndex={0}>
          {children}
        </ul>
        {!edges.start && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-arena-bg to-transparent" data-strip-fade="start" />}
        {!edges.end && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-arena-bg to-transparent" data-strip-fade="end" />}
      </div>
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
      // Phones swipe the strip (the next card peeks in); the buttons appear from 640px, where a mouse is likely.
      className="strip-btn hidden h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line-strong bg-arena-panel text-stone-light sm:flex"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {dir < 0 ? <path d="M12.5 4.5 7 10l5.5 5.5" /> : <path d="M7.5 4.5 13 10l-5.5 5.5" />}
      </svg>
    </button>
  );
}
