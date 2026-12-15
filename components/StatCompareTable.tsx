import type { Compared } from "@/lib/statCompare";

/**
 * Measured statistic | eligible-player average | rank (owner, Phase 2 final review). Used by the Playing Style rows and
 * the archetype cards so the same numbers always look the same. A rank in the top quarter of eligible players is
 * highlighted; the rest stay neutral, so an ordinary part of a strong rating doesn't read as a strength.
 *
 * Aligned columns ("His / Avg. / Rank", headed once by <StatCompareHead>) when the space is at least 15rem wide;
 * narrower than that (a 320px phone with 200% text) each line stacks: the name, then "12.9% · avg 19.4% · 340th", so
 * nothing runs off the screen. Both layouts follow the space available (container queries), not the window.
 */
export const STAT_COLS = "grid-cols-[minmax(0,1fr)_3.6rem_3.6rem_3.4rem] sm:grid-cols-[minmax(0,1fr)_4.25rem_4.25rem_3.75rem]";

export function StatCompareHead({ className = "" }: { className?: string }) {
  return (
    <div className={`@container ${className}`} aria-hidden="true">
      <div className={`hidden ${STAT_COLS} gap-x-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-stone @min-[15rem]:grid`} data-stat-head>
        <span />
        <span className="text-right">His</span>
        <span className="text-right">Avg.</span>
        <span className="text-right">Rank</span>
      </div>
    </div>
  );
}

export default function StatCompareTable({ rows, className = "" }: { rows: Compared[]; className?: string }) {
  if (!rows.length) return null;
  return (
    <div className={`@container ${className}`}>
      <ul className="space-y-0.5" data-stat-compare>
        {rows.map((c) => (
          <li key={c.key} className={`${STAT_COLS} items-baseline gap-x-2 text-[13px] leading-snug tabular @min-[15rem]:grid`} data-stat-row={c.key} data-stat-standout={c.standout ? "true" : undefined}>
            <span className="sr-only">
              {c.name}: {c.value}{c.avg != null ? `, eligible-player average ${c.avg}` : ""}{c.rankLong ? `, ranked ${c.rankLong}` : ", not ranked"}{c.standout ? ", top quarter" : ""}.
            </span>
            <span className="block min-w-0 text-ink-light" aria-hidden="true">
              <span className="sm:hidden">{c.short}</span><span className="hidden sm:inline">{c.name}</span>
            </span>
            <span className="font-semibold text-ink @min-[15rem]:text-right" aria-hidden="true" data-stat-value>{c.value}</span>
            <span className="text-stone-light @min-[15rem]:text-right" aria-hidden="true"><span className="@min-[15rem]:hidden"> · avg </span><span data-stat-avg>{c.avg ?? "—"}</span></span>
            <span className={`whitespace-nowrap @min-[15rem]:text-right ${c.standout ? "font-semibold text-court-orange-bright" : "text-stone-light"}`} aria-hidden="true"><span className="text-stone-light @min-[15rem]:hidden"> · </span><span data-stat-rank>{c.rank ?? "—"}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
