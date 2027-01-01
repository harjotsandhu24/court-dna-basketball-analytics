"use client";

import { displayArchetype } from "@/lib/archetypeRules";
import TeamLogo from "@/components/TeamLogo";
import Link from "@/components/AppLink";
import { useEffect, useState } from "react";
import PlayerPhoto from "@/components/PlayerPhoto";
import { loadCareer } from "@/lib/dataLoader";
import { plainCareerNote } from "@/lib/careerCallouts";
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
  const first = (list?.[0]?.player ?? "Dirk Nowitzki").split(" ")[0];
  const callout = list ? plainCareerNote(list, first) : null;
  const [hover, setHover] = useState<number | null>(null);
  const href = `/career/${CAREER_FEATURE.id}?season=${CAREER_FEATURE.season}`;
  const name = list?.[0]?.player ?? "Dirk Nowitzki";

  return (
    <section ref={ref} aria-labelledby="career-show-h" className="ix-card ix-feature min-w-0 rounded-3xl bg-arena-panel/60 p-4 sm:p-6" data-showcase="career">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Career Explorer</p>
      <h2 id="career-show-h" className="ix-title section-label mt-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>{first}&rsquo;s scoring, season by season</h2>
      <p className="mt-1 text-sm text-stone">{list ? `See how ${first}'s game changed across ${list.length} NBA seasons.` : "\u00a0"}</p>

      <div className="mt-4 flex items-end gap-4 [@media(max-width:17.5em)]:flex-wrap">
        {/* No box (owner, Dec 15): the cut-out stands on the card and fades out at the bottom. */}
        <span className="photo-fade-bottom shrink-0"><PlayerPhoto playerId={CAREER_FEATURE.id} name={name} team={CAREER_FEATURE.team} season={CAREER_FEATURE.season} size={150} shape="wide" rounded="lg" decorative bare /></span>
        <div className="min-w-0 pb-1">
          <p className="masthead font-display text-3xl leading-[0.92] text-ink sm:text-4xl">{name}</p>
          {/* Both lines are always rendered (blank while loading) so the card keeps its height when the data arrives. */}
          <p className="mt-1 text-sm text-stone tabular">{list ? `${list[0].season_label} – ${list[list.length - 1].season_label} · ${list.length} seasons` : "\u00a0"}</p>
          <p className="mt-1 text-sm text-ink-light">{feat ? <><TeamLogo abbrev={CAREER_FEATURE.team} season={CAREER_FEATURE.season} size={16} className="mr-1 align-[-3px]" />{feat.season_label}: <strong className="font-semibold text-ink tabular">{fmt1(feat.basic.pts)}</strong> PPG · {displayArchetype(feat)}</> : "\u00a0"}</p>
        </div>
      </div>

      {/* Bars: points per game each season, colored by that season's team. Each bar opens that exact season. */}
      <div className="mt-5">
        <p className="mb-1.5 flex justify-between text-[11px] text-stone"><span>Points per game</span><span className="tabular text-ink-light" aria-live="polite">{hover != null && list ? `${list[hover].season_label}: ${fmt1(list[hover].basic.pts)} PPG` : "\u00a0"}</span></p>
        {/* One structure for every state: the bar row and the label row keep their size while loading. */}
        <ul className={`flex h-36 items-end gap-[3px] sm:gap-1 ${list ? "" : "rounded-xl bg-arena-panel"} ${seasons === null ? "animate-pulse" : ""}`} aria-label={list ? `${name}'s points per game, one link per season` : "Loading career"}>
          {list?.map((s, i) => {
            const on = s.season === CAREER_FEATURE.season;
            const lit = hover === i;
            return (
              <li key={s.season} className="flex h-full min-w-0 flex-1">
                <Link
                  href={`/career/${CAREER_FEATURE.id}?season=${s.season}`}
                  className="ix-above career-bar group/bar flex h-full w-full flex-col items-center justify-end rounded-t-sm"
                  aria-label={`${s.season_label}, ${s.team}: ${fmt1(s.basic.pts)} points per game. Open this season.`}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  data-career-bar={s.season}
                >
                  {on && <span className="mb-1 rounded bg-court-orange px-1 text-[11px] font-bold leading-4 text-[#14100a] tabular">{fmt1(s.basic.pts)}</span>}
                  <span
                    className="block w-full rounded-t-sm transition-[opacity,background-color] duration-150"
                    style={{
                      height: `${Math.max(4, ((s.basic.pts ?? 0) / max) * 100)}%`,
                      background: on ? "var(--court-orange-bright)" : lit ? "#f4f1ea" : `color-mix(in srgb, ${teamColors(s.team)[0]} 60%, #e8ecf4)`,
                      opacity: on || lit ? 1 : 0.55,
                    }}
                  />
                </Link>
              </li>
            );
          })}
          {seasons === "error" && <li className="flex items-center gap-3 self-center p-4 text-sm text-stone-light">Couldn&rsquo;t load the career preview. <button type="button" className="ix-above btn btn-secondary min-h-11 px-4" onClick={() => setSeasons(null)}>Retry</button></li>}
        </ul>
        <div className="mt-1.5 flex h-4 justify-between text-[11px] leading-4 text-stone tabular">
          <span>{list?.[0].season_label}</span>
          <span className="text-court-orange-bright">{feat?.season_label}</span>
          <span>{list?.[list.length - 1].season_label}</span>
        </div>
      </div>
      <p className="mt-3 min-h-10 text-sm text-ink-light" data-career-note>{callout ?? "\u00a0"}</p>
      <span className="ix-cta mt-2 inline-flex min-h-11 items-center text-sm font-medium text-court-orange-bright" aria-hidden="true">Explore {name.split(" ")[0]}&rsquo;s career from {feat?.season_label ?? "2010-11"} <span className="ix-arrow ml-1">→</span></span>
      <Link href={href} className="ix-hit rounded-3xl" aria-label={`Explore ${name}'s career, opened at ${feat?.season_label ?? "2010-11"}`} />
    </section>
  );
}
