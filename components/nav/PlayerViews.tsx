import Link from "next/link";
import { VIEW_LABEL, VIEW_ORDER, viewTarget, type PlayerView } from "@/lib/playerViews";

const SHORT: Record<PlayerView, string> = { dna: "DNA", career: "Career", shots: "Shots", compare: "Compare", games: "Games" };

/**
 * The same player's other views, one tap away, under every player header (Phase 2 navigation review). Keeps the player
 * and the season on screen; lists only views this player has. Plain links, so Back/Forward and new tabs work normally.
 * Short labels on phones (wrapping rather than hiding a tab), full names from 640px; the accessible name is always
 * the full one.
 */
export default function PlayerViews({ playerId, name, season, latestSeason, current, live, selfHref }: {
  playerId: string;
  name: string;
  /** The season on screen (kept by every view that has seasons). */
  season: number;
  /** His latest COURT DNA season: decides whether he has current-season games. */
  latestSeason: number;
  current: PlayerView;
  live: boolean;
  /** This page's own address, for the current view's tab (e.g. a current-season page reached by NBA id). */
  selfHref?: string;
}) {
  const entry = { seasons: [...new Set([season, latestSeason])] };
  const items = VIEW_ORDER.map((v) => ({ v, t: viewTarget(v, playerId, name, entry, season, { live, current: { id: playerId, season } }) }))
    .filter((x) => x.t.ok || x.v === current) as { v: PlayerView; t: { ok: true; href: string } | { ok: false; reason: string } }[];
  return (
    <nav aria-label={`${name}: other views`} data-player-views={current}>
      <ul className="flex flex-wrap gap-1.5 py-1">
        {items.map(({ v, t }) => {
          const on = v === current;
          const href = on && selfHref ? selfHref : t.ok ? t.href : selfHref ?? "#";
          const label = VIEW_LABEL[v];
          return (
            <li key={v}>
              <Link
                href={href}
                aria-current={on ? "page" : undefined}
                aria-label={on ? `${label} (this page)` : `${name}: ${label}`}
                className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium transition-colors sm:text-sm ${
                  on ? "border-court-orange/60 bg-court-orange/15 text-court-orange-bright" : "border-white/10 bg-arena-panel/80 text-ink-light hover:border-white/25 hover:text-white"
                }`}
                data-player-view={v}
              >
                <span className="sm:hidden">{SHORT[v]}</span>
                <span className="hidden sm:inline">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
