import type { MatchCard } from "@/lib/gameMatch/live";
import type { WhyRow } from "@/lib/gameMatch/model";
import { ordinal, REFERENCE_LABEL } from "@/lib/gameMatch/strength";
import { surname } from "@/lib/names";

/**
 * The median closest-match percentile of an ordinary game on held-out data (gsr-8, research/game_match_audit/results/
 * gsr8.json, medianClosestPct.ordinary): what a typical game's best match scores, so a visitor can place this one.
 */
export const TYPICAL_CLOSEST_PCT = 97;

/** "Why this match?" read-with-care lines, from the model's own flags only. Pure, so the wording can be tested. */
export function whyCautions(m: Pick<MatchCard, "why">, weak: boolean): string[] {
  const out: string[] = [];
  // The rarity of a weak match is stated once, above the card (lowRarityLine); here only what it means for the comparison.
  if (weak) out.push("Not a close match: this is the nearest season, not a lookalike.");
  // Outside the range is not the same as far from it (owner, Dec 30 19:32): a stat can be past every season average and
  // still be one of the closest measures, as Flagg's scoring rate is to Embiid's 2023-24.
  const join = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0]);
  const rows = m.why.all.filter((r) => r.beyond);
  const near = new Set((m.why.close ?? []).map((r) => r.feature));
  if (rows.length) {
    const nearRows = rows.filter((r) => near.has(r.feature));
    out.push(`${join(rows.map((r, i) => (i ? r.label.toLowerCase() : r.label)))} in this game went past every qualified season average since 1996-97, so no season matches ${rows.length > 1 ? "them" : "it"} exactly.${nearRows.length ? ` ${join(nearRows.map((r, i) => (i ? r.label.toLowerCase() : r.label)))} ${nearRows.length > 1 ? "are" : "is"} still among the closest measures here: outside the range, but not far from it.` : ""}`);
  }
  return out;
}

/**
 * What the percentile means, short (owner brief, Dec 30 2026, section 6): the main lines, the next closest season (a
 * near-tie in one line), and the full definition for the expandable "Full definition". Pure, for tests.
 */
export function percentileMeaning(m: Pick<MatchCard, "name" | "seasonLabel" | "resemblance" | "next">, weak = false, gameName = "this player"): { main: string[]; next: string | null; detail: string[] } {
  const who = `${surname(m.name)}\u2019s ${m.seasonLabel}`;
  const p = m.resemblance;
  const main: string[] = [];
  if (p != null) {
    if (weak) main.push(`${who} was the closest available season, but still a weak comparison for ${gameName}\u2019s game.`, `The percentile measures historical similarity against our benchmark games. It doesn\u2019t measure how well ${gameName} played, and doesn\u2019t mean the two are ${p}% alike.`);
    else main.push(`This game looked more like ${who} than ${p}% of ${REFERENCE_LABEL} NBA games looked like that player\u2019s own season.`, `It measures historical similarity, not how well ${gameName} played, and doesn\u2019t mean the two are ${p}% alike.`);
  }
  let next: string | null = null;
  if (m.next) next = m.next.nearTie ? `${m.next.name}\u2019s ${m.next.seasonLabel} season is nearly as close.` : `The next closest, ${m.next.name}\u2019s ${m.next.seasonLabel}${m.next.resemblance != null ? ` (${ordinal(m.next.resemblance)})` : ""}, is clearly farther.`;
  const detail = [
    `The benchmark: how far 4,795 real ${REFERENCE_LABEL} games sat from their own player\u2019s season (fitted on half the players and checked on 4,985 games of the others). The ${p != null ? ordinal(p) : "Nth"} percentile means this game sat closer to ${who} than that share of those games sat to their own season; the 50th is a normal night.`,
    `Each game is compared with about 10,100 seasons since 1996-97, so a typical qualifying game\u2019s closest season scores around the ${ordinal(TYPICAL_CLOSEST_PCT)} percentile.${weak ? " A closest season below the 52nd percentile is not counted as a match." : ""}`,
  ];
  if (m.next?.nearTie && m.next.resemblance != null && m.next.resemblance === p) detail.push(`Both show the ${ordinal(p!)} because percentiles ${p! >= 99 ? "stop at the 99th" : "are rounded to whole numbers"}; ${who} is listed first because it is a little closer to this game.`);
  if (m.next?.nearTie) detail.push("\u201cNearly as close\u201d means the gap is within what one game can measure.");
  return { main, next, detail };
}

function Row({ r, sub }: { r: WhyRow; sub: string }) {
  return (
    <li className="flex items-center justify-between gap-4 border-b border-white/5 py-2.5" data-why-row={r.feature}>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{r.label}</span>
        <span className="block text-xs leading-snug text-stone">{sub}</span>
      </span>
      <span className="shrink-0 whitespace-nowrap text-[15px] font-semibold tabular">
        <span className="text-court-orange-bright">{r.game}</span> <span className="text-xs font-normal text-stone">vs</span> <span className="text-[var(--series-b)]">{r.season}</span>
      </span>
    </li>
  );
}

/**
 * "Why this match?" (owner-approved design, Dec 30): shared tendencies and close numbers beside the meaningful
 * differences, what the percentile means, and read-with-care notes; on surfaces without Game DNA's chart, every measure
 * with its share of the distance one more tap away. Generated only from the model's inputs for the selected match.
 */
export default function WhyThisMatch({ m, playerName, weak = false, defaultOpen = false, showAll = true }: { m: MatchCard; playerName?: string; weak?: boolean; defaultOpen?: boolean; showAll?: boolean }) {
  const why = m.why;
  if (!why) return null;
  const gameShort = playerName ? surname(playerName) : "This game";
  const seasonShort = surname(m.name);
  const cautions = whyCautions(m, weak);
  const maxShare = Math.max(...why.all.map((r) => r.share), 0.01);
  return (
    <details className="group/why mt-4 overflow-hidden rounded-2xl border border-line bg-arena-bg/40" open={defaultOpen} data-why-match>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 bg-arena-panel/60 px-4 py-3 text-base font-semibold text-ink sm:px-5 sm:text-lg [&::-webkit-details-marker]:hidden">
        {/* A nearest season past the quality bound is not called a match (owner, Dec 30). */}
        <span>{weak ? "Why this season?" : "Why this match?"}</span>
        <span className="text-sm font-semibold text-court-orange-bright"><span className="group-open/why:hidden">Read more</span><span className="hidden group-open/why:inline">Hide</span></span>
      </summary>
      <div className="space-y-5 px-4 pb-5 pt-3 sm:px-5">
        <p className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs font-semibold" data-why-legend>
          <span className="text-court-orange-bright">{gameShort}&rsquo;s game</span>
          <span className="text-[var(--series-b)]">{seasonShort}&rsquo;s {m.seasonLabel} season</span>
        </p>
        <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
          <div className="min-w-0">
            <p className="border-t-2 border-[#8fd6b4] pt-2 text-xs font-bold uppercase tracking-[0.08em] text-[#8fd6b4]">Shared tendencies</p>
            {why.tendencies.length === 0 && <p className="mt-2 text-sm text-stone" data-why-none="tendencies">No measure stands out for both players.</p>}
            <ul>{why.tendencies.map((r) => <Row key={r.feature} r={r} sub={r.note} />)}</ul>
            {why.close.length > 0 && (
              <>
                <p className="mt-4 text-xs font-bold uppercase tracking-[0.08em] text-stone-light">Close numbers</p>
                <ul>{why.close.map((r) => <Row key={r.feature} r={r} sub={r.sub} />)}</ul>
              </>
            )}
          </div>
          <div className="min-w-0">
            <p className="border-t-2 border-[#f0a6a6] pt-2 text-xs font-bold uppercase tracking-[0.08em] text-[#f0a6a6]">Meaningful differences</p>
            {why.differences.length === 0 && <p className="mt-2 text-sm text-stone" data-why-none="differences">No single measure carries a large share of the gap.</p>}
            <ul>{why.differences.map((r) => <Row key={r.feature} r={r} sub={r.note} />)}</ul>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-line bg-arena-panel/40 px-4 py-3" data-why-percentile>
            <p className="text-sm font-semibold text-ink">{m.resemblance != null ? `What does the ${ordinal(m.resemblance)} percentile mean?` : "What the match means"}</p>
            {(() => {
              const pm = percentileMeaning(m, weak, playerName ? surname(playerName) : "the player");
              return (
                <>
                  {pm.main.map((t, i) => <p key={i} className={`mt-1.5 leading-relaxed ${i === 0 ? "text-sm text-ink-light" : "text-[13px] text-stone-light"}`}>{t}</p>)}
                  {pm.next && <p className="mt-1.5 text-[13px] leading-relaxed text-stone-light" data-why-next={m.next?.nearTie ? "near-tie" : "clear"}>{pm.next}</p>}
                  <details className="mt-2 text-[12.5px] leading-relaxed text-stone" data-why-definition>
                    <summary className="disclosure-toggle">Full definition</summary>
                    {pm.detail.map((t, i) => <p key={i} className="mt-1.5">{t}</p>)}
                  </details>
                </>
              );
            })()}
          </div>
          {cautions.length > 0 && (
            <div className="rounded-xl border border-court-orange/40 bg-court-orange/10 px-4 py-3" data-why-cautions>
              <p className="text-sm font-semibold text-court-orange-bright">Read with care</p>
              {cautions.map((t, i) => <p key={i} className="mt-1.5 text-sm leading-relaxed text-ink-light">{t}</p>)}
            </div>
          )}
        </div>
        {showAll ? (
          <details className="group/all border-t border-white/5" data-why-all>
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between py-2 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
              <span>See all 10 metrics and how the distance adds up</span>
              <span className="text-court-orange-bright"><span className="group-open/all:hidden">Show</span><span className="hidden group-open/all:inline">Hide</span></span>
            </summary>
            <div className="grid grid-cols-[minmax(0,1.4fr)_4rem_4rem_3rem] gap-x-3 border-b border-white/5 pb-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-stone sm:grid-cols-[minmax(0,1.4fr)_4.5rem_4.5rem_minmax(0,1fr)_3rem]">
              <span>Metric</span><span className="text-right text-court-orange-bright">{gameShort}</span><span className="text-right text-[var(--series-b)]">{seasonShort}</span><span className="hidden sm:block">Share of distance</span><span className="text-right">Share</span>
            </div>
            <ul>
              {why.all.map((r) => (
                <li key={r.feature} className="grid grid-cols-[minmax(0,1.4fr)_4rem_4rem_3rem] items-center gap-x-3 border-b border-white/5 py-2 text-[13px] sm:grid-cols-[minmax(0,1.4fr)_4.5rem_4.5rem_minmax(0,1fr)_3rem] sm:text-sm" data-why-share={r.feature}>
                  <span className="min-w-0 font-semibold text-ink-light">{r.label}{r.beyond && <span className="ml-1.5 text-[10px] font-bold uppercase tracking-[0.05em] text-court-orange-bright" data-why-beyond>Beyond any season</span>}</span>
                  <span className="text-right text-court-orange-bright tabular">{r.game}</span>
                  <span className="text-right text-[var(--series-b)] tabular">{r.season}</span>
                  <span className="hidden h-1.5 rounded-full bg-white/10 sm:block" aria-hidden="true"><span className="block h-1.5 rounded-full bg-court-orange" style={{ width: `${Math.max(1, Math.round((100 * r.share) / maxShare))}%` }} /></span>
                  <span className="text-right text-stone-light tabular">{Math.round(100 * r.share)}%</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-stone">{distanceMethod()}</p>
          </details>
        ) : (
          <p className="text-xs leading-relaxed text-stone" data-why-chart-pointer>All ten measures, with each one&rsquo;s share of the distance, are in the chart below. {distanceMethod()}</p>
        )}
      </div>
    </details>
  );
}

export function distanceMethod(): string {
  return "The distance adds up each measure\u2019s gap, with the game on its own season\u2019s scale and the past season on its own, divided by how precisely one game measures it. Share is each measure\u2019s part of that total; a small share means a close fit on that measure. Values more than two and a half standard deviations from their era\u2019s average are compressed so one extreme number can\u2019t drown out the rest.";
}
