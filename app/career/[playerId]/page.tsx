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
import { careerCallouts, CALLOUT_NOTE, plainCareerNote } from "@/lib/careerCallouts";
import { parseCareerRoute } from "@/lib/routes";
import { resolvePlayerSeason, seasonParam } from "@/lib/playerSeasons";
import { useLoad } from "@/lib/useLoad";
import { archetypeContext, baselineFor, buildTimeline, vsBaseline, type TimelineSeason } from "@/lib/careerTimeline";
import { explainArchetype } from "@/lib/archetypeRules";
import type { PlayerSeasonRecord, SeasonBenchmarks } from "@/lib/types";
import { fmt1, teamLabel } from "@/lib/format";
import { SEASON_MAX, SEASON_MIN, seasonLabel, type TraitDimension } from "@/lib/config";
import { teamColors } from "@/lib/teamColors";
import FitName from "@/components/FitName";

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
  // Every season he played: analytics seasons plus the ones under the 250-minute floor (box score only).
  const seasons = buildTimeline(records, view.basic);
  const [activeIdx, setActiveIdx] = useState(() => initialIndex(seasons));
  // A ?season he never played: open his latest and drop it from the address (once).
  useEffect(() => {
    const q = seasonParam(new URLSearchParams(window.location.search).get("season"));
    if (q != null && !seasons.some((t) => t.season === q)) window.history.replaceState(window.history.state, "", window.location.pathname);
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
  const plainNote = plainCareerNote(records, firstName);
  const change = rec ? seasonChange(records, recIdx) : null;
  const basicBetween = prevRec ? seasons.filter((t) => t.basic && t.season > prevRec.season && t.season < rec!.season) : [];
  const pick = (i: number) => {
    setActiveIdx(i);
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?season=${seasons[i].season}`);
  };
  const team = active.team ?? anchor.team;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-7 sm:px-6 md:px-8 md:py-9">
      <header
        className="mb-6 grid grid-cols-[auto_minmax(0,1fr)] items-end overflow-hidden rounded-3xl [@media(max-width:17.5em)]:grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)_auto]"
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
        <div className="col-span-2 flex flex-wrap gap-2 px-4 pb-4 [@media(max-width:17.5em)]:col-span-1 sm:px-6 lg:col-span-1 lg:pb-6 lg:pr-8">
          {records[records.length - 1].season === SEASON_MAX && process.env.NEXT_PUBLIC_LIVE_ENABLED === "1" && (
            <a href={`/players/from/${playerId}`} className="btn btn-secondary min-h-11 px-4 py-2 text-sm">{seasonLabel(SEASON_MAX + 1)} so far →</a>
          )}
          {rec && (
            <Link href={`/player/${playerId}/${rec.season}`} className="btn btn-secondary min-h-11 px-4 py-2 text-sm">
              View {rec.season_label} Player Profile →
            </Link>
          )}
        </div>
      </header>

      {/* Scoring timeline: PPG on a shared zero-based axis, with each season's eligible-player median as a marker on its bar. */}
      <section aria-labelledby="ppg-h" className="mb-6 rounded-3xl bg-arena-panel/60 px-3 py-5 sm:px-6" data-ppg-chart>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 id="ppg-h" className="section-label mb-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Scoring timeline <span className="text-stone-light">· points per game</span></h2>
            <p className="text-xs text-stone-light">{firstName}&rsquo;s points per game each season, against the median of eligible NBA players that season. Pick a season to see how he played.</p>
          </div>
          {/* Season stepper: always shows which season is open and steps through all of them. */}
          <div className="flex items-center gap-2" role="group" aria-label="Step through seasons">
            <button type="button" className="btn btn-secondary h-11 w-11 p-0 text-lg disabled:opacity-40" onClick={() => activeIdx > 0 && pick(activeIdx - 1)} disabled={activeIdx === 0} aria-label="Previous season">‹</button>
            <p className="min-w-0 text-center sm:min-w-[7.5rem]" aria-live="polite">
              <span className="block font-display text-xl leading-none text-ink tabular">{active.season_label}</span>
              <span className="text-[11px] text-stone tabular">Season {activeIdx + 1} of {seasons.length}</span>
            </p>
            <button type="button" className="btn btn-secondary h-11 w-11 p-0 text-lg disabled:opacity-40" onClick={() => activeIdx < seasons.length - 1 && pick(activeIdx + 1)} disabled={activeIdx === seasons.length - 1} aria-label="Next season">›</button>
          </div>
        </div>
        <ScoringTimeline seasons={seasons} activeIdx={activeIdx} onPick={pick} playerKey={playerId} benchmarks={view.benchmarks} firstName={firstName} />
      </section>

      <SelectedSeason active={active} rec={rec} prevRec={prevRec} benchmarks={view.benchmarks} change={change} basicBetween={basicBetween} first={activeIdx === 0} playerId={playerId} />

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
                  <tr key={s.season} className={`border-b border-line/50 ${i === activeIdx ? "bg-arena-panel" : ""}`}>
                    <th scope="row" className={`sticky left-0 z-10 py-2 pr-4 text-left font-normal tabular text-ink-light ${i === activeIdx ? "bg-arena-panel" : "bg-arena-bg"}`}>{s.season_label}</th>
                    <td className="py-2 pr-4 text-stone">{teamLabel(s.team)}</td>
                    <td className="py-2 pr-4 text-stone">{s.rec ? s.rec.archetype : <span className="text-stone/80">— ({s.basic!.g} games, under 250 min)</span>}</td>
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

/** A real season statistic behind each Playing Style dimension (from the stored record), shown beside the rule evidence. */
function boxStat(rec: PlayerSeasonRecord, dim: TraitDimension): string | null {
  const b = rec.basic;
  const pct = (v: number | null | undefined) => (v == null ? null : `${Math.round(v * 100)}%`);
  switch (dim) {
    case "Scoring": return b.pts != null ? `${fmt1(b.pts)} PPG` : null;
    case "Efficiency": return b.fg_percent != null ? `${(b.fg_percent * 100).toFixed(1)}% FG` : null;
    case "Playmaking": return b.ast != null ? `${fmt1(b.ast)} APG` : null;
    case "Rebounding": return b.trb != null ? `${fmt1(b.trb)} RPG` : null;
    case "Defensive Activity": return b.stl != null && b.blk != null ? `${fmt1(b.stl)} SPG, ${fmt1(b.blk)} BPG` : null;
    case "Rim Pressure": { const v = pct(rec.shot_dna?.percent_fga_from_x0_3_range); return v ? `${v} of shots at the rim` : null; }
    case "Perimeter Profile": { const v = pct(rec.shot_dna?.percent_fga_from_x3p_range); return v ? `${v} of shots from three` : null; }
  }
}

/**
 * The selected season, built around three things (owner, Phase 2 review): the number (PPG), its context (the season's
 * median PPG of eligible NBA players) and the explanation (why the numbers produce this archetype), then the Playing Style bars.
 */
function SelectedSeason({ active, rec, prevRec, benchmarks, change, basicBetween, first, playerId }: {
  active: TimelineSeason;
  rec: PlayerSeasonRecord | null;
  prevRec: PlayerSeasonRecord | null;
  benchmarks: SeasonBenchmarks | null;
  change: SeasonChange | null;
  basicBetween: TimelineSeason[];
  first: boolean;
  playerId: string;
}) {
  const base = baselineFor(benchmarks, active.season);
  const pts = active.pts;
  const b = rec?.basic ?? active.basic!.basic;
  const cmp = pts != null && base ? vsBaseline(pts, base.ppg) : null;
  const top = Math.max(pts ?? 0, base?.ppg ?? 0) || 1;
  const ex = rec ? explainArchetype(rec.traits, rec.pos_group, rec.archetype) : null;
  const ctx = rec ? archetypeContext(prevRec, rec) : null;
  return (
    <section aria-labelledby="season-h" className="mb-10 rounded-3xl bg-arena-panel/60 px-4 py-5 sm:px-6 sm:py-6" data-career-season={active.season}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Selected season</p>
          <h2 id="season-h" className="mt-1 font-display text-4xl leading-none text-ink tabular">{active.season_label}</h2>
        </div>
        <p className="flex items-center gap-1.5 text-sm text-stone"><TeamLogo abbrev={active.team} season={active.season} size={16} />{teamLabel(active.team)}{rec ? ` · ${rec.pos}${rec.age != null ? ` · Age ${rec.age}` : ""}` : ` · ${active.basic!.g} games`}</p>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        {/* 1-2. The number and its context. */}
        <div className="min-w-0 rounded-2xl border border-white/10 bg-arena-bg/40 p-4 sm:p-5" data-career-scoring>
          <p className="text-eyebrow text-court-orange-bright">Points per game</p>
          <div className="mt-1 flex flex-wrap items-end gap-x-5 gap-y-2">
            <p className="font-display text-6xl leading-none text-ink tabular" data-career-ppg>{fmt1(pts)}</p>
            {cmp && base && pts != null && (
              <p className="min-w-0 pb-1 text-sm leading-snug text-ink-light" data-career-vs-baseline>
                <span className="sr-only">{fmt1(pts)} PPG, </span>
                <span className={`font-semibold ${cmp.diff > 0 ? "text-court-orange-bright" : "text-ink"}`}>{cmp.diff === 0 ? "Level with" : `${Math.abs(cmp.diff).toFixed(1)} ${cmp.diff > 0 ? "above" : "below"}`}</span> the eligible-player median ({fmt1(base.ppg)} PPG)
              </p>
            )}
          </div>
          {base && pts != null && (
            <div className="mt-4 space-y-2" aria-hidden="true" data-career-vs-bars>
              <div className="grid grid-cols-[minmax(3.5rem,auto)_minmax(0,1fr)_auto] items-center gap-2 text-xs">
                <span className="truncate text-ink-light">{rec ? rec.player.split(" ").slice(-1)[0] : "He"}</span>
                <span className="h-2.5 rounded-full bg-arena-panel-strong"><span className="block h-full rounded-full bg-court-orange-bright" style={{ width: `${(pts / top) * 100}%` }} /></span>
                <span className="text-right tabular text-ink">{fmt1(pts)}</span>
              </div>
              <div className="grid grid-cols-[minmax(3.5rem,auto)_minmax(0,1fr)_auto] items-center gap-2 text-xs">
                <span className="truncate text-stone-light">Median</span>
                <span className="h-2.5 rounded-full bg-arena-panel-strong"><span className="block h-full rounded-full bg-[#f2d7a6]/80" style={{ width: `${(base.ppg / top) * 100}%` }} /></span>
                <span className="text-right tabular text-ink-light">{fmt1(base.ppg)}</span>
              </div>
            </div>
          )}
          {base && <p className="mt-3 text-[11px] leading-snug text-stone" data-career-baseline-rule>Median PPG of eligible NBA players: the {base.n} players with at least 500 minutes and 20 games in {active.season_label}.</p>}
          <dl className="mt-4 grid grid-cols-5 gap-2 border-t border-white/5 pt-3 text-center [@media(max-width:24rem)]:grid-cols-3">
            <Stat label="RPG" value={fmt1(b.trb)} />
            <Stat label="APG" value={fmt1(b.ast)} />
            <Stat label="SPG" value={fmt1(b.stl)} />
            <Stat label="BPG" value={fmt1(b.blk)} />
            {rec ? <Stat label="Min" value={rec.mp != null ? String(rec.mp) : "—"} /> : <Stat label="MPG" value={fmt1(active.basic!.mpg)} />}
          </dl>
        </div>

        {/* 3. The explanation: the archetype and the rule that produced it. */}
        {rec && ex ? (
          <div className="min-w-0 rounded-2xl border border-court-orange/35 bg-court-orange/[0.06] p-4 sm:p-5" data-career-archetype={rec.archetype}>
            <p className="text-eyebrow text-court-orange-bright">Archetype</p>
            <p className="masthead mt-1 font-display text-3xl leading-none text-ink sm:text-4xl" data-career-archetype-name>{rec.archetype}</p>
            <p className="mt-3 text-[15px] leading-snug text-ink" data-career-archetype-why><span className="font-semibold">Why: </span>{ex.plain}</p>
            {ex.evidence.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1.5" data-career-archetype-evidence>
                {ex.evidence.map((c) => (
                  <li key={c.dim} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <span aria-hidden="true" className="text-court-orange-bright">✓</span>
                    <span className="text-ink-light">{c.label} <span className="font-semibold text-ink tabular">{c.value}th</span></span>
                    <span className="text-xs text-stone">(rule: {c.need})</span>
                    {boxStat(rec, c.dim) && <span className="text-xs text-stone-light tabular">· {boxStat(rec, c.dim)}</span>}
                  </li>
                ))}
              </ul>
            )}
            {ex.rule == null && ex.nearMisses.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1 text-sm text-ink-light" data-career-archetype-near>
                {ex.nearMisses.map((m) => <li key={m.archetype}>Closest role, {m.archetype}: needs {m.missed.label} {m.missed.need}; he was {m.missed.value}th.</li>)}
              </ul>
            )}
            {!ex.reproduced && <p className="mt-2 text-xs text-stone-light">The stored label can&rsquo;t be traced to one rule from these numbers.</p>}
            {ctx && (
              <p className="mt-3 border-t border-white/10 pt-3 text-sm text-ink-light" data-career-archetype-context={ctx.same ? "same" : "changed"}>
                {ctx.same ? <>Same archetype as {ctx.fromLabel}.</> : <>Changed from <span className="font-semibold text-ink">{ctx.fromArchetype}</span> in {ctx.fromLabel}{ctx.reasons.length ? <>: {ctx.reasons.join("; ")}.</> : <>. The rule inputs moved only slightly, so no single change explains it.</>}</>}
              </p>
            )}
            <p className="mt-3 text-[11px] text-stone">Archetypes come from fixed rules on the season&rsquo;s Playing Style percentiles (75th = high, 55th = middle), checked in order. <Link href="/methodology#archetypes" className="underline decoration-dotted underline-offset-2 hover:text-ink">All rules</Link></p>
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
            <div className="mt-2"><PlayingStyleBars traits={rec.traits} seasonLabel={rec.season_label} smallSample={rec.small_sample} inlineMeans={false} testId="career-style" /></div>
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
