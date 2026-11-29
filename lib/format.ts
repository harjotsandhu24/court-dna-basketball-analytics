export function fmt1(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  return v.toFixed(1);
}

export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return "—";
  return `${(v * 100).toFixed(digits)}%`;
}

export function fmtInt(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  return Math.round(v).toLocaleString("en-US");
}

export function heightLabel(inches: number | null | undefined): string {
  if (inches == null) return "—";
  const ft = Math.floor(inches / 12);
  const inch = Math.round(inches % 12);
  return `${ft}'${inch}"`;
}

/** Basketball-Reference's multi-team codes ("2TM", "3TM") in words; real team codes unchanged. */
export function teamLabel(code: string | null | undefined): string {
  if (!code) return "—";
  const m = /^(\d)TM$/.exec(code);
  return m ? `${m[1]} teams` : code;
}

/**
 * Which search result to pre-highlight: only an unambiguous one (a single result, or a single exact name
 * match). Otherwise nothing is highlighted, so Enter can't pick a player just because it sorts first.
 */
export function defaultHighlight(results: ReadonlyArray<{ matchType: string }>): number {
  if (results.length === 1) return 0;
  const exact = results.filter((r) => r.matchType === "exact");
  return exact.length === 1 && results[0].matchType === "exact" ? 0 : -1;
}
