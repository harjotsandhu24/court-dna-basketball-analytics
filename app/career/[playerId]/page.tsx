"use client";

import TeamLogo from "@/components/TeamLogo";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import ResponsivePhoto from "@/components/ResponsivePhoto";
import PlayingStyleBars from "@/components/PlayingStyleBars";
import { ppgScale, seasonChange, seasonSummary, signed, type SeasonChange } from "@/lib/playingStyle";
import StatusPanel from "@/components/StatusPanel";
import { loadCareer } from "@/lib/dataLoader";
import { careerCallouts, CALLOUT_NOTE, plainCareerNote } from "@/lib/careerCallouts";
import { parseCareerRoute } from "@/lib/routes";
import { resolvePlayerSeason, seasonParam } from "@/lib/playerSeasons";
import { useLoad } from "@/lib/useLoad";
import type { PlayerSeasonRecord } from "@/lib/types";
import { fmt1, teamLabel } from "@/lib/format";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";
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
  const scale = ppgScale(seasons.map((x) => x.basic.pts));
  const change = seasonChange(seasons, activeIdx);
  const firstName = seasons[0].player.split(" ")[0];
  const pick = (i: number) => {
    setChoice({ id: playerId!, season: seasons[i].season });
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?season=${seasons[i].season}`);
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-7 sm:px-6 md:px-8 md:py-9">
      <header
        className="mb-6 grid grid-cols-[auto_minmax(0,1fr)] items-end overflow-hidden rounded-3xl [@media(max-width:17.5em)]:grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)_auto]"
        style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${teamColors(active.team)[0]} 26%, var(--arena-panel)) 0%, var(--arena-panel) 60%)` }}
      >
        <div className="stand-always pl-3 pt-3 sm:pl-5 sm:pt-5">
          <ResponsivePhoto playerId={playerId!} name={active.player} team={active.team} season={active.season} mobile={128} desktop={248} shape="wide" priority />
        </div>
        <div className="min-w-0 px-4 py-4 sm:px-6 lg:py-6">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Career Explorer</p>
          <h1 className="name-fit-box masthead font-display mt-3 text-4xl leading-[0.92] text-ink sm:text-6xl xl:text-7xl"><FitName name={active.player} /></h1>
          <p className="mt-2 text-sm text-ink-light tabular" data-career-span>
            {seasons[0].season_label} – {seasons[seasons.length - 1].season_label} · {seasons.length} season{seasons.length === 1 ? "" : "s"}
            {/* A career that started before the data did: say where the data starts rather than imply a debut. */}
            {seasons[0].season === SEASON_MIN && <span className="text-stone"> · COURT DNA&rsquo;s data starts in {seasonLabel(SEASON_MIN)}</span>}
          </p>
          {/* The photo shows the selected season: its team badge sits beside that season (no logo behind the photo on phones). */}
          <p className="mt-1 flex items-center gap-1.5 text-sm text-stone tabular" data-career-active-team><TeamLogo abbrev={active.team} season={active.season} size={16} />{active.season_label} · {active.team}</p>
        </div>
        <div className="col-span-2 flex flex-wrap gap-2 px-4 pb-4 [@media(max-width:17.5em)]:col-span-1 sm:px-6 lg:col-span-1 lg:pb-6 lg:pr-8">
          {seasons[seasons.length - 1].season === SEASON_MAX && process.env.NEXT_PUBLIC_LIVE_ENABLED === "1" && (
            <a href={`/players/from/${playerId}`} className="btn btn-secondary min-h-11 px-4 py-2 text-sm">{seasonLabel(SEASON_MAX + 1)} so far →</a>
          )}
          <Link href={`/player/${playerId}/${active.season}`} className="btn btn-secondary min-h-11 px-4 py-2 text-sm">
            View {active.season_label} Player Profile →
          </Link>
        </div>
      </header>

      {/* Scoring timeline: points per game on one shared, zero-based scale with labelled gridlines (Phase 2: the bars
          had exact values but no scale, so a fan couldn't tell how high 26.6 is). Click, tap or arrow keys pick a season. */}
      <section aria-labelledby="ppg-h" className="mb-6 rounded-3xl bg-arena-panel/60 px-3 py-5 sm:px-6" data-ppg-chart data-ppg-max={scale.max}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 id="ppg-h" className="section-label mb-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Scoring timeline <span className="text-stone-light">· points per game</span></h2>
            <p className="text-xs text-stone-light">{firstName}&rsquo;s points per game each season. Pick a season to see how he played.</p>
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
        <div className="mt-4 flex">
          {/* The axis stays put while a long career scrolls sideways. */}
          <div className="flex shrink-0 items-start" aria-hidden="true">
            <span className="hidden self-center pr-2 text-[11px] font-medium text-stone [writing-mode:vertical-rl] rotate-180 sm:block" style={{ marginBottom: "2.75rem" }}>Points per game (PPG)</span>
            <div className="relative w-7 pt-6" data-ppg-axis>
              <div className="relative h-36 sm:h-44">
                {scale.ticks.map((t) => (
                  <span key={t} className="absolute right-1.5 translate-y-1/2 text-[11px] leading-none text-stone tabular" style={{ bottom: `${(t / scale.max) * 100}%` }} data-ppg-tick={t}>{t}</span>
                ))}
              </div>
              <span className="absolute left-0 top-0 text-[10px] font-semibold uppercase tracking-wide text-stone sm:hidden">PPG</span>
            </div>
          </div>
          <div
            ref={trackEdges}
            onScroll={(e) => trackEdges(e.currentTarget)}
            className={`relative min-w-0 flex-1 overflow-x-auto pb-2 ${edges.start && edges.end ? "edge-fade-both" : edges.start ? "edge-fade-start" : edges.end ? "edge-fade" : ""}`}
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
            <div className="relative flex min-w-full gap-1 pt-6" style={{ width: "max-content" }}>
              {/* Gridlines on the same scale as the axis. */}
              <div className="pointer-events-none absolute inset-x-0 top-6 h-36 sm:h-44" aria-hidden="true">
                {scale.ticks.map((t) => (
                  <span key={t} className={`absolute inset-x-0 border-t ${t === 0 ? "border-white/25" : "border-white/[0.07]"}`} style={{ bottom: `${(t / scale.max) * 100}%` }} />
                ))}
              </div>
              {seasons.map((s, i) => {
                const pts = s.basic.pts;
                const h = pts != null ? (pts / scale.max) * 100 : 0;
                const on = i === activeIdx;
                return (
                  <button
                    key={s.season}
                    type="button"
                    onClick={() => pick(i)}
                    aria-pressed={on}
                    tabIndex={on ? 0 : -1}
                    // Keep the chosen season in view on narrow screens (horizontal scroll only, never the page).
                    ref={on ? (el) => { const sc = el?.closest(".overflow-x-auto") as HTMLElement | null; if (el && sc) sc.scrollLeft = el.offsetLeft - sc.clientWidth / 2 + el.clientWidth / 2; } : undefined}
                    aria-label={`${s.season_label}, ${teamLabel(s.team)}: ${pts != null ? fmt1(pts) : "unknown"} points per game${s.small_sample ? " (small sample)" : ""}`}
                    className={`group flex w-[3.5rem] flex-1 flex-col items-center border-b-2 pb-1.5 sm:min-w-[3.25rem] sm:w-auto ${on ? "border-court-orange-bright" : "border-transparent"}`}
                    data-ppg-bar={s.season}
                    data-ppg-value={pts ?? ""}
                  >
                    <span aria-hidden="true" className="relative block h-36 w-full sm:h-44">
                      {pts != null && (
                        <>
                          <span
                            className={`absolute bottom-0 left-1/2 w-[70%] max-w-11 -translate-x-1/2 rounded-t-[3px] transition-[height,background-color] duration-200 ${on ? "bg-court-orange-bright" : "bg-[#55658f] group-hover:bg-[#6a7aa6]"} ${s.small_sample ? "opacity-60" : ""}`}
                            style={{ height: `${h}%` }}
                            data-ppg-fill
                          />
                          <span className={`absolute left-1/2 -translate-x-1/2 font-display text-[13px] leading-none tabular sm:text-sm ${on ? "text-court-orange-bright" : "text-ink-light"}`} style={{ bottom: `calc(${h}% + 5px)` }}>{fmt1(pts)}</span>
                        </>
                      )}
                      {pts == null && <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-xs text-stone">—</span>}
                    </span>
                    <span aria-hidden="true" className={`mt-1.5 whitespace-nowrap text-[11px] tabular sm:text-xs ${on ? "font-semibold text-ink" : "text-stone"}`}>
                      {s.season_label}
                      {s.small_sample ? <span className="ml-0.5 text-[10px] opacity-70">·s</span> : null}
                    </span>
                    <span aria-hidden="true" className="text-[10px] uppercase tracking-wide text-stone">{s.team ?? ""}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {seasons.some((s) => s.small_sample) && <p className="mt-1 text-xs text-stone-light">&ldquo;·s&rdquo; and a lighter bar mean fewer than 500 minutes that season.</p>}
      </section>

      {/* The selected season: its numbers, a summary, what changed from his previous season, and how he played (the
          Playing Style bars). Replaces the row of small radar shapes and the separate large one. */}
      <section aria-labelledby="season-h" className="mb-10 grid gap-6 rounded-3xl bg-arena-panel/60 px-4 py-5 sm:px-6 sm:py-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8" data-career-season={active.season}>
        <div className="min-w-0 lg:border-r lg:border-white/5 lg:pr-8">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Selected season</p>
          <h2 id="season-h" className="mt-1 font-display text-4xl leading-none text-ink tabular">{active.season_label}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-stone"><TeamLogo abbrev={active.team} season={active.season} size={16} />{teamLabel(active.team)} · {active.pos}{active.age != null ? ` · Age ${active.age}` : ""}</p>
          <div className="mt-4 flex items-end gap-5">
            <div>
              <p className="text-eyebrow text-court-orange-bright">Points per game</p>
              <p className="font-display text-5xl leading-none text-ink tabular" data-career-ppg>{fmt1(active.basic.pts)}</p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-5 gap-2 text-center lg:grid-cols-3 lg:text-left xl:grid-cols-5 xl:text-center">
            <Stat label="RPG" value={fmt1(active.basic.trb)} />
            <Stat label="APG" value={fmt1(active.basic.ast)} />
            <Stat label="SPG" value={fmt1(active.basic.stl)} />
            <Stat label="BPG" value={fmt1(active.basic.blk)} />
            <Stat label="Min" value={active.mp != null ? String(active.mp) : "—"} />
          </dl>
          <p className="mt-4 text-sm text-ink-light" data-career-summary>{seasonSummary(active)}</p>
          <SeasonChangeNote change={change} first={activeIdx === 0} dataStart={active.season === SEASON_MIN} />
        </div>
        <div className="min-w-0">
          <h3 className="masthead font-display text-2xl leading-none text-ink">Playing style that season</h3>
          <div className="mt-2"><PlayingStyleBars traits={active.traits} seasonLabel={active.season_label} smallSample={active.small_sample} inlineMeans={false} testId="career-style" /></div>
          <Link href={`/player/${playerId}/${active.season}`} className="link-accent mt-2 inline-flex min-h-11 items-center text-sm">Open his {active.season_label} profile <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>
        </div>
      </section>

      {(callouts.length > 0 || plainNote) && (
        <div className="mb-10 border-y border-line py-5">
          <h2 className="section-label mb-3"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Across his career</h2>
          {plainNote && <p className="mb-3 max-w-2xl text-[15px] text-ink" data-career-note>{plainNote}</p>}
          {callouts.length > 0 && <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-stone">Style ranks, first to last season</p>}
          <ul className="flex flex-col gap-1.5 text-sm text-ink-light">
            {callouts.map((c, i) => <li key={i}>• {c}</li>)}
          </ul>
          <p className="mt-3 text-xs text-stone-light">{CALLOUT_NOTE}</p>
        </div>
      )}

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
      <dt className="text-eyebrow">{label}</dt>
      <dd className="tabular font-display text-xl text-ink-light">{value === "—" ? <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></> : value}</dd>
    </div>
  );
}

/** What changed from his previous season on record: only differences in the stored numbers. */
function SeasonChangeNote({ change, first, dataStart }: { change: SeasonChange | null; first: boolean; dataStart: boolean }) {
  if (first || !change) {
    return <p className="mt-4 border-t border-white/5 pt-3 text-xs text-stone-light" data-career-change="first">{dataStart ? "His first season in COURT DNA\u2019s data, which begins in 1996-97." : "His first season in COURT DNA\u2019s data."}</p>;
  }
  return (
    <div className="mt-4 border-t border-white/5 pt-3" data-career-change>
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone">Since {change.fromLabel}{change.gap ? " (his previous season on record)" : ""}</p>
      <ul className="mt-1.5 space-y-1 text-sm text-ink-light">
        {change.ppg && <li>Points per game {fmt1(change.ppg.from)} → {fmt1(change.ppg.to)} <span className="text-stone">({signed(change.ppg.to - change.ppg.from)})</span></li>}
        {change.team && <li>Team {change.team.from} → {change.team.to}</li>}
        {change.moves.map((m) => <li key={m.label}>{m.label} {m.from} → {m.to} <span className="text-stone">percentile</span></li>)}
        {!change.moves.length && <li className="text-stone">No Playing Style value moved 15 or more points.</li>}
      </ul>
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
