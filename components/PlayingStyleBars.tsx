"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ordinal, styleRows } from "@/lib/playingStyle";

/**
 * Playing Style as seven horizontal bars (Phase 2: replaces the radar "Court Print", which fans found hard to read).
 * Each bar is the stored percentile on a 0-100 scale with the middle player (50th percentile) marked, the value as an
 * ordinal, a neutral band ("Top 10%", "Near middle"...) and what the dimension measures. Values are never rescaled.
 */
export default function PlayingStyleBars({
  traits,
  seasonLabel,
  smallSample = false,
  inlineMeans = true,
  testId = "style-bars",
}: {
  traits: Record<string, number | null | undefined>;
  seasonLabel: string;
  smallSample?: boolean;
  /** Show each dimension's one-line definition beside its bar on wide screens (else only in the "What each measures" list). */
  inlineMeans?: boolean;
  testId?: string;
}) {
  const reduce = useReducedMotion();
  const rows = styleRows(traits);
  const grid = inlineMeans
    ? "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[11rem_minmax(0,1fr)_3.25rem_6.5rem] xl:grid-cols-[11.5rem_minmax(8rem,1fr)_3.25rem_6.5rem_minmax(0,1.1fr)]"
    : "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[11rem_minmax(0,1fr)_3.25rem_6.5rem]";
  return (
    <div data-testid={testId}>
      {/* A compact key instead of a paragraph: what the number is, what 50 means, and that it's a tendency, not quality. */}
      <div className="text-xs leading-snug" data-style-reference>
        <p className="text-stone-light">Percentile vs. {seasonLabel} rotation players <span className="text-stone">(500+ min, 20+ games)</span>. 50 is the middle player.</p>
        <p className="mt-0.5 font-semibold text-ink-light" data-style-tendency>Tendencies, not quality: higher means more of it, not better.</p>
      </div>
      {/* The scale, aligned with the bars: 0, the middle player, 100. */}
      <div className={`mt-3 hidden items-end gap-x-3 text-[11px] text-stone sm:grid ${grid}`} aria-hidden="true">
        <span />
        <span className="relative flex justify-between tabular">
          <span>0</span>
          <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-ink-light">50 · middle</span>
          <span>100</span>
        </span>
      </div>
      <div className="relative mt-3 flex justify-between text-[11px] text-stone tabular sm:hidden" aria-hidden="true">
        <span>0</span>
        <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-ink-light">50 · middle</span>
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
            <span className="sr-only">{r.value == null ? `${r.label}: unavailable.` : `${r.label}: ${ordinal(r.shown!)} percentile, ${r.band!.label.toLowerCase()} of ${seasonLabel} rotation players.`}</span>
            <span className="min-w-0 leading-tight" aria-hidden="true">
              <span className="block text-sm font-semibold text-ink">{r.label}</span>
              <span className="block text-[11px] text-stone" data-style-short>{r.short}</span>
            </span>
            {/* Phones: value and band share the label's line; the bar runs full width below. */}
            <span className="flex items-center gap-2 justify-self-end sm:hidden" aria-hidden="true">
              {r.shown == null ? <span className="text-xs text-stone">Unavailable</span> : <span className="font-display text-lg leading-none text-ink tabular"><Ord n={r.shown} /></span>}
              {r.band && <span className="rounded-full border border-line-strong px-2 py-0.5 text-[11px] leading-tight text-stone-light">{r.band.label}</span>}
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
              {/* The middle player of the season: the 50th percentile. */}
              <span className="absolute -inset-y-1.5 left-1/2 w-0 border-l-[1.5px] border-dashed border-white/60" data-style-median />
            </span>
            <span className="hidden text-right font-display text-xl leading-none text-ink tabular sm:block" aria-hidden="true">{r.shown == null ? "—" : <Ord n={r.shown} />}</span>
            <span className="hidden sm:block" aria-hidden="true">
              {r.band ? <span className="inline-block whitespace-nowrap rounded-full border border-line-strong px-2 py-0.5 text-[11px] leading-tight text-stone-light">{r.band.label}</span> : <span className="text-xs text-stone">Unavailable</span>}
            </span>
            {inlineMeans && <span className="hidden text-xs leading-snug text-stone xl:block" aria-hidden="true">{r.means}</span>}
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
      {smallSample && <p className="mt-2 text-xs text-stone-light">Under 500 minutes this season: placed on the same scale, but not part of the group it&rsquo;s compared with.</p>}
    </div>
  );
}

/** "97" in the display face with a small lowercase "th", so the number reads as a percentile rank. */
function Ord({ n }: { n: number }) {
  const suffix = ordinal(n).slice(String(n).length);
  return <>{n}<span className="ml-px align-top font-[family-name:var(--font-body)] text-[10px] font-semibold normal-case leading-none text-stone-light">{suffix}</span></>;
}
