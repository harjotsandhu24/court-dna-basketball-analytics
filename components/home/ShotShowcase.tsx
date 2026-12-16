"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import ShotCourtPreview from "@/components/ShotCourtPreview";
import { MADE_COLOR, MISSED_COLOR } from "@/lib/courtColors";
import { decodeShots, loadPlayerShots, type Shot } from "@/lib/shotLocations";
import { SEASON_MIN, seasonLabel } from "@/lib/config";
import { teamLabel } from "@/lib/format";
import { SHOT_MATCH_FEATURE } from "@/lib/showcase";
import { explainMatch, type PatternFile } from "@/lib/shotPatterns";
import { loadPatternFile } from "@/lib/shotPatternsData";
import { matchEyebrow, PatternBand } from "@/components/shooting/SeasonShootingDna";
import { useNearView } from "./useNearView";

const A = SHOT_MATCH_FEATURE.a, B = SHOT_MATCH_FEATURE.b;

/**
 * Shot Profiles on the homepage (owner, Dec 15, Phase C): the historical shooting comparison is the preview's centre.
 * Klay Thompson 2015-16 and his closest shot pattern, Buddy Hield 2018-19: both seasons' real shot charts side by side,
 * the two players, the shooting percentile and one reason, all read at view time from the same files Shot Profiles uses.
 */
export default function ShotShowcase() {
  const [ref, near] = useNearView<HTMLElement>();
  const [data, setData] = useState<{ a: Shot[]; b: Shot[]; file: PatternFile } | "error" | null>(null);
  useEffect(() => {
    if (!near || data) return;
    Promise.all([loadPlayerShots(A.id, A.season), loadPlayerShots(B.id, B.season), loadPatternFile(A.id, A.season)])
      .then(([fa, fb, file]) => {
        if (!file) throw new Error("no pattern file");
        setData({ a: decodeShots(fa), b: decodeShots(fb), file });
      })
      .catch(() => setData("error"));
  }, [near, data]);
  const ok = data && data !== "error" ? data : null;
  const me = ok?.file.player, m = ok?.file.matches[0];
  const why = useMemo(() => (me && m ? explainMatch(me, m) : null), [me, m]);
  const nameA = me?.name ?? "Klay Thompson", nameB = m?.name ?? "Buddy Hield";
  const href = `/shots?player=${A.id}&season=${A.season}`;

  return (
    <section ref={ref} aria-labelledby="shot-show-h" className="ix-card ix-feature min-w-0 rounded-3xl bg-arena-panel/60 p-4 sm:p-6" data-showcase="shots">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center">
        <div className="relative min-w-0">
          <div className="grid grid-cols-2 gap-2 sm:gap-3" data-showcase-courts>
            {([[A, ok?.a ?? null, nameA, me], [B, ok?.b ?? null, nameB, m]] as const).map(([f, shots, name, prof]) => (
              <figure key={f.id} className="min-w-0">
                <ShotCourtPreview shots={shots} season={f.season} label={shots ? `${name}'s ${shots.length.toLocaleString("en-US")} recorded shots in ${seasonLabel(f.season)}` : "Loading shot chart"} />
                <figcaption className="mt-1.5 min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-ink sm:text-sm">{name} {seasonLabel(f.season)}</span>
                  <span className="block text-[11px] text-stone tabular sm:text-xs">{prof ? `${prof.n.toLocaleString("en-US")} shots · ${prof.per36.toFixed(1)} per 36 min` : " "}</span>
                </figcaption>
              </figure>
            ))}
          </div>
          {!ok && (
            <div className={`ix-above absolute inset-0 flex items-center justify-center text-sm text-stone-light ${data === "error" ? "" : "animate-pulse"}`}>
              {data === "error" ? <>Couldn&rsquo;t load the shot charts. <button type="button" className="ix-above btn btn-secondary ml-3 min-h-11 px-4" onClick={() => setData(null)}>Retry</button></> : null}
            </div>
          )}
          <p className="mt-2 flex items-center gap-4 text-xs text-stone-light" aria-hidden="true">
            <span className="inline-flex items-center gap-1.5"><svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4" fill={MADE_COLOR} /></svg>Made</span>
            <span className="inline-flex items-center gap-1.5"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke={MISSED_COLOR} strokeWidth="2" strokeLinecap="round" /></svg>Missed</span>
            <span>Same court and scale for both.</span>
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Shot Profiles</p>
          <h2 id="shot-show-h" className="ix-title section-label mt-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Who else shot like him?</h2>
          <p className="mt-1 text-sm text-stone">Every season&rsquo;s shot locations since {seasonLabel(SEASON_MIN)}, and the closest shooting patterns among them.</p>
          <div className="mt-5 flex items-center gap-3">
            <div className="photo-fade-bottom relative w-16 shrink-0">
              <PlayerPhoto playerId={A.id} name={nameA} team={A.team} season={A.season} size={64} rounded="lg" decorative fluid preferCutout bare />
            </div>
            <div className="min-w-0">
              <p className="masthead font-display text-2xl leading-none text-ink sm:text-3xl">{nameA}</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-stone"><TeamLogo abbrev={A.team} season={A.season} size={18} /><span className="tabular">{seasonLabel(A.season)}</span> · {teamLabel(A.team)}</p>
            </div>
          </div>
          <div className="ix-above mt-4" data-showcase-shot-match>
            {m ? <PatternBand p={m} weak={false} eyebrow={matchEyebrow(ok!.file.pct)} href={`${href}#shooting-dna`} /> : <div className="h-[9.5rem] animate-pulse rounded-2xl bg-arena-bg/50" />}
          </div>
          {why && <p className="mt-3 text-[14.5px] leading-snug text-ink-light" data-showcase-shot-reason>{why.match[0]} {why.volume}</p>}
          <Link href={`${href}#shooting-dna`} className="ix-above btn btn-primary mt-4 inline-flex min-h-11 w-full items-center justify-center px-5 text-sm sm:w-auto" data-showcase-shooting-link>Explore full Shooting DNA <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>
          <p className="mt-2 text-xs text-stone">Shooting percentile: how close two shot patterns are (where they shot and how often), not shooting skill.</p>
        </div>
      </div>
      <Link href={href} className="ix-hit rounded-3xl" aria-label={`Explore ${nameA}'s ${seasonLabel(A.season)} shot profile`} />
    </section>
  );
}
