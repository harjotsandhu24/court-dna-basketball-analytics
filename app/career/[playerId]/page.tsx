"use client";

import TeamLogo from "@/components/TeamLogo";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import ResponsivePhoto from "@/components/ResponsivePhoto";
import CourtPrint from "@/components/CourtPrint";
import StatusPanel from "@/components/StatusPanel";
import { loadCareer } from "@/lib/dataLoader";
import { careerCallouts, CALLOUT_NOTE, plainCareerNote } from "@/lib/careerCallouts";
import { parseCareerRoute } from "@/lib/routes";
import { resolvePlayerSeason, seasonParam } from "@/lib/playerSeasons";
import { useLoad } from "@/lib/useLoad";
import type { PlayerSeasonRecord } from "@/lib/types";
import { fmt1, teamLabel } from "@/lib/format";
import { SEASON_MAX, seasonLabel } from "@/lib/config";
import { teamColors } from "@/lib/teamColors";
import FitName from "@/components/FitName";

const BACK = (
  <Link href="/" className="btn btn-secondary min-h-11 px-4 py-2 text-sm">Back to DNA Daily</Link>
);

export default function CareerPage({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId: rawId } = use(params);
  const route = parseCareerRoute(rawId);
  const playerId = route.kind === "ok" ? route.playerId : null;
  const [state, retry] = useLoad<PlayerSeasonRecord[]>(playerId ? `career/${playerId}` : null, () => loadCareer(playerId!));
  // The chosen season belongs to one player: another player's page starts from their latest season.
  const [choice, setChoice] = useState<{ id: string; season: number } | null>(null);
  // ?season=2011 opens that season first (a shareable starting point, kept up to date as seasons are picked, so Back
  // from a profile returns to the same season). A season the player has no record for opens his latest and is dropped
  // from the address.
  const loaded = state.status === "ready" ? state.data : null;
  useEffect(() => {
    if (!playerId || !loaded) return;
    const q = seasonParam(new URLSearchParams(window.location.search).get("season"));
    const { season, how } = resolvePlayerSeason(loaded.map((r) => r.season), q);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the starting season from the URL
    if (how === "requested" && season != null) setChoice({ id: playerId, season });
    else if (how === "replaced") window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [playerId, loaded]);
  // Which ends of the season strip are scrolled out of view, for the edge fades.
  const [edges, setEdges] = useState({ start: false, end: false });
  const trackEdges = (el: HTMLElement | null) => {
    if (!el) return;
    const start = el.scrollLeft > 4;
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdges((e) => (e.start === start && e.end === end ? e : { start, end }));
  };

  if (route.kind === "invalid-player") {
    return <StatusPanel tone="invalid" testId="career-invalid" title="That link isn't valid" message="The player in this address isn't recognised." actions={BACK} />;
  }
  if (state.status === "loading" || state.status === "idle") return <CareerSkeleton />;
  if (state.status === "notfound") {
    return <StatusPanel tone="notfound" testId="career-notfound" title="No career found" message="There is no career data for this player." actions={BACK} />;
  }
  if (state.status === "error") {
    return <StatusPanel tone="error" testId="career-error" title="Couldn't load this career" message="Check your connection and try again." onRetry={retry} actions={BACK} />;
  }
  const seasons = state.data;
  if (seasons.length === 0) {
    return <StatusPanel tone="notfound" testId="career-notfound" title="No career found" message="There is no career data for this player." actions={BACK} />;
  }

  const chosen = choice && choice.id === playerId ? seasons.findIndex((s) => s.season === choice.season) : -1;
  const activeIdx = chosen >= 0 ? chosen : seasons.length - 1;
  const active = seasons[activeIdx];
  const callouts = careerCallouts(seasons);
  const plainNote = seasons.length ? plainCareerNote(seasons, seasons[0].player.split(" ")[0]) : null;
  const maxPts = Math.max(1, ...seasons.map((x) => x.basic.pts ?? 0));
  const pick = (i: number) => {
    setChoice({ id: playerId!, season: seasons[i].season });
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?season=${seasons[i].season}`);
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-7 sm:px-6 md:px-8 md:py-9">
      <header
        className="mb-6 grid grid-cols-[auto_minmax(0,1fr)] items-end overflow-hidden rounded-3xl lg:grid-cols-[auto_minmax(0,1fr)_auto]"
        style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${teamColors(active.team)[0]} 26%, var(--arena-panel)) 0%, var(--arena-panel) 60%)` }}
      >
        <div className="stand-always pl-3 pt-3 sm:pl-5 sm:pt-5">
          <ResponsivePhoto playerId={playerId!} name={active.player} team={active.team} season={active.season} mobile={128} desktop={248} shape="wide" priority />
        </div>
        <div className="min-w-0 px-4 py-4 sm:px-6 lg:py-6">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Career Explorer</p>
          <h1 className="name-fit-box masthead font-display mt-3 text-4xl leading-[0.92] text-ink sm:text-6xl xl:text-7xl"><FitName name={active.player} /></h1>
          <p className="mt-2 text-sm text-ink-light tabular">{seasons[0].season_label} – {seasons[seasons.length - 1].season_label} · {seasons.length} season{seasons.length === 1 ? "" : "s"}</p>
          {/* The photo shows the selected season: its team badge sits beside that season (no logo behind the photo on phones). */}
          <p className="mt-1 flex items-center gap-1.5 text-sm text-stone tabular" data-career-active-team><TeamLogo abbrev={active.team} season={active.season} size={16} />{active.season_label} · {active.team}</p>
        </div>
        <div className="col-span-2 flex flex-wrap gap-2 px-4 pb-4 sm:px-6 lg:col-span-1 lg:pb-6 lg:pr-8">
          {seasons[seasons.length - 1].season === SEASON_MAX && process.env.NEXT_PUBLIC_LIVE_ENABLED === "1" && (
            <a href={`/players/from/${playerId}`} className="btn btn-secondary min-h-11 px-4 py-2 text-sm">{seasonLabel(SEASON_MAX + 1)} so far →</a>
          )}
          <Link href={`/player/${playerId}/${active.season}`} className="btn btn-secondary min-h-11 px-4 py-2 text-sm">
            View {active.season_label} Player Profile →
          </Link>
        </div>
      </header>

      {/* One season timeline: each season's label and style print in a single row; click, tap, or arrow keys */}
      <div className="mb-8 rounded-3xl bg-arena-panel/60 px-3 py-5 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="section-label mb-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Career timeline</h2>
            <p className="text-xs text-stone-light">Bar height is points per game; color is that season&rsquo;s team.</p>
          </div>
          {/* Season stepper: always shows which season is open and steps through all of them, so a long career never needs the scrollbar. */}
          <div className="flex items-center gap-2" role="group" aria-label="Step through seasons">
            <button type="button" className="btn btn-secondary h-11 w-11 p-0 text-lg disabled:opacity-40" onClick={() => activeIdx > 0 && pick(activeIdx - 1)} disabled={activeIdx === 0} aria-label="Previous season">‹</button>
            <p className="min-w-[7.5rem] text-center [@media(max-width:17.5em)]:min-w-0" aria-live="polite">
              <span className="block font-display text-xl leading-none text-ink tabular">{active.season_label}</span>
              <span className="text-[11px] text-stone tabular">Season {activeIdx + 1} of {seasons.length}</span>
            </p>
            <button type="button" className="btn btn-secondary h-11 w-11 p-0 text-lg disabled:opacity-40" onClick={() => activeIdx < seasons.length - 1 && pick(activeIdx + 1)} disabled={activeIdx === seasons.length - 1} aria-label="Next season">›</button>
          </div>
        </div>
        <div
          ref={trackEdges}
          onScroll={(e) => trackEdges(e.currentTarget)}
          className={`relative mt-3 overflow-x-auto pb-3 ${edges.start && edges.end ? "edge-fade-both" : edges.start ? "edge-fade-start" : edges.end ? "edge-fade" : ""}`}
          role="group"
          aria-label="Choose a season (left and right arrow keys move between seasons)"
          onKeyDown={(e) => {
            const next = e.key === "ArrowRight" ? activeIdx + 1 : e.key === "ArrowLeft" ? activeIdx - 1 : e.key === "Home" ? 0 : e.key === "End" ? seasons.length - 1 : null;
            if (next == null || next < 0 || next >= seasons.length) return;
            e.preventDefault();
            pick(next);
            (e.currentTarget.querySelectorAll("button")[next] as HTMLButtonElement | undefined)?.focus();
          }}
        >
          <div className="flex min-w-max gap-1">
            {seasons.map((s, i) => (
              <button
                key={s.season}
                type="button"
                onClick={() => pick(i)}
                aria-pressed={i === activeIdx}
                tabIndex={i === activeIdx ? 0 : -1}
                // Keep the chosen season in view on narrow screens (horizontal scroll only, never the page).
                ref={i === activeIdx ? (el) => { const sc = el?.closest(".overflow-x-auto") as HTMLElement | null; if (el && sc) sc.scrollLeft = el.offsetLeft - sc.clientWidth / 2 + el.clientWidth / 2; } : undefined}
                aria-label={`${s.season_label}, ${teamLabel(s.team)}: ${s.archetype}, ${s.basic.pts != null ? fmt1(s.basic.pts) : "unknown"} points per game${s.small_sample ? " (small sample)" : ""}`}
                className={`flex min-h-11 w-[76px] shrink-0 flex-col items-center gap-1 border-b-2 px-1 pb-2 pt-1 transition-colors ${
                  i === activeIdx ? "border-court-orange-bright" : "border-transparent hover:border-line-strong"
                }`}
              >
                <span aria-hidden="true" className="flex h-24 w-10 items-end sm:h-32">
                  <span
                    className="block w-full rounded-t-sm transition-[height] duration-200"
                    style={{ height: `${Math.max(4, ((s.basic.pts ?? 0) / maxPts) * 100)}%`, background: `color-mix(in srgb, ${teamColors(s.team)[0]} 65%, #e8ecf4)`, opacity: i === activeIdx ? 1 : 0.6, outline: i === activeIdx ? "2px solid var(--color-court-orange-bright)" : undefined, outlineOffset: 1 }}
                  />
                </span>
                <span aria-hidden="true" className="font-display text-sm leading-none tabular text-ink-light">{s.basic.pts != null ? fmt1(s.basic.pts) : "—"}</span>
                <CourtPrint traits={s.traits} posGroup={s.pos_group} archetype={s.archetype} size={56} animate={false} />
                <span aria-hidden="true" className={`text-xs tabular ${i === activeIdx ? "font-semibold text-ink" : "text-stone"}`}>
                  {s.season_label}
                  {s.small_sample ? <span className="ml-0.5 text-[10px] opacity-70">·s</span> : null}
                </span>
                <span aria-hidden="true" className="text-[10px] uppercase tracking-wide text-stone">{s.team ?? ""}</span>
              </button>
            ))}
          </div>
        </div>
        <p className="mt-1 text-xs text-stone-light">Pick a season to see his style that year. &ldquo;·s&rdquo; means fewer than 500 minutes.</p>
      </div>

      {(callouts.length > 0 || plainNote) && (
        <div className="mb-10 border-y border-line py-5">
          <h2 className="section-label mb-3"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>What changed</h2>
          {plainNote && <p className="mb-3 max-w-2xl text-[15px] text-ink" data-career-note>{plainNote}</p>}
          {callouts.length > 0 && <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-stone">Style ranks, first to last season</p>}
          <ul className="flex flex-col gap-1.5 text-sm text-ink-light">
            {callouts.map((c, i) => <li key={i}>• {c}</li>)}
          </ul>
          <p className="mt-3 text-xs text-stone-light">{CALLOUT_NOTE}</p>
        </div>
      )}

      {/* Active season detail */}
      <div className="grid grid-cols-1 gap-8 border-t border-line pt-10 lg:grid-cols-[340px_1fr]">
        <div className="flex min-w-0 justify-center px-10"><CourtPrint traits={active.traits} posGroup={active.pos_group} archetype={active.archetype} size={200} showLegend /></div>
        <div>
          <p className="font-display text-2xl text-ink">{active.season_label}: {active.archetype}</p>
          <p className="mt-1 text-sm text-stone">{teamLabel(active.team)} · {active.pos}{active.age != null ? ` · Age ${active.age}` : ""}</p>
          <div className="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-6">
            <Stat label="PPG" value={fmt1(active.basic.pts)} />
            <Stat label="RPG" value={fmt1(active.basic.trb)} />
            <Stat label="APG" value={fmt1(active.basic.ast)} />
            <Stat label="SPG" value={fmt1(active.basic.stl)} />
            <Stat label="BPG" value={fmt1(active.basic.blk)} />
            <Stat label="Min" value={active.mp != null ? String(active.mp) : "—"} />
          </div>
        </div>
      </div>

      {/* Season-by-season table */}
      <div className="mt-10 border-t border-line pt-10">
        <h2 id="career-table-h" className="section-label mb-4"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Season by season</h2>
        <div className="relative overflow-x-auto" role="region" aria-labelledby="career-table-h" tabIndex={0}>
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Team, playing style, points, rebounds and assists for each season. Scroll sideways for more columns.</caption>
            <thead>
              <tr className="border-b border-line text-left text-stone-light">
                <th scope="col" className="sticky left-0 z-10 bg-arena-bg py-2 pr-4 font-medium">Season</th>
                <th scope="col" className="py-2 pr-4 font-medium">Team</th>
                <th scope="col" className="py-2 pr-4 font-medium">Archetype</th>
                <th scope="col" className="py-2 pr-4 font-medium text-right">PTS</th>
                <th scope="col" className="py-2 pr-4 font-medium text-right">REB</th>
                <th scope="col" className="py-2 pr-4 font-medium text-right">AST</th>
              </tr>
            </thead>
            <tbody>
              {seasons.map((s, i) => (
                <tr key={s.season} className={`border-b border-line/50 ${i === activeIdx ? "bg-arena-panel" : ""}`}>
                  <th scope="row" className={`sticky left-0 z-10 py-2 pr-4 text-left font-normal tabular text-ink-light ${i === activeIdx ? "bg-arena-panel" : "bg-arena-bg"}`}>{s.season_label}</th>
                  <td className="py-2 pr-4 text-stone">{teamLabel(s.team)}</td>
                  <td className="py-2 pr-4 text-stone">{s.archetype}</td>
                  <Num v={s.basic.pts} />
                  <Num v={s.basic.trb} />
                  <Num v={s.basic.ast} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Num({ v }: { v: number | null }) {
  return (
    <td className="py-2 pr-4 text-right tabular text-ink-light">
      {v == null ? <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></> : fmt1(v)}
    </td>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-eyebrow">{label}</p>
      <p className="tabular font-display text-xl text-ink-light">{value === "—" ? <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></> : value}</p>
    </div>
  );
}

/** Same footprint as the loaded page, so nothing jumps when the data arrives. */
function CareerSkeleton() {
  return (
    <div className="mx-auto max-w-[1400px] px-5 py-10 md:px-8" role="status" aria-label="Loading career" data-testid="career-loading">
      <div className="mb-8 flex items-center gap-4">
        <div className="h-[72px] w-[72px] shrink-0 animate-pulse rounded-full bg-arena-panel" />
        <div className="space-y-2"><div className="h-3 w-32 animate-pulse rounded bg-arena-panel" /><div className="h-9 w-64 animate-pulse rounded bg-arena-panel" /><div className="h-4 w-40 animate-pulse rounded bg-arena-panel" /></div>
      </div>
      <div className="mb-10 h-[120px] animate-pulse rounded-xl bg-arena-panel" />
      <div className="h-[260px] animate-pulse rounded-xl bg-arena-panel" />
      <span className="sr-only">Loading career…</span>
    </div>
  );
}
