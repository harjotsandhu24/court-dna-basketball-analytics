export function fmt1(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  return v.toFixed(1);
}

export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return "—";
  return nonzeroPct(v, digits);
}

/**
 * A share or rate as a percentage (owner, Dec 29): a value that isn't zero never reads as 0%. If it would round to zero at
 * the requested precision it gets one decimal (5 of 1,559 shots: 0.3%), and below 0.05% it reads "<0.1%".
 */
export function nonzeroPct(v: number, digits = 0): string {
  const s = (v * 100).toFixed(digits);
  if (v > 0 && Number(s) === 0) return v >= 0.0005 ? `${(v * 100).toFixed(1)}%` : "<0.1%";
  return `${s}%`;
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
