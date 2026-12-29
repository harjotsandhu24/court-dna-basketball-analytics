"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { ordinal, styleRows } from "@/lib/playingStyle";
import { RATING_INPUTS, compare, type Compared } from "@/lib/statCompare";
import type { TraitDimension } from "@/lib/config";
import type { ExplainStat, ExplainStatKey } from "@/lib/types";
import StatCompareTable, { StatCompareHead } from "./StatCompareTable";

/**
 * Playing Style as seven horizontal bars (Phase 2: replaces the radar "Court Print", which fans found hard to read).
 * Each bar is the stored percentile on a 0-100 scale with the 50th percentile marked, the value as an ordinal, a neutral
 * band for the distinctive ranks ("Top 10%", "Bottom 25%"...) and what the dimension measures. Values are never rescaled.
 *
 * Owner's final Phase 2 review: the actual numbers come first. Under each bar, the rating's measured inputs with the
 * eligible-player AVERAGE (arithmetic mean of that season's 500+ minute / 20+ game players) and his RANK among them
 * (lib/statCompare.ts). Averages and ranks are raw-stat benchmarks shown beside the bar, never drawn on the percentile
 * axis. The bar stays as the rating.
 */
export default function PlayingStyleBars({
  traits,
  seasonLabel,
  smallSample = false,
  inlineMeans = true,
  testId = "style-bars",
  stats = null,
  averages = null,
  eligible = true,
  numbers = false,
}: {
  traits: Record<string, number | null | undefined>;
  seasonLabel: string;
  smallSample?: boolean;
  /** Show each dimension's one-line definition beside its bar on wide screens (else only in the "What each measures" list). */
  inlineMeans?: boolean;
  testId?: string;
  /** This season's measured inputs (career_explain), the season's eligible-player averages, and whether he is eligible
   *  (ranked). Without them the bars show alone. */
  stats?: Partial<Record<ExplainStatKey, ExplainStat>> | null;
  averages?: ({ n: number } & Partial<Record<ExplainStatKey, number>>) | null;
  eligible?: boolean;
  /** This page offers his numbers per category (the hint is shown from first paint, so nothing moves when they load). */
  numbers?: boolean;
}) {
  const reduce = useReducedMotion();
  // Not ranking-eligible (under 500 minutes or 20 games): the numbers are reference placements on that season's scale,
  // not ranks among eligible players, so no rank badges (independent audit, Dec 14: Gobert 2013-14 showed "Top 10%").
  const reference = !eligible || smallSample;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const rows = styleRows(traits);
  // What stands out (Dec 28 brief): his most distinctive traits, i.e. the ranked rows in the group's top or bottom 25%,
  // farthest from the 50th first, at most two. A compact line, not another card; every bar below stays.
  const standouts = reference ? [] : rows.filter((r) => r.shown != null && r.band?.label).sort((x, y) => Math.abs(y.shown! - 50) - Math.abs(x.shown! - 50)).slice(0, 2);
  const measures = (dim: string): Compared[] =>
    stats ? (RATING_INPUTS[dim as TraitDimension] ?? []).map((k) => compare(k, stats[k], averages?.[k])).filter((c): c is Compared => c != null) : [];
  const grid = inlineMeans
    ? "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[11rem_minmax(0,1fr)_3.25rem_6.5rem] xl:grid-cols-[11.5rem_minmax(8rem,1fr)_3.25rem_6.5rem_minmax(0,1.1fr)]"
    : "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[11rem_minmax(0,1fr)_3.25rem_6.5rem]";
  return (
    <div data-testid={testId}>
      {/* A compact key: the numbers first (his, the eligible-player average, his rank), then what the bar is. */}
      <div className="text-xs leading-snug" data-style-reference>
        {reference ? (
          <p className="text-ink-light" data-style-reference-only>
            <strong className="font-semibold text-ink">Reference placement, not a rank.</strong> He played under 500 minutes or 20 games in {seasonLabel}, so each number shows where his rate would sit on that season&rsquo;s percentile scale; he isn&rsquo;t ranked among eligible players.{numbers ? " Tap a category for his numbers." : ""}
          </p>
        ) : (
          <p className="text-stone-light">Percentile vs. {seasonLabel} eligible players <span className="text-stone">(500+ min, 20+ games)</span>.{numbers ? " Tap a category for his numbers." : ""}</p>
        )}
        <p className="mt-0.5 font-semibold text-ink-light" data-style-tendency>50th = the middle of the group. Tendencies, not quality: higher means more of it, not better.</p>
      </div>
      {!reference && rows.some((r) => r.shown != null) && (
        <div className="mt-3" data-style-standout>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-court-orange-bright">{standouts.length ? "Stands out" : "Balanced"}</p>
          <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[15px] leading-snug text-ink">
            {standouts.length
              ? standouts.map((r) => (
                  <span key={r.dim} className="whitespace-nowrap" data-style-standout-trait={r.dim}>
                    <strong className="font-semibold">{r.label}</strong> {ordinal(r.shown!)} <span className="text-stone">({r.band!.label!.toLowerCase()})</span>
                  </span>
                ))
              : "No category in the top or bottom 25% of the group."}
          </p>
        </div>
      )}

      {/* The bar scale, aligned with the bars: 0, 50, 100. */}
      <div className={`mt-3 hidden items-end gap-x-3 text-[11px] text-stone sm:grid ${grid}`} aria-hidden="true">
        <span />
        <span className="relative flex justify-between tabular">
          <span>0</span>
          <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap" data-style-scale-mid>50</span>
          <span>100</span>
        </span>
      </div>
      <div className="relative mt-3 flex justify-between text-[11px] text-stone tabular sm:hidden" aria-hidden="true">
        <span>0</span>
        <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap" data-style-scale-mid>50</span>
        <span>100</span>
      </div>
      <ul className="mt-1.5 flex flex-col">
        {rows.map((r, i) => (
          <li
            key={r.dim}
            className={`grid items-center gap-x-3 gap-y-1.5 border-b border-white/5 py-2.5 last:border-b-0 ${grid}`}
            data-style-row={r.dim}
            data-style-value={r.value ?? ""}
          >
            <span className="sr-only">{r.value == null ? `${r.label}: unavailable.` : reference ? `${r.label}: ${ordinal(r.shown!)} percentile, a reference placement on the ${seasonLabel} scale (not ranked).` : `${r.label}: ${ordinal(r.shown!)} percentile${r.band!.label ? `, ${r.band!.label.toLowerCase()}` : ""} among ${seasonLabel} eligible players.`}</span>
            {stats && measures(r.dim).length ? (
              // Tap the category for his numbers (owner, Dec 10: available, not forced on everyone).
              <button
                type="button"
                onClick={() => setOpen((o) => ({ ...o, [r.dim]: !o[r.dim] }))}
                aria-expanded={!!open[r.dim]}
                aria-controls={`style-nums-${testId}-${r.dim.replace(/\W/g, "")}`}
                className="-my-1 min-h-11 min-w-0 rounded-md py-1 text-left leading-tight hover:text-white"
                data-style-toggle={r.dim}
              >
                <span className="flex items-center gap-1 text-sm font-semibold text-ink">{r.label}<span aria-hidden="true" className={`text-court-orange-bright transition-transform ${open[r.dim] ? "rotate-90" : ""}`}>›</span><span className="sr-only">: {open[r.dim] ? "hide" : "show"} his numbers</span></span>
                <span className="block text-[11px] font-normal text-stone" aria-hidden="true" data-style-short>{r.short}</span>
              </button>
            ) : (
              <span className="min-w-0 leading-tight" aria-hidden="true">
                <span className="block text-sm font-semibold text-ink">{r.label}</span>
                <span className="block text-[11px] text-stone" data-style-short>{r.short}</span>
              </span>
            )}
            {/* Phones: value and band share the label's line; the bar runs full width below. */}
            <span className="flex items-center gap-2 justify-self-end sm:hidden" aria-hidden="true">
              {r.shown == null ? <span className="text-xs text-stone">Unavailable</span> : <span className="font-display text-lg leading-none text-ink tabular"><Ord n={r.shown} /></span>}
              {r.band && (reference || r.band.label) && <span className="rounded-full border border-line-strong px-2 py-0.5 text-[11px] leading-tight text-stone-light" data-style-band={reference ? "reference" : r.band.label}>{reference ? "Reference" : r.band.label}</span>}
            </span>
            <span className="relative col-span-2 h-3 sm:col-span-1" aria-hidden="true" data-style-track data-testid={r.value == null ? "trait-bar-missing" : undefined}>
              <span className={`absolute inset-0 rounded-full bg-arena-panel-strong ${r.value == null ? "border border-dashed border-line-strong bg-transparent" : ""}`} />
              {r.value != null && (
                <motion.span
                  className="absolute inset-y-0 left-0 rounded-full bg-court-orange-bright"
                  data-style-fill
                  initial={reduce ? false : { width: 0 }}
                  animate={{ width: `${r.value}%` }}
                  transition={reduce ? { duration: 0 } : { duration: 0.6, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
                />
              )}
              {/* The 50th percentile of the rating (a percentile mark, not the eligible-player average, which is a raw stat). */}
              <span className="absolute -inset-y-1.5 left-1/2 w-0 border-l-[1.5px] border-dashed border-white/40" data-style-median />
            </span>
            <span className="hidden text-right font-display text-xl leading-none text-ink tabular sm:block" aria-hidden="true">{r.shown == null ? "—" : <Ord n={r.shown} />}</span>
            <span className="hidden sm:block" aria-hidden="true">
              {r.band ? (reference || r.band.label) && <span className="inline-block whitespace-nowrap rounded-full border border-line-strong px-2 py-0.5 text-[11px] leading-tight text-stone-light" data-style-band={reference ? "reference" : r.band.label}>{reference ? "Reference" : r.band.label}</span> : <span className="text-xs text-stone">Unavailable</span>}
            </span>
            {inlineMeans && <span className="hidden text-xs leading-snug text-stone xl:block" aria-hidden="true">{r.means}</span>}
            {stats && open[r.dim] && (
              <div id={`style-nums-${testId}-${r.dim.replace(/\W/g, "")}`} className="col-span-full pb-1" data-style-measures>
                <StatCompareHead />
                <StatCompareTable rows={measures(r.dim)} />
                {!eligible && <p className="mt-1 text-[11px] text-stone">Not ranked: under 500 minutes or 20 games this season.</p>}
              </div>
            )}
          </li>
        ))}
      </ul>
      <details className={`group mt-2 ${inlineMeans ? "xl:hidden" : ""}`} data-style-means>
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-ink-light hover:text-white [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className="text-court-orange-bright transition-transform group-open:rotate-90">›</span>What each one measures
        </summary>
        <dl className="mt-1 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-[10rem_minmax(0,1fr)]">
          {rows.map((r) => (
            <div key={r.dim} className="contents">
              <dt className="font-semibold text-ink-light">{r.label}</dt>
              <dd className="mb-1 text-stone sm:mb-0">{r.means}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

/** "97" in the display face with a small lowercase "th", so the number reads as a percentile rank. */
function Ord({ n }: { n: number }) {
  const suffix = ordinal(n).slice(String(n).length);
  return <>{n}<span className="ml-px align-top font-[family-name:var(--font-body)] text-[10px] font-semibold normal-case leading-none text-stone-light">{suffix}</span></>;
}
