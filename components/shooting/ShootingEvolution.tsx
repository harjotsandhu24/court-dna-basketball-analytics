"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { seasonLabel } from "@/lib/config";
import {
  AB3_NOTE, EVOLUTION_METRICS, EVOLUTION_MIN_FGA, evolutionChanges, evolutionSeries, type EvolutionFile, type EvolutionMetric,
  type EvolutionSeason,
} from "@/lib/shotPatterns";
import { loadEvolutionFile } from "@/lib/shotPatternsData";

/**
 * Shooting Evolution (Phase C): one shooting measure across every season he played since 1996-97, each with its 95%
 * sampling range, the league's share as a tick, low-sample seasons drawn faint and labelled, seasons with no located
 * shots listed with the reason, and the season in progress dashed. Changes are named only when bigger than both
 * seasons' noise. Each bar opens that season's Shooting DNA.
 */
export default function ShootingEvolution({ playerId, playerName, season, live }: { playerId: string; playerName: string; season: number; live: EvolutionSeason | null }) {
  const [st, setSt] = useState<{ id: string; f: EvolutionFile | null; error?: boolean } | null>(null);
  useEffect(() => {
    let on = true;
    loadEvolutionFile(playerId).then((f) => on && setSt({ id: playerId, f })).catch(() => on && setSt({ id: playerId, f: null, error: true }));
    return () => { on = false; };
  }, [playerId]);
  const [metric, setMetric] = useState<EvolutionMetric>("three");
  const chart = useRef<HTMLDivElement>(null);
  const base = st?.id === playerId ? st.f : undefined;
  const file = useMemo(() => {
    if (!base) return base;
    if (!live || base.seasons.some((s) => s.season === live.season)) return base;
    return { ...base, seasons: [...base.seasons, live] };
  }, [base, live]);
  const pts = useMemo(() => (file ? evolutionSeries(file, metric) : []), [file, metric]);
  const changes = useMemo(() => evolutionChanges(pts, metric), [pts, metric]);
  // Narrow screens scroll the chart: start with the selected season in view.
  useEffect(() => {
    const el = chart.current, bar = el?.querySelector<HTMLElement>("[aria-current='true']");
    if (el && bar && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, bar.offsetLeft - el.clientWidth / 2);
  }, [pts]);
  if (file === undefined) return <div className="h-72 animate-pulse rounded-2xl bg-arena-bg/50" role="status" aria-label="Loading Shooting Evolution" />;
  if (!file) return <p className="text-sm text-stone-light">{st?.error ? "Couldn’t load his shooting history." : "No shooting history to show."}</p>;

  const meta = EVOLUTION_METRICS.find((m) => m.key === metric)!;
  const per36 = metric === "per36";
  const top = Math.max(per36 ? 10 : 0.1, ...pts.map((p) => p.hi ?? 0), ...pts.map((p) => p.league ?? 0));
  const scaleMax = per36 ? Math.ceil(top / 5) * 5 : Math.min(1, Math.ceil(top * 10) / 10);
  const fmt = (v: number) => (per36 ? v.toFixed(1) : v > 0 && v < 0.005 ? `${(v * 100).toFixed(1)}%` : `${Math.round(v * 100)}%`);
  const step = per36 ? 5 : scaleMax > 0.4 ? 0.2 : 0.1;
  const ticks = Array.from({ length: Math.floor(scaleMax / step + 1e-9) }, (_, i) => (i + 1) * step);
  const few = pts.filter((p) => p.note === "few");
  const missing = pts.filter((p) => p.note === "basic" || p.note === "none");
  const first = file.seasons[0].season, last = file.seasons[file.seasons.length - 1].season;

  return (
    <div data-shooting-evolution data-metric={metric}>
      <p className="text-[13px] text-stone-light">Every season {playerName} played from {seasonLabel(first)} to {seasonLabel(last)}{live ? " (so far)" : ""}. Tap a season to open its Shooting DNA.</p>
      {/* Phones: one compact dropdown (owner, Dec 16); wider screens: every measure visible, wrapping, no sideways scroll. */}
      <label className="mt-3 block sm:hidden" data-evolution-select>
        <span className="sr-only">Shooting measure</span>
        <select value={metric} onChange={(e) => setMetric(e.target.value as EvolutionMetric)} className="min-h-11 w-full rounded-xl border border-line bg-arena-bg px-3 text-sm font-semibold text-ink">
          {EVOLUTION_METRICS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </select>
      </label>
      <div className="mt-3 hidden flex-wrap gap-1.5 sm:flex" role="group" aria-label="Shooting measure" data-evolution-metrics>
        {EVOLUTION_METRICS.map((m) => (
          <button key={m.key} type="button" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)} className={`seg min-h-10 whitespace-nowrap text-[13px] ${metric === m.key ? "seg-on" : ""}`} data-evolution-metric={m.key}>
            {m.label}
          </button>
        ))}
      </div>

      {metric === "ab3" && <p className="mt-2 text-xs text-stone" data-ab3-note>{AB3_NOTE}</p>}
      <div ref={chart} className="mt-4 overflow-x-auto" data-evolution-chart>
        {/* Phones: a narrow gutter for the axis labels, so "40%" never sits on the first bar's value (Dec 16). */}
        <div className="relative flex h-56 items-end gap-[3px] max-sm:pl-7 sm:h-64 sm:gap-1.5" style={{ minWidth: `${Math.max(pts.length * 30, 280)}px` }} role="img" aria-label={`${meta.label} by season: ${pts.map((p) => `${seasonLabel(p.season)} ${p.value != null ? fmt(p.value) : "no recorded shots"}`).join(", ")}`}>
          {ticks.map((t) => (
            <span key={t} aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-white/5" style={{ bottom: `calc(${(t / scaleMax) * 100}% * 0.78 + 1.75rem)` }}>
              <span className="absolute -top-2 left-0 text-[9px] text-stone tabular">{per36 ? t : `${Math.round(t * 100)}%`}</span>
            </span>
          ))}
          {pts.map((p) => {
            const h = (v: number) => `calc(${(v / scaleMax) * 100}% * 0.78)`;
            const sel = p.season === season;
            const href = `/shots?player=${playerId}&season=${p.season}#shooting-evolution`;
            const label = p.note === "basic" ? "box score only" : p.note === "none" ? "no recorded shots" : `${fmt(p.value!)}${p.note === "few" ? `, limited season (${p.n} recorded shots${p.q === false ? `, ${p.g} games` : ""})` : ""}`;
            return (
              <Link key={p.season} href={href} scroll={false} className={`group relative flex h-full min-w-[22px] flex-1 flex-col items-center justify-end rounded-md ${sel ? "bg-white/[0.06]" : "hover:bg-white/[0.04]"}`} aria-label={`${seasonLabel(p.season)}${p.live ? " so far" : ""}: ${label}. Open this season's Shooting DNA.`} aria-current={sel ? "true" : undefined} data-evolution-season={p.season} data-evolution-note={p.note}>
                {p.value != null ? (
                  <>
                    <span className={`mb-0.5 text-[9.5px] tabular sm:text-[10.5px] ${sel ? "font-semibold text-ink" : "text-stone-light"}`}>{fmt(p.value)}</span>
                    {/* The value sits above the bar, the league tick or the range, whichever is highest (Dec 16 audit, finding 14). */}
                    {Math.max(p.league ?? 0, p.hi ?? 0) > p.value && <span aria-hidden="true" className="shrink-0" style={{ height: `calc(${h(Math.max(p.league ?? 0, p.hi ?? 0) - p.value)} + 2px)` }} />}
                    <span className="relative w-[70%]" style={{ height: h(p.value) }}>
                      <span className={`absolute inset-0 rounded-t-sm ${p.live ? "ppg-live" : ""} ${p.note === "few" ? "bg-court-orange/30" : sel ? "bg-court-orange-bright" : "bg-court-orange/80"}`} />
                      {p.lo != null && p.hi != null && <span aria-hidden="true" className="absolute left-1/2 w-px -translate-x-1/2 bg-ink/70" style={{ bottom: `${(p.lo / p.value) * 100}%`, height: `${((p.hi - p.lo) / p.value) * 100}%` }} />}
                    </span>
                    {p.league != null && <span aria-hidden="true" className="pointer-events-none absolute left-[10%] right-[10%] h-0.5 bg-[#9fb3d9]" style={{ bottom: `calc(${(p.league / scaleMax) * 100}% * 0.78 + 1.75rem)` }} />}
                  </>
                ) : (
                  <span className="mb-1 text-[9px] leading-tight text-stone [writing-mode:vertical-rl]">{p.note === "basic" ? "No shot data" : "No shots"}</span>
                )}
                <span className={`mt-1 h-7 whitespace-nowrap text-[9.5px] leading-7 tabular sm:text-[10.5px] ${sel ? "font-semibold text-ink" : "text-stone"}`}>{`'${String(p.season).slice(2)}`}{p.live ? "*" : ""}</span>
              </Link>
            );
          })}
        </div>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone">
        <span>Bars: his {per36 ? "shots per 36 minutes" : "share of his shots"}, with its 95% sampling range.</span>
        {!per36 && <span><span aria-hidden="true" className="mr-1 inline-block h-0.5 w-3 bg-[#9fb3d9] align-middle" />League share that season</span>}
        {few.length > 0 && <span data-evolution-limited>Faint: limited seasons, under {EVOLUTION_MIN_FGA} recorded shots or under 500 minutes / 20 games ({few.map((p) => `${seasonLabel(p.season)}: ${p.n} shots, ${p.g} games`).join("; ")}).</span>}
        {live && <span>* {seasonLabel(live.season)} so far, dashed.</span>}
      </p>
      {missing.length > 0 && (
        <p className="mt-1 text-xs text-stone" data-evolution-missing>
          {missing.map((p) => seasonLabel(p.season)).join(", ")}: {missing.every((p) => p.note === "basic") ? "COURT DNA has only his box score for these games (no season record), so no shot locations." : "no recorded shots."}
        </p>
      )}

      <div className="mt-5" data-evolution-changes>
        <p className="font-display text-lg uppercase italic tracking-wide text-ink">{changes.length ? "Biggest changes" : "No change beyond normal variation"}</p>
        {changes.length ? (
          <ul className="mt-2 space-y-1.5">
            {changes.map((c) => <li key={`${c.from.season}-${c.to.season}`} className="text-[14.5px] leading-snug text-ink-light" data-evolution-change>{c.text}</li>)}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-stone-light">From one season to the next, his {meta.noun} never moved by more than its sampling range allows (seasons with {EVOLUTION_MIN_FGA}+ recorded shots).</p>
        )}
        <p className="mt-2 text-xs leading-relaxed text-stone">A change is named when it is at least {per36 ? "2 shots per 36 minutes" : "5 points of his shots"} and more than three times what sampling alone would explain. Zones are the court&rsquo;s zones used everywhere on COURT DNA; deep threes include end-of-period heaves.</p>
      </div>
    </div>
  );
}
