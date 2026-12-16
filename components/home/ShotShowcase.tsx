"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import ShotCourtPreview from "@/components/ShotCourtPreview";
import { MADE_COLOR, MISSED_COLOR } from "@/lib/courtColors";
import { findPlayerSeason, loadShotBaselines } from "@/lib/dataLoader";
import { loadBenchmark } from "@/components/ShootingDna";
import { shootingDnaSummary, shootingProfile, type ShootingDnaSummary } from "@/lib/shootingDna";
import ShootingDnaVisual from "@/components/ShootingDnaVisual";
import { decodeShots, loadPlayerShots, type Shot } from "@/lib/shotLocations";
import { seasonLabel } from "@/lib/config";
import { teamLabel } from "@/lib/format";
import { SHOT_FEATURE } from "@/lib/showcase";
import type { PlayerSeasonRecord } from "@/lib/types";
import { useNearView } from "./useNearView";

const pct = (m: number, a: number) => (a > 0 ? `${((m / a) * 100).toFixed(1)}%` : "—");

/** Shot Profiles on the homepage: one season's real shot chart, large, with the counts read from the same file. */
export default function ShotShowcase() {
  const [ref, near] = useNearView<HTMLElement>();
  const [data, setData] = useState<{ rec: PlayerSeasonRecord | null; shots: Shot[] } | "error" | null>(null);
  useEffect(() => {
    if (!near || data) return;
    Promise.all([findPlayerSeason(SHOT_FEATURE.id, SHOT_FEATURE.season), loadPlayerShots(SHOT_FEATURE.id, SHOT_FEATURE.season)])
      .then(([rec, f]) => setData({ rec, shots: decodeShots(f) }))
      .catch(() => setData("error"));
  }, [near, data]);

  // Shooting DNA's headline for the same season (the Shot Profiles summary, same rules and data; nothing recalculated
  // differently here). Shown only when the season qualifies ("ok"); otherwise the preview simply leaves it out.
  const [dna, setDna] = useState<ShootingDnaSummary | null>(null);
  useEffect(() => {
    if (!data || data === "error" || !data.rec) return;
    const rec = data.rec;
    let live = true;
    Promise.all([loadBenchmark(SHOT_FEATURE.season).catch(() => null), loadShotBaselines().catch(() => null)]).then(([bench, baselines]) => {
      if (!live) return;
      const league = baselines?.seasons[String(SHOT_FEATURE.season)]?.shots ?? null;
      const s = shootingDnaSummary({ shots: data.shots, seasonLabel: seasonLabel(SHOT_FEATURE.season), trustedFga: rec.shot_dna.locations?.trusted_fga ?? null, bench, league });
      if (s.status === "ok") setDna(s);
    });
    return () => { live = false; };
  }, [data]);

  const ok = data && data !== "error" ? data : null;
  const name = ok?.rec?.player ?? "Damian Lillard";
  const shots = ok?.shots ?? null;
  const att = shots?.length ?? 0;
  const made = shots?.filter((s) => s.made).length ?? 0;
  const threes = shots?.filter((s) => s.three) ?? [];
  const threesMade = threes.filter((s) => s.made).length;
  const deep = shots?.filter((s) => s.zone === "x3d") ?? [];
  const href = `/shots?player=${SHOT_FEATURE.id}&season=${SHOT_FEATURE.season}`;

  return (
    <section ref={ref} aria-labelledby="shot-show-h" className="ix-card ix-feature min-w-0 rounded-3xl bg-arena-panel/60 p-4 sm:p-6" data-showcase="shots">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-center">
        <div className="relative min-w-0">
          <ShotCourtPreview shots={shots} season={SHOT_FEATURE.season} label={shots ? `${name}'s ${att.toLocaleString("en-US")} recorded shots in ${seasonLabel(SHOT_FEATURE.season)}: ${made} made, ${att - made} missed` : "Loading shot chart"} />
          {!shots && (
            <div className={`ix-above absolute inset-0 flex items-center justify-center text-sm text-stone-light ${data === "error" ? "" : "animate-pulse"}`}>
              {data === "error" ? <>Couldn&rsquo;t load the shot chart. <button type="button" className="ix-above btn btn-secondary ml-3 min-h-11 px-4" onClick={() => setData(null)}>Retry</button></> : null}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Shot Profiles</p>
          <h2 id="shot-show-h" className="ix-title section-label mt-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Where players take their shots</h2>
          <p className="mt-1 text-sm text-stone">See where NBA players shoot, make and miss.</p>
          <div className="mt-5 flex items-center gap-3">
            <div className="photo-fade-bottom relative w-20 shrink-0">
              <PlayerPhoto playerId={SHOT_FEATURE.id} name={name} team={SHOT_FEATURE.team} season={SHOT_FEATURE.season} size={80} rounded="lg" decorative fluid preferCutout bare />
            </div>
            <div className="min-w-0">
              <p className="masthead font-display text-3xl leading-none text-ink">{name}</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-stone"><TeamLogo abbrev={SHOT_FEATURE.team} season={SHOT_FEATURE.season} size={18} /><span className="tabular">{seasonLabel(SHOT_FEATURE.season)}</span> · {teamLabel(SHOT_FEATURE.team)}</p>
            </div>
          </div>
          {dna && ok && (
            <div className="mt-5 rounded-2xl bg-arena-bg/50 p-4 ring-1 ring-white/5" data-showcase-shooting-dna>
              <p className="font-display text-xl uppercase italic tracking-wide text-ink">Shooting DNA<span aria-hidden="true" className="ml-1.5 text-court-orange">/</span></p>
              <div className="mt-2"><ShootingDnaVisual summary={dna} profile={shootingProfile(ok.shots)} playerName={name} compact /></div>
              <Link href={`${href}#shooting-dna`} className="ix-above btn btn-primary mt-4 inline-flex min-h-11 w-full items-center justify-center px-5 text-sm sm:w-auto" data-showcase-shooting-link>Explore full Shooting DNA <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>
            </div>
          )}
          {/* Every number below is counted from the same shot file the court draws. */}
          <dl className="mt-5 grid grid-cols-3 gap-3 text-center" data-shot-stats>
            <div className="rounded-xl bg-arena-bg/60 px-2 py-2.5"><dt className="text-[11px] text-stone">Shots</dt><dd className="font-display text-2xl text-ink tabular">{shots ? att.toLocaleString("en-US") : " "}</dd></div>
            <div className="rounded-xl bg-arena-bg/60 px-2 py-2.5"><dt className="text-[11px] text-stone">From three</dt><dd className="font-display text-2xl text-ink tabular">{shots ? pct(threesMade, threes.length) : " "}</dd></div>
            <div className="rounded-xl bg-arena-bg/60 px-2 py-2.5"><dt className="text-[11px] text-stone">Deep threes</dt><dd className="font-display text-2xl text-ink tabular">{shots ? deep.length : " "}</dd></div>
          </dl>
          <p className="mt-2 text-xs text-stone">Deep threes: 30 feet or farther, the same line the full profile uses.</p>
          <p className="mt-4 flex items-center gap-4 text-xs text-stone-light" aria-hidden="true">
            <span className="inline-flex items-center gap-1.5"><svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4" fill={MADE_COLOR} /></svg>Made</span>
            <span className="inline-flex items-center gap-1.5"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke={MISSED_COLOR} strokeWidth="2" strokeLinecap="round" /></svg>Missed</span>
          </p>
          <span className="ix-cta mt-4 inline-flex min-h-11 items-center text-sm font-medium text-court-orange-bright" aria-hidden="true">Explore {name.split(" ")[0]}&rsquo;s shot profile <span className="ix-arrow ml-1">→</span></span>
        </div>
      </div>
      <Link href={href} className="ix-hit rounded-3xl" aria-label={`Explore ${name}'s ${seasonLabel(SHOT_FEATURE.season)} shot profile`} />
    </section>
  );
}
