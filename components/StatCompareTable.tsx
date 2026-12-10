import type { Compared } from "@/lib/statCompare";

/**
 * Measured statistic | eligible-player average | rank, in aligned columns (owner, Phase 2 final review). Used by the
 * Playing Style rows and the archetype cards so the same numbers always look the same. A rank in the top quarter of
 * eligible players is highlighted; the rest stay neutral, so an ordinary part of a strong rating doesn't read as a
 * strength. The column heads ("His", "Avg.", "Rank") are shown once by the caller via <StatCompareHead>.
 */
export const STAT_COLS = "grid-cols-[minmax(0,1fr)_3.6rem_3.6rem_3.4rem] sm:grid-cols-[minmax(0,1fr)_4.25rem_4.25rem_3.75rem]";

export function StatCompareHead({ className = "" }: { className?: string }) {
  return (
    <div className={`grid ${STAT_COLS} gap-x-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-stone ${className}`} aria-hidden="true" data-stat-head>
      <span />
      <span className="text-right">His</span>
      <span className="text-right">Avg.</span>
      <span className="text-right">Rank</span>
    </div>
  );
}

export default function StatCompareTable({ rows, className = "" }: { rows: Compared[]; className?: string }) {
  if (!rows.length) return null;
  return (
    <ul className={`space-y-0.5 ${className}`} data-stat-compare>
      {rows.map((c) => (
        <li key={c.key} className={`grid ${STAT_COLS} items-baseline gap-x-2 text-[13px] leading-snug tabular`} data-stat-row={c.key} data-stat-standout={c.standout ? "true" : undefined}>
          <span className="sr-only">
            {c.name}: {c.value}{c.avg != null ? `, eligible-player average ${c.avg}` : ""}{c.rankLong ? `, ranked ${c.rankLong}` : ", not ranked"}{c.standout ? ", top quarter" : ""}.
          </span>
          <span className="min-w-0 text-ink-light" aria-hidden="true">
            <span className="sm:hidden">{c.short}</span><span className="hidden sm:inline">{c.name}</span>
          </span>
          <span className="text-right font-semibold text-ink" aria-hidden="true" data-stat-value>{c.value}</span>
          <span className="text-right text-stone-light" aria-hidden="true" data-stat-avg>{c.avg ?? "—"}</span>
          <span className={`whitespace-nowrap text-right ${c.standout ? "font-semibold text-court-orange-bright" : "text-stone-light"}`} aria-hidden="true" data-stat-rank>{c.rank ?? "—"}</span>
        </li>
      ))}
    </ul>
  );
}
