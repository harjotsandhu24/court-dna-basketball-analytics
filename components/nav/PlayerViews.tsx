"use client";

import Link from "@/components/AppLink";
import { useEffect, useRef, useState } from "react";
import { VIEW_LABEL, VIEW_ORDER, viewTarget, type PlayerView } from "@/lib/playerViews";
import { seasonLabel } from "@/lib/config";

const SHORT: Record<PlayerView, string> = { dna: "DNA", career: "Career", shots: "Shots", compare: "Compare", games: "Games" };

/**
 * The same player's other views, one tap away, under every player header (Phase 2 navigation review). Keeps the player
 * and the season on screen; lists only views this player has. Plain links, so Back/Forward and new tabs work normally.
 *
 * Always one row (owner, Dec 10: no wrapping). When the tabs don't fit (phones) the row scrolls sideways: a fade and a
 * chevron on the edge that has more, and the current tab is brought into view by scrolling the row itself (never the
 * page, so nothing jumps vertically). Short labels on phones, full names from 640px; the accessible name is always the
 * full one.
 */
export default function PlayerViews({ playerId, name, season, latestSeason, current, live, selfHref, omit = [], label, shotsCompare }: {
  playerId: string;
  name: string;
  /** The season on screen (kept by every view that has seasons). */
  season: number;
  /** His latest COURT DNA season: decides whether he has current-season games. */
  latestSeason: number;
  /** The view this page is (marked as the current tab), or null when the page isn't one of his views (Compare). */
  current: PlayerView | null;
  live: boolean;
  /** This page's own address, for the current view's tab (e.g. a current-season page reached by NBA id). */
  selfHref?: string;
  /** Views not to list here (e.g. Compare, on the Compare page). */
  omit?: PlayerView[];
  /** Visible label before the tabs (e.g. the player's name on Compare, where two strips sit side by side). */
  label?: string;
  /** On a two-player Compare: the pair, carried by the Shot Chart link so Shot Profiles can link back (compareContextParam). */
  shotsCompare?: string;
}) {
  const entry = { seasons: [...new Set([season, latestSeason])] };
  const items = VIEW_ORDER.filter((v) => !omit.includes(v))
    .map((v) => ({ v, t: viewTarget(v, playerId, name, entry, season, { live, current: { id: playerId, season } }) }))
    .map((x) => (shotsCompare && x.v === "shots" && x.t.ok ? { ...x, t: { ok: true as const, href: `${x.t.href}&compare=${shotsCompare}` } } : x))
    .filter((x) => x.t.ok || x.v === current);

  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const on = el.querySelector<HTMLElement>("[aria-current=page]");
    // bring the current tab into view by scrolling the row only (scrollIntoView could also scroll the page)
    if (on && (on.offsetLeft + on.offsetWidth > el.clientWidth || on.offsetLeft < el.scrollLeft)) el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2);
    const update = () => setEdges({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    // The row's content can widen after the first paint (web fonts), which doesn't resize the scroller itself: watch the
    // list too, so the "more" cue appears whenever the row overflows (Dec 16 audit, finding 11).
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => { el.removeEventListener("scroll", update); ro?.disconnect(); };
  }, [current, playerId, season]);

  return (
    <nav aria-label={`${name}: other views`} className="flex min-w-0 items-center gap-2" data-player-views={current ?? "none"}>
      {label && <span className="shrink-0 text-xs font-semibold text-stone-light" data-player-views-label>{label}</span>}
      <div className="relative min-w-0 flex-1">
        <div ref={scroller} className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-player-views-scroll>
          <ul className="flex w-max flex-nowrap gap-1.5 py-1">
            {items.map(({ v, t }) => {
              const on = v === current;
              const href = on && selfHref ? selfHref : t.ok ? t.href : selfHref ?? "#";
              const full = VIEW_LABEL[v];
              // A view that opens another season than the one on screen says which (owner, Dec 29: from 2026-27 so far,
              // Player DNA opens his latest completed season).
              const target = t.ok && !on ? targetSeason(t.href) : null;
              const other = target != null && target !== season ? seasonLabel(target) : null;
              return (
                <li key={v} className="shrink-0">
                  <Link
                    href={href}
                    aria-current={on ? "page" : undefined}
                    aria-label={on ? `${full} (this page)` : `${name}: ${full}${other ? `, ${other} (his latest completed season)` : ""}`}
                    className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium transition-colors sm:text-sm ${
                      on ? "border-court-orange/60 bg-court-orange/15 text-court-orange-bright" : "border-white/10 bg-arena-panel/80 text-ink-light hover:border-white/25 hover:text-white"
                    }`}
                    data-player-view={v}
                  >
                    <span className="sm:hidden">{SHORT[v]}</span>
                    <span className="hidden sm:inline">{full}</span>
                    {other && <span className="ml-1 text-[11.5px] text-stone tabular sm:text-xs" data-player-view-season>· {other}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        {/* More views off-screen: a fade (and chevron) on that edge. Decorative; every tab is reachable by Tab and swipe. */}
        <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-arena-bg to-transparent transition-opacity ${edges.left ? "opacity-100" : "opacity-0"}`} data-views-more-left={edges.left ? "true" : undefined} />
        <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-end bg-gradient-to-l from-arena-bg via-arena-bg/80 to-transparent pr-0.5 text-lg leading-none text-ink-light transition-opacity ${edges.right ? "opacity-100" : "opacity-0"}`} data-views-more-right={edges.right ? "true" : undefined}>›</span>
      </div>
    </nav>
  );
}

/** The season a view's address opens, if it names one (/player/id/2026, ?season=2027, &season=2026, ?a=id_2026). */
function targetSeason(href: string): number | null {
  const m = href.match(/^\/player\/[^/]+\/(\d{4})/) ?? href.match(/[?&]season=(\d{4})/) ?? href.match(/[?&]a=[^&_]+_(\d{4})/);
  return m ? Number(m[1]) : null;
}
