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
  if (weak) out.push("Not a close match: this season is farther from the game than the closest season is for 95% of normal games. It is the nearest season, not a lookalike.");
  const b = m.why.all.filter((r) => r.beyond).map((r, i) => (i ? r.label.toLowerCase() : r.label));
  if (b.length) out.push(`${b.join(" and ")} in this game ${b.length > 1 ? "are" : "is"} beyond any qualified season since 1996-97, so no season can be close on ${b.length > 1 ? "them" : "it"}.`);
  return out;
}

/** What the percentile means, plus the next closest season and whether it is a near-tie. Pure, for tests. */
export function percentileMeaning(m: Pick<MatchCard, "name" | "seasonLabel" | "resemblance" | "next">): string[] {
  const who = `${surname(m.name)}\u2019s ${m.seasonLabel}`;
  const out: string[] = [];
  if (m.resemblance != null) out.push(`This game looked more like ${who} season than ${m.resemblance}% of ${REFERENCE_LABEL} NBA games looked like that player\u2019s own season. It does not mean the two are ${m.resemblance}% alike.`);
  out.push(`Each game is compared with about 10,100 seasons, so a typical game\u2019s closest season scores around the ${ordinal(TYPICAL_CLOSEST_PCT)} percentile.`);
  if (m.next) {
    const p = m.next.resemblance != null ? ` (${ordinal(m.next.resemblance)})` : "";
    out.push(m.next.nearTie
      ? `${m.next.name}\u2019s ${m.next.seasonLabel}${p} is nearly as close: the gap is within what one game can measure, so treat the two as about equally close.${m.next.resemblance != null && m.next.resemblance === m.resemblance ? ` Both show the ${ordinal(m.resemblance)} because percentiles ${m.resemblance >= 99 ? "stop at the 99th" : "are rounded to whole numbers"}; this season is listed first because it is a little closer to this game.` : ""}`
      : `The next closest, ${m.next.name}\u2019s ${m.next.seasonLabel}${p}, is clearly farther.`);
  }
  return out;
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
            {percentileMeaning(m).map((t, i) => <p key={i} className={`mt-1.5 leading-relaxed ${i === 0 ? "text-sm text-ink-light" : "text-[13px] text-stone-light"}`} data-why-next={i === 2 ? (m.next?.nearTie ? "near-tie" : "clear") : undefined}>{t}</p>)}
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
