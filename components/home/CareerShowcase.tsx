"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import { loadCareer } from "@/lib/dataLoader";
import { careerCallouts } from "@/lib/careerCallouts";
import { fmt1 } from "@/lib/format";
import { teamColors } from "@/lib/teamColors";
import { CAREER_FEATURE } from "@/lib/showcase";
import type { PlayerSeasonRecord } from "@/lib/types";
import { useNearView } from "./useNearView";

/** One career as a points-per-game timeline from the real career file, with the featured season called out. */
export default function CareerShowcase() {
  const [ref, near] = useNearView<HTMLElement>();
  const [seasons, setSeasons] = useState<PlayerSeasonRecord[] | "error" | null>(null);
  useEffect(() => {
    if (!near || seasons) return;
    loadCareer(CAREER_FEATURE.id).then(setSeasons).catch(() => setSeasons("error"));
  }, [near, seasons]);

  const list = Array.isArray(seasons) ? seasons : null;
  const feat = list?.find((s) => s.season === CAREER_FEATURE.season) ?? null;
  const max = list ? Math.max(1, ...list.map((s) => s.basic.pts ?? 0)) : 1;
  const callout = list ? careerCallouts(list)[0] : null;
  const href = `/career/${CAREER_FEATURE.id}?season=${CAREER_FEATURE.season}`;
  const name = list?.[0]?.player ?? "Dirk Nowitzki";

  return (
    <section ref={ref} aria-labelledby="career-show-h" className="min-w-0 rounded-3xl bg-arena-panel/60 p-4 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Career Explorer</p>
      <h2 id="career-show-h" className="section-label mt-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>How his game developed</h2>

      <div className="mt-4 flex items-end gap-4">
        <PlayerPhoto playerId={CAREER_FEATURE.id} name={name} team={CAREER_FEATURE.team} size={150} shape="wide" rounded="lg" decorative />
        <div className="min-w-0 pb-1">
          <p className="masthead font-display text-3xl leading-[0.92] text-ink sm:text-4xl">{name}</p>
          {list && <p className="mt-1 text-sm text-stone tabular">{list[0].season_label} – {list[list.length - 1].season_label} · {list.length} seasons</p>}
          {feat && <p className="mt-1 text-sm text-ink-light">{feat.season_label}: <strong className="font-semibold text-ink tabular">{fmt1(feat.basic.pts)}</strong> PPG · {feat.archetype}</p>}
        </div>
      </div>

      {/* Bars: points per game each season, colored by that season's team; the featured season is outlined */}
      <div className="mt-5" role="img" aria-label={list ? `${name}'s points per game by season: ${list.map((s) => `${s.season_label} ${fmt1(s.basic.pts)}`).join(", ")}` : "Loading career"}>
        {list ? (
          <>
            <div className="flex h-36 items-end gap-[3px] sm:gap-1">
              {list.map((s) => {
                const on = s.season === CAREER_FEATURE.season;
                return (
                  <div key={s.season} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                    {on && <span className="mb-1 rounded bg-court-orange px-1 text-[11px] font-bold leading-4 text-[#14100a] tabular">{fmt1(s.basic.pts)}</span>}
                    <span
                      className="block w-full rounded-t-sm"
                      style={{
                        height: `${Math.max(4, ((s.basic.pts ?? 0) / max) * 100)}%`,
                        background: on ? "var(--court-orange-bright)" : `color-mix(in srgb, ${teamColors(s.team)[0]} 60%, #e8ecf4)`,
                        opacity: on ? 1 : 0.55,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-stone tabular">
              <span>{list[0].season_label}</span>
              <span className="text-court-orange-bright">{feat?.season_label}</span>
              <span>{list[list.length - 1].season_label}</span>
            </div>
          </>
        ) : (
          <div className={`h-40 rounded-xl bg-arena-panel ${seasons === "error" ? "" : "animate-pulse"}`}>
            {seasons === "error" && <p className="p-4 text-sm text-stone-light">Couldn&rsquo;t load the career preview.</p>}
          </div>
        )}
      </div>
      {callout && <p className="mt-3 text-sm text-ink-light">{callout}.</p>}
      <Link href={href} className="link-accent mt-2 inline-flex min-h-11 items-center text-sm">Explore {name.split(" ")[0]}&rsquo;s career from {feat?.season_label ?? "2010-11"} <span aria-hidden="true" className="ml-1">→</span></Link>
    </section>
  );
}
