"use client";

import { useEffect, useState } from "react";
import { loadShotBaselines } from "@/lib/dataLoader";
import { decodeShots, loadPlayerShots } from "@/lib/shotLocations";
import { ACCURACY_Z, CORNER_Y_MAX, MIN_COMPARE_FGA, MIN_SUMMARY_FGA, MIN_THREES, MIN_ZONE_FGA, shootingDnaSummary, type SeasonBenchmark, type ShootingDnaSummary } from "@/lib/shootingDna";

/**
 * Shooting DNA summary for Shot Profiles (V1, owner-approved Dec 14, 2026): one headline and two to four observations
 * from the player's located shots, with a short "How this is calculated". Reads the same shot file as the court (the
 * loader is cached, so nothing is fetched twice) and never changes the court, its zones or its tooltip.
 */
const benchCache = new Map<number, Promise<SeasonBenchmark>>();
export function loadBenchmark(season: number): Promise<SeasonBenchmark> {
  const hit = benchCache.get(season);
  if (hit) return hit;
  const p = fetch(`/data/shooting_dna/${season}.json`).then((r) => {
    if (!r.ok) throw new Error(`benchmark ${r.status}`);
    return r.json() as Promise<SeasonBenchmark>;
  });
  benchCache.set(season, p);
  p.catch(() => benchCache.delete(season));
  return p;
}

const TAG_CLASS: Record<string, string> = {
  selection: "text-court-orange-bright",
  scoring: "text-court-orange-bright",
  threes: "text-court-orange-bright",
  accuracy: "text-emerald-300",
};

export default function ShootingDna({ playerId, season, seasonLabel, trustedFga }: { playerId: string; season: number; seasonLabel: string; trustedFga: number | null }) {
  const key = `${season}/${playerId}`;
  const [state, setState] = useState<{ key: string; summary?: ShootingDnaSummary; failed?: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([loadPlayerShots(playerId, season), loadBenchmark(season).catch(() => null), loadShotBaselines().catch(() => null)])
      .then(([file, bench, baselines]) => {
        if (!live) return;
        const league = baselines?.seasons[String(season)]?.shots ?? null;
        setState({ key, summary: shootingDnaSummary({ shots: decodeShots(file), seasonLabel, trustedFga, bench, league }) });
      })
      .catch(() => live && setState({ key, failed: true }));
    return () => { live = false; };
  }, [key, playerId, season, seasonLabel, trustedFga]);

  const cur = state?.key === key ? state : null;
  // Arriving from a "Shooting DNA" link (homepage, #shooting-dna): the section only exists once its data loads, so the
  // browser's own jump can miss it; scroll once when it appears.
  const ready = !!cur?.summary;
  useEffect(() => {
    if (ready && typeof window !== "undefined" && window.location.hash === "#shooting-dna") document.getElementById("shooting-dna")?.scrollIntoView({ block: "start" });
  }, [ready]);
  if (cur?.failed) return null; // the court shows its own load error; a second message adds nothing
  const s = cur?.summary;

  return (
    <section id="shooting-dna" className="scroll-mt-24 rounded-3xl bg-arena-panel/60 px-4 pb-2 pt-3.5 sm:p-5 sm:pb-3" aria-labelledby="shooting-dna-h" data-shooting-dna data-status={s?.status ?? "loading"}>
      <h2 id="shooting-dna-h" className="flex items-baseline justify-between gap-3">
        <span className="font-display text-xl tracking-wide text-ink">Shooting DNA</span>
        <span className="text-xs text-stone tabular">{seasonLabel}</span>
      </h2>
      {!s ? (
        <div className="mt-3 space-y-2" role="status" aria-label="Loading Shooting DNA">
          <div className="h-5 w-11/12 animate-pulse rounded bg-arena-bg/70" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-arena-bg/70" />
        </div>
      ) : (
        <>
          {s.kicker && <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-court-orange-bright" data-shooting-kicker>{s.kicker}</p>}
          <p className="mt-1 text-[1.05rem] font-semibold leading-snug text-ink" data-shooting-headline>{s.headline}</p>
          {s.observations.length > 0 && (
            <ul className="mt-2.5 space-y-1.5 border-t border-white/5 pt-2.5" data-shooting-observations>
              {s.observations.map((o) => (
                <li key={o.tag + o.text} className="text-[13px] leading-snug text-ink-light" data-shooting-observation={o.kind}>
                  <span className={`mr-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] ${TAG_CLASS[o.kind]}`}>{o.tag}</span>
                  {o.text}
                </li>
              ))}
            </ul>
          )}
          <details className="mt-1 text-xs leading-relaxed text-stone-light" data-shooting-method>
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-ink-light underline decoration-dotted underline-offset-4">How this is calculated</summary>
            {s.details.length > 0 && (
              <>
                <p className="mt-1 font-semibold text-ink-light">The numbers</p>
                <ul className="mt-1 list-disc space-y-1.5 pl-4" data-shooting-details>
                  {s.details.map((d) => <li key={d}>{d}</li>)}
                </ul>
                <p className="mt-3 font-semibold text-ink-light">The rules</p>
              </>
            )}
            <ul className="mt-1 list-disc space-y-1.5 pl-4">
              <li>Shot areas use the court&rsquo;s zones, by distance from the basket: within 10 ft (0&ndash;3 and 3&ndash;10 ft), mid-range (two-pointers from 10 ft to the 3-point line) and three-pointers (as recorded). Each shot counts once.</li>
              <li>
                Comparisons are with players from the same season who have {MIN_COMPARE_FGA}+ located shots
                {s.compareGroup ? <> ({s.compareGroup.players} players in {seasonLabel})</> : null}, so every era is compared with its own league. A tendency is called unusual at a higher share than 90% of them, or a lower share than 90% of them. He is one of the group.
              </li>
              <li>Corner threes are threes taken below the break, where the line runs straight (at most {(CORNER_Y_MAX / 10).toFixed(1)} ft above the hoop); compared once he has {MIN_THREES}+ threes.</li>
              <li>Field-goal points count made twos and threes; free throws aren&rsquo;t included.</li>
              <li>An accuracy note needs {MIN_ZONE_FGA}+ attempts in a zone and a rate at least {ACCURACY_Z} standard errors above the league&rsquo;s for that zone that season. Luck alone would clear that bar about once in 160 tries per zone, or roughly once in 30 across all the zones checked, so it is good evidence, not proof. Threes from 30+ ft are left out because heaves can&rsquo;t be separated. Only the strongest zone is shown.</li>
              <li>The top line is the most distinctive supported fact: a shot-area share beyond the 95th (or below the 5th) percentile first, then an accuracy note, then an unusual corner share, then a share beyond the 90th/10th percentile; otherwise his most common shot area. The rows below don&rsquo;t repeat its number.</li>
              <li>Under {MIN_SUMMARY_FGA} located shots there is no summary; under {MIN_COMPARE_FGA}, only where his shots came from.</li>
              <li>Shot locations can&rsquo;t show defense, shot difficulty or why a shot was taken, so nothing here says so.</li>
              {s.withheld.map((w) => <li key={w} data-shooting-withheld>{w}</li>)}
              {s.coverageNote && <li data-shooting-coverage>{s.coverageNote}</li>}
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
