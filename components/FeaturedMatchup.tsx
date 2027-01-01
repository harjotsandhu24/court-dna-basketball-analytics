"use client";

import { displayArchetype, sharedArchetypeLine as archetypeLine } from "@/lib/archetypeRules";
import Link from "@/components/AppLink";
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import TeamLogo from "@/components/TeamLogo";
import PlayerPhoto from "@/components/PlayerPhoto";
import { pairColors, seriesVars } from "@/lib/teamChartColors";
import { findPlayerSeason } from "@/lib/dataLoader";
import { similarityIndex } from "@/lib/similarity";
import { styleMatchBand } from "@/lib/styleMatchScale";
import { explainMatch, shortNames } from "@/lib/explain";
import { TRAIT_DIMENSIONS } from "@/lib/config";
import { DIMENSION_DISPLAY_LABEL } from "@/lib/courtPrint";
import { teamColors } from "@/lib/teamColors";
import { teamLabel } from "@/lib/format";
import type { PlayerSeasonRecord } from "@/lib/types";
import { COMPARE_MATCHUPS } from "@/lib/showcase";
import FitName from "@/components/FitName";

const MATCHUPS = COMPARE_MATCHUPS;

type Pair = { a: PlayerSeasonRecord; b: PlayerSeasonRecord };

/** The homepage's featured matchup, switchable between a few real comparisons. */
export default function FeaturedMatchup({ eyebrow = "Compare Players", title = "How two players match", id = "matchup-h" }: { eyebrow?: string; title?: string; id?: string } = {}) {
  const [pick, setPick] = useState(0);
  const [pairs, setPairs] = useState<Record<number, Pair | "error">>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (pairs[pick] && pairs[pick] !== "error") return;
    let off = false;
    const m = MATCHUPS[pick];
    Promise.all([findPlayerSeason(m.a.id, m.a.season), findPlayerSeason(m.b.id, m.b.season)])
      .then(([a, b]) => !off && setPairs((p) => ({ ...p, [pick]: a && b ? { a, b } : "error" })))
      .catch(() => !off && setPairs((p) => ({ ...p, [pick]: "error" })));
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch only on a new pick or an explicit retry
  }, [pick, attempt]);

  const cur = pairs[pick];
  const pair = cur && cur !== "error" ? cur : null;
  // Keep the last loaded matchup on screen while the next one loads, so nothing jumps.
  const [shown, setShown] = useState<Pair | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirror the newest loaded pair
    if (pair) setShown(pair);
  }, [pair]);
  const view = pair ?? shown;

  return (
    <section aria-labelledby={id} className="ix-card ix-feature min-w-0 rounded-3xl bg-arena-panel/30 p-4 sm:p-6" data-featured-matchup>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">{eyebrow}</p>
          <h2 id={id} className="section-label mt-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>{title}</h2>
        </div>
        {/* Phones: an even 2x2 grid of presets; from 640px the original row. */}
        <div role="group" aria-label="Choose a matchup" className="ix-above grid w-full grid-cols-2 gap-1.5 [@media(max-width:17.5em)]:grid-cols-1 sm:flex sm:w-auto sm:flex-wrap sm:gap-1" data-matchup-presets>
          {MATCHUPS.map((m, i) => (
            <button key={i} type="button" aria-pressed={pick === i} onClick={() => setPick(i)} className={`seg min-h-11 justify-center ${pick === i ? "seg-on" : ""}`}>
              {m.tag}
            </button>
          ))}
        </div>
      </div>

      {cur === "error" && !view ? (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-3xl bg-arena-panel/70 px-6 py-8 text-sm text-stone-light">
          <span>Couldn&rsquo;t load this matchup.</span>
          <button type="button" className="btn btn-secondary min-h-11 px-4" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      ) : !view ? (
        // Same footprint as the loaded matchup (band, notes and bars), so nothing below moves when it arrives.
        <div className="mt-3 h-[75rem] animate-pulse rounded-3xl bg-arena-panel/70 sm:h-[52rem] lg:h-[47rem] xl:h-[40rem]" role="status" aria-label="Loading matchup" />
      ) : (
        <Matchup pair={view} busy={!pair} href={`/compare?a=${view.a.player_id}_${view.a.season}&b=${view.b.player_id}_${view.b.season}`} />
      )}
      {cur === "error" && view && (
        <p role="alert" className="mt-2 text-sm text-court-orange-bright">
          Couldn&rsquo;t load that matchup.{" "}
          <button type="button" className="underline" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </p>
      )}
    </section>
  );
}

function Side({ r, right, framed, onKind }: { r: PlayerSeasonRecord; right?: boolean; framed: boolean; onKind: (k: "cutout" | "portrait" | "tile") => void }) {
  const [c1] = teamColors(r.team);
  // Phones (owner, Dec 16): the Shooting DNA connected face-off: team colour behind the portrait top to bottom, centred
  // high-contrast names. From 640px the approved sideways gradient and team-colour names are unchanged.
  const bg = {
    "--face-m": `linear-gradient(180deg, color-mix(in srgb, ${c1} 52%, transparent) 0%, color-mix(in srgb, ${c1} 30%, transparent) 58%, color-mix(in srgb, ${c1} 6%, transparent) 100%)`,
    "--face-d": `linear-gradient(${right ? "270deg" : "90deg"}, color-mix(in srgb, ${c1} 46%, transparent) 0%, color-mix(in srgb, ${c1} 26%, transparent) 55%, transparent 100%)`,
  } as React.CSSProperties;
  return (
    <div className="face-side flex min-w-0 flex-col justify-start sm:justify-end" style={bg}>
      <div className={`flex min-w-0 flex-col items-center gap-2 pt-4 text-center sm:px-3 xl:flex-row xl:items-end xl:gap-0 xl:px-0 xl:pt-0 ${right ? "sm:items-end sm:text-right xl:flex-row-reverse" : "sm:items-start sm:text-left"}`}>
        {/* Painted above the photo with room for accents (Č, Ć sit above the capitals; the photo hid them, Dec 2026); taps
            still go through to the card's link (pointer-events), except on links of its own. */}
        <div className={`pointer-events-none relative z-10 order-2 w-full min-w-0 px-2 pb-4 pt-[0.35rem] [@media(max-width:22.4em)]:px-1 sm:px-0 [&_a]:pointer-events-auto [&_button]:pointer-events-auto xl:order-none xl:w-auto xl:flex-1 xl:self-center xl:pb-6 xl:pt-0 ${right ? "xl:pr-8" : "xl:pl-8"}`}>
          <p className={`name-fit-box masthead font-display text-[1.35rem] leading-[0.92] text-ink sm:text-4xl xl:text-5xl ${right ? "sm:text-[var(--series-b)]" : "sm:text-[var(--series-a)]"}`} data-matchup-name><FitName name={r.player} /></p>
          <p className={`mt-1.5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-xs text-ink-light [@media(max-width:22.4em)]:flex-nowrap [@media(max-width:22.4em)]:gap-x-1 [@media(max-width:22.4em)]:text-[11px] sm:text-sm ${right ? "sm:justify-end" : "sm:justify-start"}`}><span className="inline-flex items-center gap-1.5 whitespace-nowrap"><TeamLogo abbrev={r.team} season={r.season} size={18} /><span className="tabular">{r.season_label}</span></span><span className="whitespace-nowrap">· {teamLabel(r.team)}</span></p>
          <p className="mt-0.5 text-[12px] text-ink-light sm:mt-0 sm:text-sm sm:text-stone" data-matchup-archetype>{displayArchetype(r)}</p>
        </div>
        <div className={`stand order-1 flex w-full justify-center xl:order-none xl:w-auto ${right ? "sm:justify-end" : "sm:justify-start"}`}>
          {/* Phones: the portrait fills its half of the card (never wider), so the pair never overlaps. */}
          {/* No box behind the portrait (Dec 15): the half's own team colour is the backdrop, so the frame's wash is dropped; the
              logo stays behind the head, and the frame's edges fade (photo-blend-sides). */}
          <div className="photo-resp wide fluid photo-blend-sides [&_[data-portrait-stage]]:!hidden" style={{ "--m": "132px", "--mf": "240px", "--d": "280px" } as React.CSSProperties}>
            <PlayerPhoto playerId={r.player_id} name={r.player} team={r.team} season={r.season} size={280} shape="wide" rounded="lg" decorative priority bare preferCutout framed={framed} onKind={onKind} logoSide={right ? "right" : "left"} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Matchup({ pair, busy, href }: { pair: Pair; busy: boolean; href: string }) {
  const { a, b } = pair;
  const raw = similarityIndex(a.vector, b.vector);
  const sim = Math.round(raw);
  const { label: band, band: bandKey } = styleMatchBand(raw);
  const strong = bandKey === "very" || bandKey === "similar";
  const [sa, sb] = shortNames(a.player, b.player, a.season_label, b.season_label);
  const { similarities, differences } = explainMatch(sa, a.vector, sb, b.vector);
  return <MatchupBody pair={pair} busy={busy} href={href} sim={sim} band={band} strong={strong} sa={sa} sb={sb} similarities={similarities} differences={differences} />;
}

function MatchupBody({ pair, busy, href, sim, band, strong, sa, sb, similarities, differences }: { pair: Pair; busy: boolean; href: string; sim: number; band: string; strong: boolean; sa: string; sb: string; similarities: string[]; differences: string[] }) {
  const { a, b } = pair;
  // Both portraits share one frame whenever either is a full-bleed photo, so the pair never looks assembled.
  const [kinds, setKinds] = useState<{ a: string; b: string }>({ a: "tile", b: "tile" });
  const kindA = useCallback((k: string) => setKinds((s) => (s.a === k ? s : { ...s, a: k })), []);
  const kindB = useCallback((k: string) => setKinds((s) => (s.b === k ? s : { ...s, b: k })), []);
  const framed = kinds.a === "portrait" || kinds.b === "portrait";
  return (
    <div aria-busy={busy} className={`mt-3 transition-opacity duration-150 ${busy ? "opacity-70" : ""}`} style={seriesVars(a.team, b.team) as React.CSSProperties} data-series-a={pairColors(a.team, b.team).a} data-series-b={pairColors(a.team, b.team).b}>
      {/* The whole band is the entry into this exact comparison (one link; nothing else inside it is clickable). */}
      {/* Phones: score row on top, then the two players side by side (like the Compare page). From 640px: player, score, player. */}
      {/* Phones (owner, Dec 16): one connected graphic like Shooting DNA: both players side by side, the Style Match ring over
          the seam, the band and archetypes beneath. From 640px: player, score, player, as before. */}
      <div key={`${a.player_id}${a.season}${b.player_id}${b.season}`} className="arrive overflow-hidden rounded-3xl bg-arena-panel/70" data-showcase="compare">
        <div className="relative grid grid-cols-2 items-stretch [@media(max-width:17.5em)]:grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]" data-matchup-faceoff>
          <Side r={a} framed={framed} onKind={kindA} />
          <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex aspect-[2/0.73] translate-y-[6%] items-end justify-center [@media(max-width:17.5em)]:static [@media(max-width:17.5em)]:order-first [@media(max-width:17.5em)]:aspect-auto [@media(max-width:17.5em)]:translate-y-0 [@media(max-width:17.5em)]:py-3 sm:static sm:z-auto sm:aspect-auto sm:translate-y-0 sm:flex-col sm:items-center sm:justify-center sm:gap-0 sm:px-4 sm:py-4" data-style-match-cell>
            <div className="score-ring h-[5.25rem] w-[5.25rem] shadow-[0_6px_24px_rgb(0_0_0/0.45)] sm:h-36 sm:w-36 sm:shadow-none" role="img" aria-label={`Style Match ${sim} out of 100: ${band}`}>
              <span className="font-display text-4xl leading-none text-ink tabular sm:text-7xl">{sim}</span>
              <span className="text-[10px] text-stone-light sm:text-xs">Style Match</span>
            </div>
            <span className="hidden flex-col items-center sm:flex">
              <span className="mt-2 max-w-[10rem] text-center text-xs font-semibold leading-tight text-ink-light" aria-hidden="true" data-style-match-band>{band}</span>
              <span className="ix-cta mt-2 text-xs font-semibold text-stone-light" aria-hidden="true">Compare <span className="ix-arrow">→</span></span>
            </span>
          </div>
          <Side r={b} right framed={framed} onKind={kindB} />
        </div>
        <div className="border-t border-[var(--line)] px-4 py-3 text-center sm:hidden" aria-hidden="true" data-matchup-band-phone>
          <p className={`font-display text-lg uppercase italic leading-tight tracking-wide ${strong ? "text-court-orange-bright" : "text-ink-light"}`}>{band}</p>
          {archetypeLine(a, b) && <p className="mt-0.5 text-[13px] text-ink-light" data-matchup-archetypes>{archetypeLine(a, b)}</p>}
        </div>
      </div>
      <p className="mt-2 px-1 text-[11px] text-stone-light">Photos are studio portraits from each player&rsquo;s playing career, so the jersey can be from another season; the season and team shown come from the data.</p>

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
        <div className="min-w-0 space-y-5">
          <div>
            <h3 className="section-label text-[1.05rem]"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Where they match</h3>
            <ul className="mt-2 space-y-1.5 text-[15px] text-ink-light">
              {similarities.slice(0, 3).map((x) => <li key={x} className="flex gap-2"><span aria-hidden="true" className="text-court-orange-bright">✓</span><span>{x}</span></li>)}
            </ul>
          </div>
          <div>
            <h3 className="section-label text-[1.05rem]"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Where they differ</h3>
            <ul className="mt-2 space-y-1.5 text-[15px] text-ink-light">
              {differences.slice(0, 3).map((x) => <li key={x} className="flex gap-2"><span aria-hidden="true" className="text-stone">→</span><span>{x}</span></li>)}
            </ul>
          </div>
          <Link href={href} className="ix-above btn btn-primary inline-flex min-h-11 items-center px-5 text-sm">Open the full comparison <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>
        </div>

        {/* Both players on one 0-100 scale per trait (rank within his own season); bars move when the matchup changes */}
        <div className="min-w-0 rounded-3xl bg-arena-panel/60 px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <p className="text-sm font-semibold text-ink">How their styles compare <span className="font-normal text-stone">(0–100)</span></p>
            <p className="flex gap-3 text-xs">
              <span className="text-ink-light"><span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-sm bg-[var(--series-a)] align-middle" />{sa}</span>
              <span className="text-ink-light"><span aria-hidden="true" className="compare-bar-b mr-1 inline-block h-2 w-2 rounded-sm align-middle" />{sb}</span>
            </p>
          </div>
          <p className="mt-0.5 text-xs text-stone">Each player against everyone from his own season. 50 is the middle player.</p>
          <ul className="mt-4 flex flex-col gap-3">
            {TRAIT_DIMENSIONS.map((dim) => {
              const ar = a.traits[dim];
              const br = b.traits[dim];
              const av = ar == null ? 0 : Math.max(0, Math.min(100, ar));
              const bv = br == null ? 0 : Math.max(0, Math.min(100, br));
              return (
                <li key={dim} className="grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-x-3 sm:grid-cols-[9.5rem_minmax(0,1fr)_2.5rem]">
                  <span className="col-span-2 text-xs text-ink-light sm:col-span-1 sm:text-sm">{DIMENSION_DISPLAY_LABEL[dim]}</span>
                  <div className="flex flex-col gap-1" aria-hidden="true">
                    <div className="h-2 overflow-hidden rounded-full bg-arena-panel-strong">
                      <motion.div className="h-full rounded-full bg-[var(--series-a)]" initial={false} animate={{ width: `${av}%` }} transition={{ duration: 0.22, ease: [0.45, 0, 0.2, 1] }} />
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-arena-panel-strong">
                      <motion.div className="compare-bar-b h-full rounded-full" initial={false} animate={{ width: `${bv}%` }} transition={{ duration: 0.22, ease: [0.45, 0, 0.2, 1] }} />
                    </div>
                  </div>
                  <span className="flex flex-col text-right text-xs leading-4 tabular">
                    <span className="text-[var(--series-a)]"><span className="sr-only">{a.player}: </span>{ar == null ? "—" : Math.round(av)}</span>
                    <span className="text-[var(--series-b)]"><span className="sr-only">{b.player}: </span>{br == null ? "—" : Math.round(bv)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {/* One link covers the whole showcase (band, notes and chart); the matchup pills and the button sit above it. */}
      <Link href={href} className="ix-hit rounded-3xl" aria-label={`Open the full comparison: ${a.player} ${a.season_label} and ${b.player} ${b.season_label}, Style Match ${sim} (${band})`} />
    </div>
  );
}
