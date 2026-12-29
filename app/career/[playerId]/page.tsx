"use client";

import TeamLogo from "@/components/TeamLogo";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import ResponsivePhoto from "@/components/ResponsivePhoto";
import PlayingStyleBars from "@/components/PlayingStyleBars";
import ScoringTimeline from "@/components/career/ScoringTimeline";
import { seasonChange, signed, type SeasonChange } from "@/lib/playingStyle";
import StatusPanel from "@/components/StatusPanel";
import { loadCareerView, type CareerView } from "@/lib/dataLoader";
import { careerCallouts, careerDiscovery, CALLOUT_NOTE } from "@/lib/careerCallouts";
import { parseCareerRoute } from "@/lib/routes";
import { resolvePlayerSeason, seasonParam } from "@/lib/playerSeasons";
import { useLoad } from "@/lib/useLoad";
import { baselineFor, buildTimeline, vsBaseline, type TimelineSeason } from "@/lib/careerTimeline";
import { displayArchetype, explainArchetype } from "@/lib/archetypeRules";
import { eligibleSeason, fanArchetype, fanContext } from "@/lib/archetypeFan";
import StatCompareTable, { StatCompareHead } from "@/components/StatCompareTable";
import { ordinal } from "@/lib/playingStyle";
import type { CareerExplain, PlayerSeasonRecord, SeasonAverages, SeasonBenchmarks } from "@/lib/types";
import { fmt1, teamLabel } from "@/lib/format";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";
import { teamColors } from "@/lib/teamColors";
import FitName from "@/components/FitName";
import PlayerViews from "@/components/nav/PlayerViews";
import SearchContext from "@/components/nav/SearchContext";
import { surname } from "@/lib/names";
import { LIVE_SEASON, liveSeasonsOn, loadLiveSeason, throughLabel, type LiveSeasonPayload } from "@/lib/liveSeason";

const BACK = (
  <Link href="/" className="btn btn-secondary min-h-11 px-4 py-2 text-sm">Back to DNA Daily</Link>
);

export default function CareerPage({ params }: { params: Promise<{ playerId: string }> }) {
  const { playerId: rawId } = use(params);
  const route = parseCareerRoute(rawId);
  const playerId = route.kind === "ok" ? route.playerId : null;
  const [state, retry] = useLoad<CareerView>(playerId ? `career-view/${playerId}` : null, () => loadCareerView(playerId!));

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
  if (state.data.records.length === 0) {
    return <StatusPanel tone="notfound" testId="career-notfound" title="No career found" message="There is no career data for this player." actions={BACK} />;
  }
  // Keyed by player: another player's page starts fresh (his own starting season, strip centred on it).
  return <CareerBody key={playerId} playerId={playerId!} view={state.data} />;
}

/** The season to open with: ?season= when it's one of his seasons, else his latest (read once, client-side only). */
function initialIndex(timeline: TimelineSeason[]): number {
  if (typeof window === "undefined") return timeline.length - 1;
  const q = seasonParam(new URLSearchParams(window.location.search).get("season"));
  const { season } = resolvePlayerSeason(timeline.map((t) => t.season), q);
  const i = timeline.findIndex((t) => t.season === season);
  return i >= 0 ? i : timeline.length - 1;
}

function CareerBody({ playerId, view }: { playerId: string; view: CareerView }) {
  const records = view.records;
  // The season in progress (owner, Dec 15, 2026: Phase A): an active player's 2026-27 so far, per game, after his
  // completed seasons, on deployments with current-season data.
  const wantsLive = liveSeasonsOn() && records[records.length - 1].season >= SEASON_MAX - 2;
  const [live, setLive] = useState<LiveSeasonPayload | null>(null);
  // Every season he played: analytics seasons plus the ones under the 250-minute floor (box score only).
  const done = buildTimeline(records, view.basic);
  const seasons: TimelineSeason[] = live
    ? [...done, { season: live.season, season_label: live.season_label, team: live.team, pts: live.basic.basic.pts, rec: null, basic: live.basic, smallSample: false, live: { through: live.dataThrough, g: live.basic.g } }]
    : done;
  const [activeIdx, setActiveIdx] = useState(() => initialIndex(done));
  // A current-season link that opens a completed season instead must say so (owner, Dec 29): either this deployment has
  // no current-season data, or he has no games this season.
  const [askedLive] = useState(() => typeof window !== "undefined" && seasonParam(new URLSearchParams(window.location.search).get("season")) === LIVE_SEASON);
  const [liveMissing, setLiveMissing] = useState(false);
  // "retired": his last season ended before the current one, so "yet" and "latest completed" would be wrong (owner, Dec 29).
  const fellBack = askedLive && (!liveSeasonsOn() || !wantsLive || liveMissing) ? (!wantsLive ? "retired" : liveSeasonsOn() ? "none" : "off") : null;
  useEffect(() => {
    if (!wantsLive) return;
    let on = true;
    const asked = seasonParam(new URLSearchParams(window.location.search).get("season")) === LIVE_SEASON;
    loadLiveSeason(playerId)
      .then((p) => {
        if (!on) return;
        setLive(p);
        if (asked && p) setActiveIdx(done.length);
        else if (asked) { setLiveMissing(true); window.history.replaceState(window.history.state, "", window.location.pathname); }
      })
      .catch(() => { if (on && asked) setLiveMissing(true); });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per player (the component is keyed by player)
  }, []);
  // Arrived from a current-season link for a player with no games this season (app/players/from): say so once.
  const [noCurrent] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("nocurrent"));
  // A ?season he never played: open his latest and drop it from the address (once).
  useEffect(() => {
    const q = seasonParam(new URLSearchParams(window.location.search).get("season"));
    if (q != null && q !== LIVE_SEASON && !seasons.some((t) => t.season === q)) window.history.replaceState(window.history.state, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per player (the component is keyed by player)
  }, []);
  const active = seasons[activeIdx];
  const rec = active.rec;
  // The latest analytics season at or before this one: header portrait/team colours, and the change notes.
  const anchor = rec ?? [...records].reverse().find((r) => r.season < active.season) ?? records[0];
  const recIdx = rec ? records.indexOf(rec) : -1;
  const prevRec = rec && recIdx > 0 ? records[recIdx - 1] : null;
  const callouts = careerCallouts(records);
  const firstName = records[0].player.split(" ")[0];
  const discovery = careerDiscovery(records);
  const change = rec ? seasonChange(records, recIdx) : null;
  const basicBetween = prevRec ? seasons.filter((t) => t.basic && t.season > prevRec.season && t.season < rec!.season) : [];
  const pick = (i: number) => {
    setActiveIdx(i);
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?season=${seasons[i].season}`);
  };
  const team = active.team ?? anchor.team;
  // From the table: pick the season and bring the chart (with the selected season beneath it) into view.
  const pickFromTable = (i: number) => {
    pick(i);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector("[data-ppg-chart]")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };
  // The season the other views open (owner, Dec 17): the selected season; a box-score-only season (no analytics) uses
  // the latest analytics season before it, never silently the player's latest.
  const viewSeason = active.live ? LIVE_SEASON : rec?.season ?? anchor.season;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-7 sm:px-6 md:px-8 md:py-9">
      <header
        className="mb-3 grid grid-cols-[auto_minmax(0,1fr)] items-end overflow-hidden rounded-3xl [@media(max-width:17.5em)]:grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)_auto]"
        style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${teamColors(anchor.team)[0]} 26%, var(--arena-panel)) 0%, var(--arena-panel) 60%)` }}
      >
        <div className="stand-always pl-3 pt-3 sm:pl-5 sm:pt-5">
          <ResponsivePhoto playerId={playerId} name={anchor.player} team={anchor.team} season={anchor.season} mobile={128} desktop={248} shape="wide" priority />
        </div>
        <div className="min-w-0 px-4 py-4 sm:px-6 lg:py-6">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Career Explorer</p>
          <h1 className="name-fit-box masthead font-display mt-3 text-4xl leading-[0.92] text-ink sm:text-6xl xl:text-7xl"><FitName name={anchor.player} /></h1>
          <p className="mt-2 text-sm text-ink-light tabular" data-career-span>
            {seasons[0].season_label} – {seasons[seasons.length - 1].season_label} · {seasons.length} season{seasons.length === 1 ? "" : "s"}
            {/* A career that started before the data did: say where the data starts rather than imply a debut. */}
            {seasons[0].season === SEASON_MIN && <span className="text-stone"> · COURT DNA&rsquo;s data starts in {seasonLabel(SEASON_MIN)}</span>}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-stone tabular" data-career-active-team><TeamLogo abbrev={team} season={active.season} size={16} />{active.season_label} · {team}</p>
        </div>
      </header>
      {/* The same player's other views (replaces the header's profile / current-season buttons). */}
      {fellBack && !noCurrent && (
        <p role="status" className="mb-2 text-sm text-court-orange-bright" data-career-fell-back={fellBack}>
          {fellBack === "retired"
            ? `${anchor.player} has no ${seasonLabel(LIVE_SEASON)} games in COURT DNA. This shows ${done[done.length - 1].season_label}, his most recent season.`
            : `${fellBack === "off" ? `${seasonLabel(LIVE_SEASON)} so far isn\u2019t available here` : `${anchor.player} has no ${seasonLabel(LIVE_SEASON)} games yet`}, so this shows ${done[done.length - 1].season_label}, his latest completed season.`}
        </p>
      )}
      {noCurrent && (
        <p role="status" className="mb-2 text-sm text-court-orange-bright" data-career-no-current>{anchor.player} has no {seasonLabel(SEASON_MAX + 1)} games in COURT DNA, so this is his career instead.</p>
      )}
      <div className="mb-6" data-career-views>
        <PlayerViews playerId={playerId} name={anchor.player} season={viewSeason} latestSeason={records[records.length - 1].season} current="career" live={process.env.NEXT_PUBLIC_LIVE_ENABLED === "1"} />
      </div>
      <SearchContext current={{ id: playerId, season: rec?.season ?? anchor.season }} />

      {/* Scoring timeline: PPG on a shared zero-based axis, with each season's eligible-player average as a marker on its bar. */}
      <section aria-labelledby="ppg-h" className="mb-6 rounded-3xl bg-arena-panel/60 px-3 py-5 sm:px-6" data-ppg-chart>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 id="ppg-h" className="section-label mb-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Scoring timeline <span className="text-stone-light">· points per game</span></h2>
            <p className="text-xs text-stone-light" data-career-subtitle>Select a season to explore the numbers and playing style.</p>
          </div>
          {/* Season stepper: always shows which season is open and steps through all of them. */}
          <div className="flex items-center gap-2" role="group" aria-label="Step through seasons">
            <button type="button" className="btn btn-secondary h-11 w-11 p-0 text-lg disabled:opacity-40" onClick={() => activeIdx > 0 && pick(activeIdx - 1)} disabled={activeIdx === 0} aria-label="Previous season">‹</button>
            {/* A dropdown jumps straight to any season (owner, Dec 17); it stays in step with the bars, arrows and table. */}
            <div className="min-w-0 text-center sm:min-w-[8rem]">
              <select
                aria-label="Choose a season"
                value={activeIdx}
                onChange={(e) => pick(parseInt(e.target.value, 10))}
                className="min-h-11 w-auto min-w-[8.25rem] max-w-full rounded-md border border-line-strong bg-arena-panel px-2.5 py-1.5 text-center font-display text-lg leading-none text-ink tabular outline-none focus:border-court-orange"
                data-career-season-select
              >
                {seasons.map((s, i) => <option key={s.season} value={i}>{s.season_label}{s.live ? " (so far)" : ""}</option>)}
              </select>
              <span className="mt-0.5 block text-[11px] text-stone tabular" aria-live="polite">Season {activeIdx + 1} of {seasons.length}</span>
            </div>
            <button type="button" className="btn btn-secondary h-11 w-11 p-0 text-lg disabled:opacity-40" onClick={() => activeIdx < seasons.length - 1 && pick(activeIdx + 1)} disabled={activeIdx === seasons.length - 1} aria-label="Next season">›</button>
          </div>
        </div>
        <ScoringTimeline seasons={seasons} activeIdx={activeIdx} onPick={pick} playerKey={playerId} benchmarks={view.benchmarks} firstName={firstName} />
      </section>

      <SelectedSeason active={active} rec={rec} prevRec={prevRec} benchmarks={view.benchmarks} explain={view.explain} averages={view.averages} change={change} basicBetween={basicBetween} first={activeIdx === 0} playerId={playerId} live={active.live ? live : null} previous={active.live ? done[done.length - 1] : null} />

      {(callouts.length > 0 || discovery) && (
        <div className="mb-10 border-y border-line py-5" data-career-summary>
          <h2 className="section-label mb-3"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Across his career</h2>
          {/* Discovery first (owner, Dec 28): one change the data supports, with before and after; the style ranks stay
              one tap away. Same calculations as before (careerDiscovery reuses them); nothing is forced. */}
          {discovery && (
            <div className="grid gap-x-10 gap-y-4 rounded-2xl border border-white/10 bg-arena-panel/50 p-4 sm:p-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.5fr)] lg:items-center" data-career-discovery={discovery.kind}>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-court-orange-bright">How his game changed</p>
                <p className="mt-1.5 text-[19px] font-semibold leading-snug text-ink sm:text-2xl lg:text-[1.75rem] lg:leading-tight">{discovery.headline}</p>
                <p className="mt-2 text-[12.5px] leading-snug text-stone" data-career-measure>{discovery.measure}</p>
              </div>
              <div className="min-w-0">
                {discovery.before && discovery.after && (
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-3 sm:gap-6">
                    {[discovery.before, null, discovery.after].map((x, i) => x == null ? (
                      <span key={i} aria-hidden="true" className="pb-3 text-2xl text-stone sm:text-3xl">→</span>
                    ) : (
                      <div key={i} className={`min-w-0 ${i === 2 ? "text-right" : ""}`}>
                        <p className="text-[13px] text-stone-light sm:text-sm">{x.label}<span className="block text-[11.5px] text-stone tabular sm:inline sm:text-[13px]"><span className="hidden sm:inline"> · </span>{x.sub}</span></p>
                        <p className={`mt-1 font-display text-5xl leading-none tabular sm:text-6xl lg:text-7xl ${i === 2 ? "text-court-orange-bright" : "text-[#9fb3d9]"}`}>{x.value}</p>
                        {x.share != null && <div className={`mt-2 h-2 overflow-hidden rounded-full bg-white/10 ${i === 2 ? "flex justify-end" : ""}`}><div className={`h-full rounded-full ${i === 2 ? "bg-court-orange" : "bg-[#9fb3d9]"}`} style={{ width: `${Math.min(100, x.share * 100)}%` }} /></div>}
                      </div>
                    ))}
                  </div>
                )}
                <p className={`text-[12.5px] leading-snug text-stone-light sm:text-[13px] ${discovery.before ? "mt-3" : ""}`}>{discovery.unit}</p>
              </div>
            </div>
          )}
          {callouts.length > 0 && (
            <details className="mt-3 rounded-2xl border border-white/10 bg-arena-bg/30 px-4 py-1 text-sm" data-career-ranks>
              <summary className="disclosure-toggle">Style ranks, first to last season</summary>
              <ul className="mt-2 flex flex-col gap-1.5 text-ink-light">
                {callouts.map((c, i) => <li key={i}>• {c}</li>)}
              </ul>
              <p className="mt-3 text-xs text-stone-light">{CALLOUT_NOTE}</p>
            </details>
          )}
        </div>
      )}

      {/* Season-by-season table */}
      <div className="mt-10 border-t border-line pt-10">
        <h2 id="career-table-h" className="section-label mb-4"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Season by season</h2>
        <div className="relative overflow-x-auto" role="region" aria-labelledby="career-table-h" tabIndex={0}>
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Team, archetype, points, rebounds and assists for each season. Scroll sideways for more columns.</caption>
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
              {seasons.map((s, i) => {
                const b = s.rec?.basic ?? s.basic!.basic;
                return (
                  <tr key={s.season} onClick={() => pickFromTable(i)} className={`cursor-pointer border-b border-line/50 hover:bg-arena-panel/60 ${i === activeIdx ? "bg-arena-panel shadow-[inset_3px_0_0_var(--court-orange-bright)]" : ""}`} aria-current={i === activeIdx ? "true" : undefined} data-career-row={s.season}>
                    <th scope="row" className={`sticky left-0 z-10 py-0 pr-4 text-left font-normal tabular ${i === activeIdx ? "bg-arena-panel font-semibold text-court-orange-bright" : "bg-arena-bg text-ink-light"}`}>
                      {/* A row is one more way to pick the season (owner, Dec 17): the chart, dropdown and details follow. */}
                      <button type="button" onClick={(e) => { e.stopPropagation(); pickFromTable(i); }} className="min-h-10 w-full text-left underline decoration-dotted underline-offset-2 hover:text-ink" aria-label={`Show ${s.season_label} in the timeline`} aria-pressed={i === activeIdx}>{s.season_label}</button>
                    </th>
                    <td className="py-2 pr-4 text-stone">{teamLabel(s.team)}</td>
                    <td className="py-2 pr-4 text-stone">{s.rec ? displayArchetype(s.rec) : s.live ? <span className="text-court-orange-bright" data-career-row-live>In progress · {s.live.g} games</span> : <span className="text-stone/80">— ({s.basic!.g} games, under 250 min)</span>}</td>
                    <Num v={b.pts} />
                    <Num v={b.trb} />
                    <Num v={b.ast} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/**
 * The selected season, built around three things (owner, Phase 2 review): the number (PPG), its context (the season's
 * average PPG of eligible NBA players) and the explanation (why the numbers produce this archetype), then the Playing Style bars.
 */
function SelectedSeason({ active, rec, prevRec, benchmarks, explain, averages, change, basicBetween, first, playerId, live, previous }: {
  active: TimelineSeason;
  rec: PlayerSeasonRecord | null;
  prevRec: PlayerSeasonRecord | null;
  benchmarks: SeasonBenchmarks | null;
  explain: CareerExplain | null;
  averages: SeasonAverages | null;
  change: SeasonChange | null;
  basicBetween: TimelineSeason[];
  first: boolean;
  playerId: string;
  /** The season in progress, when it is the selected season; `previous` is his latest completed season. */
  live: LiveSeasonPayload | null;
  previous: TimelineSeason | null;
}) {
  const base = baselineFor(benchmarks, active.season);
  const pts = active.pts;
  const b = rec?.basic ?? active.basic!.basic;
  const cmp = pts != null && base ? vsBaseline(pts, base.ppg) : null;
  const top = Math.max(pts ?? 0, base?.ppg ?? 0) || 1;
  const ex = rec ? explainArchetype(rec.traits, rec.pos_group, rec.archetype) : null;
  const fan = rec ? fanArchetype(rec, explain, averages) : null;
  const ctx = rec ? fanContext(prevRec, rec, explain) : null;
  return (
    <section aria-labelledby="season-h" className="mb-10 rounded-3xl bg-arena-panel/60 px-4 py-5 sm:px-6 sm:py-6" data-career-season={active.season}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Selected season</p>
          <h2 id="season-h" className="mt-1 font-display text-4xl leading-none text-ink tabular">{active.season_label}</h2>
        </div>
        <p className="flex items-center gap-1.5 text-sm text-stone"><TeamLogo abbrev={active.team} season={active.season} size={16} />{teamLabel(active.team)}{rec ? ` · ${rec.pos}${rec.age != null ? ` · Age ${rec.age}` : ""}` : ` · ${active.basic!.g} games`}</p>
      </div>
      {/* Season Shooting DNA (Phase C): this season's shooting, and how it changed across his career. A box-score-only
          season has no shot locations, so only the career view is offered. */}
      <div className="mt-2 flex flex-wrap gap-x-5" data-career-shooting-links>
        {(rec || active.live) && (
          <Link href={`/shots?player=${playerId}&season=${active.season}#shooting-dna`} className="inline-flex min-h-11 items-center text-sm font-semibold text-court-orange-bright hover:underline" data-career-shooting-dna>
            {active.season_label}{active.live ? " so far" : ""}: Shooting DNA <span aria-hidden="true" className="ml-1">→</span>
          </Link>
        )}
        <Link href={`/shots?player=${playerId}&season=${rec || active.live ? active.season : (previous?.season ?? active.season)}#shooting-evolution`} className="inline-flex min-h-11 items-center text-sm font-semibold text-ink-light hover:text-ink hover:underline" data-career-shooting-evolution>
          Shooting Evolution across his career <span aria-hidden="true" className="ml-1">→</span>
        </Link>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        {/* 1-2. The number and its context. */}
        <div className="min-w-0 rounded-2xl border border-white/10 bg-arena-bg/40 p-4 sm:p-5" data-career-scoring>
          <p className="text-eyebrow text-court-orange-bright">Points per game</p>
          <p className="mt-1 font-display text-6xl leading-none text-ink tabular" data-career-ppg>{fmt1(pts)}</p>
          {base && pts != null && (
            <>
              {/* Player vs eligible-player average (arithmetic mean of that season's eligible players' PPG), then the
                  difference between the two numbers shown. */}
              <div className="mt-4 space-y-2" data-career-vs-bars>
                <div className="grid grid-cols-[minmax(5.5rem,auto)_minmax(0,1fr)_auto] items-center gap-2 text-xs">
                  <span className="truncate text-ink-light">{rec ? surname(rec.player) : "He"}</span>
                  <span aria-hidden="true" className="h-2.5 rounded-full bg-arena-panel-strong"><span className="block h-full rounded-full bg-court-orange-bright" style={{ width: `${(pts / top) * 100}%` }} /></span>
                  <span className="text-right tabular text-ink" data-career-vs-player>{fmt1(pts)}</span>
                </div>
                <div className="grid grid-cols-[minmax(5.5rem,auto)_minmax(0,1fr)_auto] items-center gap-2 text-xs">
                  <span className="truncate text-stone-light">Eligible avg.<span className="sr-only"> (eligible-player average)</span></span>
                  <span aria-hidden="true" className="h-2.5 rounded-full bg-arena-panel-strong"><span className="block h-full rounded-full bg-[#f2d7a6]/80" style={{ width: `${(base.ppg / top) * 100}%` }} /></span>
                  <span className="text-right tabular text-ink-light" data-career-vs-avg>{fmt1(base.ppg)}</span>
                </div>
              </div>
              {cmp && (
                <p className="mt-2 text-sm leading-snug text-ink-light" data-career-vs-baseline>
                  Difference: <span className={`font-semibold ${cmp.diff > 0 ? "text-court-orange-bright" : "text-ink"}`}>{cmp.diff === 0 ? "level with the average" : `${Math.abs(cmp.diff).toFixed(1)} points per game ${cmp.diff > 0 ? "above" : "below"} average`}</span>
                </p>
              )}
            </>
          )}
          {base && <p className="mt-2 text-[11px] leading-snug text-stone" data-career-baseline-rule>Eligible-player average: the mean PPG of the {base.n} players with at least 500 minutes and 20 games in {active.season_label}.</p>}
          <dl className="mt-4 grid grid-cols-5 gap-2 border-t border-white/5 pt-3 text-center [@media(max-width:24rem)]:grid-cols-3">
            <Stat label="RPG" value={fmt1(b.trb)} />
            <Stat label="APG" value={fmt1(b.ast)} />
            <Stat label="SPG" value={fmt1(b.stl)} />
            <Stat label="BPG" value={fmt1(b.blk)} />
            {rec ? <Stat label="Min" value={rec.mp != null ? String(rec.mp) : "—"} /> : <Stat label="MPG" value={fmt1(active.basic!.mpg)} />}
          </dl>
        </div>

        {/* 3. The explanation: the archetype and the rule that produced it. */}
        {live ? (
          <InProgress live={live} previous={previous} playerId={playerId} />
        ) : rec && ex ? (
          <div className="min-w-0 rounded-2xl border border-court-orange/35 bg-court-orange/[0.06] p-4 sm:p-5" data-career-archetype={rec.archetype}>
            {/* Owner, Dec 10: the role at a glance. Name, one sentence, at most two standout statistics (top 15 by
                absolute rank among eligible players; none if none qualifies), a one-line role note. Every measurement,
                average, rank, the rule and the role-change detail live in "How this was decided". */}
            <p className="text-eyebrow text-court-orange-bright">Archetype</p>
            <p className="masthead mt-1 font-display text-3xl leading-none text-ink sm:text-4xl" data-career-archetype-name>{displayArchetype(rec)}</p>
            <p className="mt-3 text-[15px] leading-snug text-ink" data-career-archetype-why>{fan!.lead}</p>
            {fan!.evidence.length > 0 && (
              <ul className="mt-3 space-y-2" data-career-archetype-evidence>
                {fan!.evidence.map((e) => (
                  <li key={e.key} className="text-sm leading-snug tabular" data-fan-evidence={e.key} data-fan-evidence-pergame={e.perGame ? "true" : undefined}>
                    <span className="text-ink-light">{e.name}</span> <span className="font-semibold text-ink">{e.value}</span>
                    <span className="sr-only">, </span>
                    <span className="block text-[13px] font-semibold text-court-orange-bright" data-fan-evidence-rank>{e.rank}</span>
                  </li>
                ))}
              </ul>
            )}
            {/* Tier 2 (no top-15 standout): up to two tendencies beside the eligible-player average, same markup. */}
            {fan!.observations.length > 0 && (
              <ul className="mt-3 space-y-2" data-career-archetype-observations>
                {fan!.observations.map((o) => (
                  <li key={o.key} className="text-sm leading-snug tabular" data-fan-observation={o.key}>
                    <span className="text-ink-light">{o.name}</span> <span className="font-semibold text-ink">{o.value}</span>
                    <span className="sr-only">, </span>
                    <span className="block text-[13px] font-semibold text-court-orange-bright" data-fan-observation-avg>{o.avg}</span>
                  </li>
                ))}
              </ul>
            )}
            {fan!.balanced && <p className="mt-2 text-sm text-ink-light" data-career-archetype-near>Closest specialist role: {fan!.balanced.closest}.</p>}
            {ctx && <p className="mt-3 text-sm text-stone-light" data-career-archetype-context={ctx.same ? "same" : "changed"}>{ctx.short}</p>}
            <details className="group mt-3 border-t border-white/10 pt-2" data-archetype-details>
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-ink-light hover:text-white [&::-webkit-details-marker]:hidden">
                <span aria-hidden="true" className="text-court-orange-bright transition-transform group-open:rotate-90">›</span>How this was decided
              </summary>
              <div className="pb-1 text-xs leading-relaxed text-stone-light">
                <p>Ratings compare players from the same season. Higher ratings mean more of the measured activity, not necessarily better overall performance.</p>
                <ul className="mt-2 divide-y divide-white/5 rounded-lg border border-white/10" data-archetype-rule>
                  {fan!.details.map((d) => (
                    <li key={d.label} className="flex flex-wrap items-baseline justify-between gap-x-3 px-2.5 py-1.5 tabular">
                      <span className="text-ink-light">{d.label}</span>
                      <span><span className="font-semibold text-ink">{ordinal(Math.round(d.value))}</span> <span className="text-stone">· needs {d.need.replace(" or higher", "+")}</span>{d.met ? <span className="text-court-orange-bright"> ✓</span> : null}</span>
                    </li>
                  ))}
                </ul>
                {/* The full measurements behind each condition: his value, the eligible-player average, his rank. */}
                {fan!.reasons.some((r) => r.measures.length) && (
                  <div className="mt-3" data-archetype-measures>
                    {fan!.rankNote && <p data-fan-rank-note>{fan!.rankNote}</p>}
                    <StatCompareHead className="mt-2" />
                    <ul className="mt-1 flex flex-col gap-2" data-career-archetype-rows>
                      {fan!.reasons.map((r) => (
                        <li key={r.dim} data-fan-reason={r.dim}>
                          <p className="font-medium text-ink-light" data-fan-label>{r.label}</p>
                          <StatCompareTable rows={r.measures} />
                          {r.context && <p className="mt-0.5 text-stone tabular" data-fan-context>{r.context}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {ctx && !ctx.same && <p className="mt-3" data-archetype-change>{ctx.text}</p>}
                <p className="mt-2"><Link href="/methodology#archetypes" className="underline decoration-dotted underline-offset-2 hover:text-ink">How ratings and archetypes are calculated</Link></p>
              </div>
            </details>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-arena-bg/40 p-4 sm:p-5" data-career-archetype="none">
            <p className="text-eyebrow">Archetype</p>
            <p className="mt-2 text-[15px] leading-snug text-ink-light">No archetype for this season. He played {active.basic!.g} games (about {Math.round(active.basic!.g * (active.basic!.mpg ?? 0))} minutes), under the 250 minutes COURT DNA needs for Playing Style, archetypes and similarity, so only his box score is shown.</p>
          </div>
        )}
      </div>

      {rec && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="order-2 lg:order-1">
            <SeasonChangeNote change={change} first={first || !prevRec} dataStart={rec.season === SEASON_MIN} basicBetween={basicBetween} />
          </div>
          <div className="order-1 min-w-0 lg:order-2">
            <h3 className="masthead font-display text-2xl leading-none text-ink">Playing style that season</h3>
            <div className="mt-2"><PlayingStyleBars traits={rec.traits} seasonLabel={rec.season_label} smallSample={rec.small_sample} inlineMeans={false} testId="career-style" stats={explain?.[String(rec.season)] ?? null} averages={averages?.[String(rec.season)] ?? null} eligible={eligibleSeason(rec)} numbers /></div>
            <Link href={`/player/${playerId}/${rec.season}`} className="link-accent mt-2 inline-flex min-h-11 items-center text-sm">Open his {rec.season_label} profile <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>
          </div>
        </div>
      )}
    </section>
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
function SeasonChangeNote({ change, first, dataStart, basicBetween }: { change: SeasonChange | null; first: boolean; dataStart: boolean; basicBetween: TimelineSeason[] }) {
  if (first || !change) {
    return <p className="mt-4 border-t border-white/5 pt-3 text-xs text-stone-light" data-career-change="first">{dataStart ? "His first season in COURT DNA\u2019s data, which begins in 1996-97." : "His first season in COURT DNA\u2019s data."}</p>;
  }
  return (
    <div className="mt-4 border-t border-white/5 pt-3" data-career-change>
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone">Since {change.fromLabel}{change.gap ? (basicBetween.length ? ` (his previous full season; ${basicBetween.map((t) => t.season_label).join(", ")} had too few minutes)` : " (his previous season on record)") : ""}</p>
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

/**
 * The season in progress (owner, Dec 15, 2026: Phase A), in the archetype panel's place: per-game numbers so far, the
 * change from his latest completed season (per game only), and why Playing Style and the archetype wait.
 */
function InProgress({ live, previous, playerId }: { live: LiveSeasonPayload; previous: TimelineSeason | null; playerId: string }) {
  const b = live.basic.basic;
  const prevPts = previous?.pts ?? null;
  const diff = b.pts != null && prevPts != null ? Math.round((b.pts - prevPts) * 10) / 10 : null;
  const pct = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`);
  return (
    <div className="min-w-0 rounded-2xl border border-dashed border-court-orange/60 bg-court-orange/[0.05] p-4 sm:p-5" data-career-live>
      <p className="flex flex-wrap items-center gap-2">
        <span className="text-eyebrow text-court-orange-bright">Season in progress</span>
        <span className="text-xs text-stone tabular" data-career-live-through>{live.basic.g} game{live.basic.g === 1 ? "" : "s"} through {throughLabel(live.dataThrough)}</span>
      </p>
      <p className="mt-2 text-[15px] leading-snug text-ink" data-career-live-change>
        {diff == null || !previous
          ? `${b.pts != null ? b.pts.toFixed(1) : "—"} points per game so far.`
          : diff === 0
            ? `So far, level with his ${previous.season_label} scoring: ${b.pts!.toFixed(1)} points per game.`
            : `So far, ${Math.abs(diff).toFixed(1)} ${diff > 0 ? "more" : "fewer"} points per game than in ${previous.season_label} (${b.pts!.toFixed(1)} vs ${prevPts!.toFixed(1)}).`}
      </p>
      <dl className="mt-3 grid grid-cols-4 gap-2 text-center [@media(max-width:24rem)]:grid-cols-2">
        <Stat label="FG%" value={pct(b.fg_percent)} />
        <Stat label="3P%" value={pct(b.x3p_percent)} />
        <Stat label="FT%" value={pct(b.ft_percent)} />
        <Stat label="TS%" value={pct(live.ts)} />
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-stone-light" data-career-live-gate>
        Per-game averages only: totals so far aren&rsquo;t compared with completed seasons. Playing Style, the archetype and the Player Map need the season&rsquo;s comparison group: they open once {live.gate} players reach 500 minutes and 20 games ({live.qualified} so far).
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`/shots?player=${playerId}&season=${live.season}`} className="btn btn-primary min-h-11 px-4 text-sm" data-career-live-shots>{live.season_label} Shot Profile <span aria-hidden="true" className="ml-1">→</span></Link>
        <Link href={`/players/${live.nbaId}/current`} className="btn btn-secondary min-h-11 px-4 text-sm" data-career-live-games>This season&rsquo;s games <span aria-hidden="true" className="ml-1">→</span></Link>
      </div>
    </div>
  );
}
