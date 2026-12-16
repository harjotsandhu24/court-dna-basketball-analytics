"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { fmt1 } from "@/lib/format";
import { ppgScale } from "@/lib/playingStyle";
import { baselineFor, type TimelineSeason } from "@/lib/careerTimeline";
import type { SeasonBenchmarks } from "@/lib/types";

/**
 * Career Explorer's scoring timeline: points per game per season on one zero-based axis, with the season's scoring
 * baseline (AVERAGE -- arithmetic mean -- PPG of eligible NBA players: 500+ minutes and 20+ games that season) as a
 * short marker on each bar.
 *
 * Phase 2 review (owner's iPhone: the strip wouldn't scroll): the selected bar used an inline callback ref that
 * re-centred the strip on EVERY render, and scrolling changed the edge-fade state, which re-rendered — so each swipe
 * was snapped back the next frame. Now the strip is only moved when the selection or the player changes, and only if
 * the selected season is out of view; the edge fades are set on the element directly, never through React state.
 */
export default function ScoringTimeline({
  seasons,
  activeIdx,
  onPick,
  playerKey,
  benchmarks,
  firstName,
}: {
  seasons: TimelineSeason[];
  activeIdx: number;
  onPick: (i: number) => void;
  playerKey: string;
  benchmarks: SeasonBenchmarks | null;
  firstName: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const baselines = seasons.map((s) => baselineFor(benchmarks, s.season));
  const scale = ppgScale([...seasons.map((s) => s.pts), ...baselines.map((b) => b?.ppg ?? null)]);
  const hasBaseline = baselines.some(Boolean);
  const hasBasic = seasons.some((s) => s.basic && !s.live);
  const hasLive = seasons.some((s) => s.live);
  const hasSmall = seasons.some((s) => s.smallSample);

  // Edge fades: written to a data attribute (CSS draws the mask), throttled to one update per frame. No re-render.
  const frame = useRef(0);
  const updateEdges = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const start = el.scrollLeft > 4;
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    const v = start && end ? "both" : start ? "start" : end ? "end" : "none";
    const wrap = el.parentElement;
    if (wrap && wrap.dataset.fade !== v) wrap.dataset.fade = v;
  }, []);
  const onScroll = () => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      updateEdges();
    });
  };
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(updateEdges);
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [updateEdges]);

  // A new player (or the first paint): put his selected season in the middle before the browser paints, so the strip
  // never visibly jumps. Runs once per player, not on every render.
  useLayoutEffect(() => {
    const el = scroller.current;
    const bar = el?.querySelectorAll<HTMLElement>("[data-ppg-bar]")[activeIdx];
    if (el && bar) el.scrollLeft = bar.offsetLeft - el.clientWidth / 2 + bar.clientWidth / 2;
    updateEdges();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberately keyed on the player only
  }, [playerKey]);
  // A different season picked (stepper, keys, tap): scroll only if it's out of view, so a tap never moves the strip.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = scroller.current;
    const bar = el?.querySelectorAll<HTMLElement>("[data-ppg-bar]")[activeIdx];
    if (!el || !bar) return;
    const l = bar.offsetLeft - el.scrollLeft;
    if (l >= 0 && l + bar.clientWidth <= el.clientWidth) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: bar.offsetLeft - el.clientWidth / 2 + bar.clientWidth / 2, behavior: reduce ? "auto" : "smooth" });
  }, [activeIdx]);

  return (
    <div data-ppg-max={scale.max}>
      {/* Legend: what the bars and the average markers are. */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-light" data-ppg-legend>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#55658f]" />{firstName}&rsquo;s PPG</span>
        {hasBaseline && (
          <span className="inline-flex items-center gap-1.5" data-ppg-legend-baseline>
            <span aria-hidden="true" className="ppg-avg inline-block h-[3px] w-3.5 rounded-full" />Average PPG of eligible NBA players
          </span>
        )}
        {hasBasic && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="ppg-basic inline-block h-3 w-3 rounded-[2px]" data-ppg-legend-basic />Played, under 250 minutes</span>}
        {hasLive && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="ppg-live inline-block h-3 w-3 rounded-[2px]" data-ppg-legend-live />Season in progress</span>}
      </div>
      {hasBaseline && <p className="mt-1 text-[11px] text-stone" data-ppg-eligibility>Eligible: at least 500 minutes and 20 games in that season.</p>}
      <div className="mt-2 flex">
        {/* The axis stays put while a long career scrolls sideways; it shares the plot's exact top and height. */}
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
        {/* Edge fades are overlays above the strip (no mask on the scrolling element, which costs repaints on iOS). */}
        <div className="ppg-scroll-wrap relative min-w-0 flex-1" data-fade="none">
        <span aria-hidden="true" className="ppg-fade ppg-fade-l" />
        <span aria-hidden="true" className="ppg-fade ppg-fade-r" />
        <div
          ref={scroller}
          onScroll={onScroll}
          data-ppg-scroller
          className="relative overflow-x-auto overscroll-x-contain pb-2"
          role="group"
          aria-label="Choose a season (left and right arrow keys move between seasons)"
          onKeyDown={(e) => {
            const next = e.key === "ArrowRight" ? activeIdx + 1 : e.key === "ArrowLeft" ? activeIdx - 1 : e.key === "Home" ? 0 : e.key === "End" ? seasons.length - 1 : null;
            if (next == null || next < 0 || next >= seasons.length) return;
            e.preventDefault();
            onPick(next);
            (e.currentTarget.querySelectorAll("button")[next] as HTMLButtonElement | undefined)?.focus({ preventScroll: true });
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
              const pts = s.pts;
              const h = pts != null ? (pts / scale.max) * 100 : 0;
              const base = baselines[i];
              const on = i === activeIdx;
              return (
                <button
                  key={s.season}
                  type="button"
                  onClick={() => onPick(i)}
                  aria-pressed={on}
                  tabIndex={on ? 0 : -1}
                  aria-label={`${s.season_label}, ${s.team ?? ""}: ${pts != null ? fmt1(pts) : "unknown"} points per game${base ? `; average of eligible NBA players ${fmt1(base.ppg)}` : ""}${s.live ? `; season in progress, ${s.live.g} games so far` : s.basic ? `; ${s.basic.g} games, under 250 minutes` : s.smallSample ? " (under 500 minutes)" : ""}`}
                  className={`group flex w-[3.5rem] flex-1 flex-col items-center border-b-2 pb-1.5 sm:w-auto sm:min-w-[3.25rem] ${on ? "border-court-orange-bright" : "border-transparent"}`}
                  data-ppg-bar={s.season}
                  data-ppg-value={pts ?? ""}
                  data-ppg-baseline={base?.ppg ?? ""}
                  data-ppg-basic={s.basic && !s.live ? "true" : undefined}
                  data-ppg-live={s.live ? "true" : undefined}
                >
                  <span aria-hidden="true" className="relative block h-36 w-full sm:h-44">
                    {pts != null && (
                      <>
                        <span
                          className={`absolute bottom-0 left-1/2 w-[70%] max-w-11 -translate-x-1/2 rounded-t-[3px] transition-colors duration-200 ${s.live ? (on ? "ppg-live ppg-live-on" : "ppg-live") : s.basic ? (on ? "ppg-basic ppg-basic-on" : "ppg-basic") : on ? "bg-court-orange-bright" : "bg-[#55658f] group-hover:bg-[#6a7aa6]"} ${s.smallSample && !on ? "opacity-60" : ""}`}
                          style={{ height: `${h}%` }}
                          data-ppg-fill
                        />
                        <span className={`absolute left-1/2 -translate-x-1/2 font-display text-[13px] leading-none tabular sm:text-sm ${on ? "text-court-orange-bright" : "text-ink-light"}`} style={{ bottom: labelBottom(h, base ? (base.ppg / scale.max) * 100 : null) }} data-ppg-label>{fmt1(pts)}</span>
                      </>
                    )}
                                        {/* The season's eligible-player average: a short solid marker exactly as wide as this season's bar, centred on
                        its value, never joined to the next season. A thin dark outline keeps it visible on the slate,
                        orange or striped bar, and on the background when he scored below the average. */}
                    {base && <span className="ppg-avg pointer-events-none absolute left-1/2 h-[3px] w-[70%] max-w-11 -translate-x-1/2 translate-y-1/2 rounded-full" style={{ bottom: `${(base.ppg / scale.max) * 100}%` }} data-ppg-baseline-mark />}
                    {pts == null && <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-xs text-stone">—</span>}
                  </span>
                  <span aria-hidden="true" className={`mt-1.5 whitespace-nowrap text-[11px] tabular sm:text-xs ${on ? "font-semibold text-ink" : "text-stone"}`}>
                    {s.season_label}
                    {s.smallSample ? <span className="ml-0.5 text-[10px] opacity-70">·s</span> : null}
                  </span>
                  <span aria-hidden="true" className="text-[10px] uppercase tracking-wide text-stone">{s.live ? "So far" : s.basic ? `${s.basic.g} G` : s.team ?? ""}</span>
                </button>
              );
            })}
          </div>
        </div>
        </div>
      </div>
      {(hasSmall || hasBasic || hasLive) && (
        <p className="mt-1 text-xs text-stone-light">
          {hasSmall && <>&ldquo;·s&rdquo; and a lighter bar: under 500 minutes. </>}
          {hasBasic && <>Horizontal stripes: seasons he played with under 250 minutes, shown with box-score numbers only. </>}
          {hasLive && <>Dashed outline: the season in progress, points per game so far.</>}
        </p>
      )}
    </div>
  );
}

/** The PPG label sits just above the bar, unless the season's average marker is right there (average a little above a
 *  short bar): then it goes above the marker so the two never overlap. The label is about 12% of the plot's height. */
function labelBottom(barPct: number, avgPct: number | null): string {
  if (avgPct != null && avgPct >= barPct - 1 && avgPct - barPct < 13) return `calc(${avgPct}% + 7px)`;
  return `calc(${barPct}% + 5px)`;
}
