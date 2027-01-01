"use client";

import Link from "@/components/AppLink";
import { useCallback, useEffect, useState } from "react";
import FitName from "@/components/FitName";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import ShotCourtPreview from "@/components/ShotCourtPreview";
import { MADE_COLOR, MISSED_COLOR } from "@/lib/courtColors";
import { decodeShots, loadPlayerShots, type Shot } from "@/lib/shotLocations";
import { seasonLabel } from "@/lib/config";
import { teamLabel } from "@/lib/format";
import { pairColors, seriesVars } from "@/lib/teamChartColors";
import { teamColors } from "@/lib/teamColors";
import { ordinal } from "@/lib/gameMatch/strength";
import { SHOT_MATCH_PRESETS, type ShotMatchPreset } from "@/lib/showcase";
import { displayTeam, patternBand, type PatternFile, type PatternProfile } from "@/lib/shotPatterns";
import { matchColumns, NON_CORNER_NOTE, type StatColumn } from "@/lib/shotPatternsStory";
import CourtZoom from "@/components/shooting/CourtZoom";
import { loadPatternFile } from "@/lib/shotPatternsData";
import { useNearView } from "./useNearView";

type Loaded = { file: PatternFile; a: Shot[]; b: Shot[] };

function loadPreset(p: ShotMatchPreset): Promise<Loaded> {
  return Promise.all([loadPatternFile(p.a.id, p.a.season), loadPlayerShots(p.a.id, p.a.season), loadPlayerShots(p.b.id, p.b.season)]).then(([file, fa, fb]) => {
    // The preset must still be the frozen model's closest season; otherwise show nothing rather than a wrong pair.
    if (!file || file.matches[0]?.id !== p.b.id || file.matches[0]?.season !== p.b.season) throw new Error("preset is not the closest season");
    return { file, a: decodeShots(fa), b: decodeShots(fb) };
  });
}

/**
 * Shooting DNA on the homepage (owner, Dec 16): one interactive preview like Compare Players. Four star comparisons
 * (Tatum-Kyrie first); each switch updates portraits, logos, colours, names, seasons, the shooting percentile and band,
 * both shot charts, the three insights and the link together. Every number comes from the frozen Shot Patterns files
 * and the shot files at view time; a comparison that hasn't loaded shows a placeholder, never the previous pair.
 */
export default function ShotShowcase() {
  const [ref, near] = useNearView<HTMLElement>();
  const [pick, setPick] = useState(0);
  const [data, setData] = useState<Record<number, Loaded | "error">>({});
  const [attempt, setAttempt] = useState(0);

  // Near the viewport: the chosen comparison first, then the other three, so switching is instant.
  useEffect(() => {
    if (!near) return;
    let off = false;
    const order = [pick, ...SHOT_MATCH_PRESETS.map((_, i) => i).filter((i) => i !== pick)];
    for (const i of order) {
      if (data[i] && data[i] !== "error") continue;
      loadPreset(SHOT_MATCH_PRESETS[i]).then((d) => !off && setData((s) => ({ ...s, [i]: d }))).catch(() => !off && setData((s) => ({ ...s, [i]: "error" })));
    }
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load on view, on a new pick or an explicit retry
  }, [near, pick, attempt]);

  const preset = SHOT_MATCH_PRESETS[pick];
  const cur = data[pick];
  const view = cur && cur !== "error" ? cur : null;
  const href = `/shots?player=${preset.a.id}&season=${preset.a.season}#shooting-dna`;

  return (
    <section ref={ref} aria-labelledby="shot-show-h" className="ix-card ix-feature min-w-0 rounded-3xl bg-arena-panel/30 p-4 [@media(max-width:22.4em)]:p-3 sm:p-6" data-showcase="shots" data-shot-preset={pick}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Shooting DNA</p>
          <h2 id="shot-show-h" className="section-label mt-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Who else shot like him?</h2>
        </div>
        {/* Same preset control as Compare Players: an even 2x2 grid on phones, a row from 640px. */}
        <div role="group" aria-label="Choose a comparison" className="ix-above grid w-full grid-cols-2 gap-1.5 [@media(max-width:17.5em)]:grid-cols-1 sm:flex sm:w-auto sm:flex-wrap sm:gap-1" data-shot-presets>
          {SHOT_MATCH_PRESETS.map((m, i) => (
            <button key={m.tag} type="button" aria-pressed={pick === i} onClick={() => setPick(i)} className={`seg min-h-11 justify-center ${pick === i ? "seg-on" : ""}`}>
              {m.tag}
            </button>
          ))}
        </div>
      </div>

      {cur === "error" ? (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-3xl bg-arena-panel/70 px-6 py-8 text-sm text-stone-light">
          <span>Couldn&rsquo;t load this comparison.</span>
          <button type="button" className="ix-above btn btn-secondary min-h-11 px-4" onClick={() => { setData((s) => { const n = { ...s }; delete n[pick]; return n; }); setAttempt((x) => x + 1); }}>Retry</button>
        </div>
      ) : !view ? (
        // Same footprint as a loaded comparison, so nothing below jumps and nothing from the previous pair shows.
        <div className="mt-3 h-[64rem] animate-pulse rounded-3xl bg-arena-panel/70 sm:h-[60rem] lg:h-[68rem]" role="status" aria-label="Loading comparison" />
      ) : (
        <Comparison key={pick} preset={preset} d={view} href={href} />
      )}
      <Link href={href} className="ix-hit rounded-3xl" aria-label={`Explore the full Shooting DNA: ${preset.tag}`} />
    </section>
  );
}

/** One side of the connected face-off; the full Shot Patterns view uses the same graphic (owner, Dec 28). */
export function Side({ p, right, framed, onKind }: { p: PatternProfile; right?: boolean; framed: boolean; onKind: (k: "cutout" | "portrait" | "tile") => void }) {
  const team = displayTeam(p);
  const [c1] = teamColors(team);
  const bg = {
    // Phones: team colour behind the portrait, fading toward the names; from 640px the approved sideways gradient.
    "--face-m": `linear-gradient(180deg, color-mix(in srgb, ${c1} 52%, transparent) 0%, color-mix(in srgb, ${c1} 30%, transparent) 58%, color-mix(in srgb, ${c1} 6%, transparent) 100%)`,
    "--face-d": `linear-gradient(${right ? "270deg" : "90deg"}, color-mix(in srgb, ${c1} 46%, transparent) 0%, color-mix(in srgb, ${c1} 26%, transparent) 55%, transparent 100%)`,
  } as React.CSSProperties;
  return (
    <div className="face-side flex min-w-0 flex-col justify-start sm:justify-end" style={bg}>
      <div className={`flex min-w-0 flex-col items-center gap-2 pt-4 text-center xl:flex-row xl:items-end xl:gap-0 xl:px-0 xl:pt-0 sm:px-3 ${right ? "sm:items-end sm:text-right xl:flex-row-reverse" : "sm:items-start sm:text-left"}`}>
        <div className={`pointer-events-none relative z-10 order-2 w-full min-w-0 px-2 pb-4 pt-[0.35rem] [@media(max-width:22.4em)]:px-1 sm:px-0 xl:order-none xl:w-auto xl:flex-1 xl:self-center xl:pb-6 xl:pt-0 ${right ? "xl:pr-8" : "xl:pl-8"}`}>
          {/* Phones: high-contrast names in the shared graphic; from 640px team-tinted names lifted toward white, so dark team
              colours (Celtics and Bucks green) stay readable on their own backgrounds (owner, Dec 16). */}
          <p className={`name-fit-box masthead font-display text-[1.35rem] leading-[0.92] text-ink sm:text-4xl xl:text-5xl ${right ? "sm:text-[color:color-mix(in_srgb,var(--series-b)_58%,white)]" : "sm:text-[color:color-mix(in_srgb,var(--series-a)_58%,white)]"}`} data-shot-name><FitName name={p.name} /></p>
          <p className={`mt-1.5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-xs text-ink-light [@media(max-width:22.4em)]:flex-nowrap [@media(max-width:22.4em)]:gap-x-1 [@media(max-width:22.4em)]:text-[11px] sm:text-sm ${right ? "sm:justify-end" : "sm:justify-start"}`}><span className="inline-flex items-center gap-1.5 whitespace-nowrap"><TeamLogo abbrev={team} season={p.season} size={18} /><span className="tabular">{seasonLabel(p.season)}</span></span><span className="whitespace-nowrap">· {teamLabel(p.team)}</span></p>
        </div>
        <div className={`stand order-1 flex w-full justify-center xl:order-none xl:w-auto ${right ? "sm:justify-end" : "sm:justify-start"}`}>
          <div className="photo-resp wide fluid photo-blend-sides [&_[data-portrait-stage]]:!hidden" style={{ "--m": "132px", "--mf": "240px", "--d": "280px" } as React.CSSProperties}>
            <PlayerPhoto playerId={p.id} name={p.name} team={team} season={p.season} size={280} shape="wide" rounded="lg" decorative bare preferCutout framed={framed} onKind={onKind} logoSide={right ? "right" : "left"} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Comparison({ preset, d, href }: { preset: ShotMatchPreset; d: Loaded; href: string }) {
  const a = d.file.player, b = d.file.matches[0];
  const pct = Math.round(d.file.pct);
  const band = patternBand(d.file.pct) ?? "";
  const ta = displayTeam(a), tb = displayTeam(b);
  const cols = matchColumns(a, b);
  const nonCorner = cols.some((c) => c.zone === "ab3");
  // Both portraits share one frame whenever either is a full-bleed photo (as on Compare Players).
  const [kinds, setKinds] = useState<{ a: string; b: string }>({ a: "tile", b: "tile" });
  const kindA = useCallback((k: string) => setKinds((s) => (s.a === k ? s : { ...s, a: k })), []);
  const kindB = useCallback((k: string) => setKinds((s) => (s.b === k ? s : { ...s, b: k })), []);
  const framed = kinds.a === "portrait" || kinds.b === "portrait";
  return (
    <div className="arrive mt-3" style={seriesVars(ta, tb) as React.CSSProperties} data-series-a={pairColors(ta, tb).a} data-shot-pair={`${a.id}_${a.season}-${b.id}_${b.season}`}>
      {/* One connected broadcast graphic at every width: both players, the percentile and the takeaway in one panel.
          Phones: the two portraits side by side with the percentile ring set over the seam between them (owner's Dec 16
          reference); from 640px the ring sits between the players, as before. */}
      <div className="overflow-hidden rounded-3xl bg-arena-panel/70">
        <div className="relative grid grid-cols-2 items-stretch [@media(max-width:17.5em)]:grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]" data-shot-faceoff>
          <Side p={a} framed={framed} onKind={kindA} />
          <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex aspect-[2/0.73] translate-y-[6%] items-end justify-center [@media(max-width:17.5em)]:static [@media(max-width:17.5em)]:translate-y-0 [@media(max-width:17.5em)]:order-first [@media(max-width:17.5em)]:aspect-auto [@media(max-width:17.5em)]:py-3 sm:static sm:z-auto sm:translate-y-0 sm:aspect-auto sm:flex-col sm:items-center sm:justify-center sm:px-4 sm:py-4" data-shot-ring>
            <div className="score-ring h-[5.25rem] w-[5.25rem] shadow-[0_6px_24px_rgb(0_0_0/0.45)] sm:h-36 sm:w-36 sm:shadow-none" role="img" aria-label={`Shooting percentile: ${ordinal(pct)}, ${band}`} data-shot-pct={pct}>
              <span className="font-display text-[1.85rem] leading-none text-court-orange-bright tabular sm:text-6xl">{ordinal(pct)}</span>
              <span className="mt-0.5 text-center text-[8px] font-bold uppercase leading-tight tracking-[0.1em] text-ink sm:text-[10px]">Shooting<br />percentile</span>
            </div>
          </div>
          <Side p={b} right framed={framed} onKind={kindB} />
        </div>
        <div className="border-t border-[var(--line)] px-4 py-3 text-center sm:py-4">
          <p className="font-display text-xl uppercase italic leading-tight tracking-wide text-ink sm:text-3xl" data-shot-story>{preset.story}</p>
          <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.1em] text-court-orange-bright sm:text-xs" data-shot-band>{band}</p>
        </div>
      </div>
      {/* The portrait note stays one tap away (owner, Dec 16): a native disclosure, readable by screen readers. */}
      <details className="ix-above mt-1.5 px-1 text-[11px] text-stone-light" data-shot-photo-note>
        <summary className="inline-flex min-h-8 cursor-pointer items-center underline decoration-dotted underline-offset-2 hover:text-ink-light">About the photos</summary>
        <p className="pb-1">Photos are studio portraits from each player&rsquo;s playing career, so the jersey can be from another season; the season and team shown come from the data.</p>
      </details>

      {/* Courts use the card width (same size and scale for both); phones run them edge to edge and a tap enlarges one. */}
      <div className="-mx-2 mt-3 [@media(max-width:22.4em)]:-mx-1.5 sm:mx-auto sm:mt-4 sm:max-w-5xl">
        <div className="grid grid-cols-2 gap-1.5 sm:gap-5" data-shot-courts>
          {([[a, d.a], [b, d.b]] as const).map(([p, shots], i) => {
            const lbl = `${p.name}'s ${shots.length.toLocaleString("en-US")} recorded shots in ${seasonLabel(p.season)}`;
            return (
              <figure key={i} className="min-w-0">
                <CourtZoom label={lbl} title={`${p.name} · ${seasonLabel(p.season)}`} sub={`${p.n.toLocaleString("en-US")} shots`}>
                  <ShotCourtPreview shots={shots} season={p.season} label={lbl} />
                </CourtZoom>
                <figcaption className="mt-1.5 min-w-0 text-center">
                  <span className={`block text-[13px] font-semibold leading-tight [overflow-wrap:anywhere] sm:text-sm ${i ? "text-[var(--series-b)]" : "text-[var(--series-a)]"}`}>{p.name}</span>
                  <span className="block text-[11px] text-stone tabular sm:text-xs">{p.n.toLocaleString("en-US")} shots · {seasonLabel(p.season)}</span>
                </figcaption>
              </figure>
            );
          })}
        </div>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-stone-light" aria-hidden="true">
          <span className="inline-flex items-center gap-1.5"><svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4" fill={MADE_COLOR} /></svg>Made</span>
          <span className="inline-flex items-center gap-1.5"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke={MISSED_COLOR} strokeWidth="2" strokeLinecap="round" /></svg>Missed</span>
          <span>Same court and scale</span>
          <span className="sm:hidden">Tap a court to enlarge</span>
        </p>
      </div>

      {/* Three compact columns on desktop; phones keep the same order as readable rows (label left, numbers right). */}
      <div className="mt-4 overflow-hidden rounded-2xl bg-arena-panel/60 sm:grid sm:grid-cols-3" data-shot-insights>
        {cols.map((c, i) => <StatCol key={c.key} c={c} first={i === 0} />)}
      </div>
      {nonCorner && <p className="mt-1.5 px-1 text-[11px] text-stone" data-shot-noncorner>{NON_CORNER_NOTE}</p>}
      {/* Two different actions (owner, Dec 28): why the model found this match, or a comparison the visitor picks. */}
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={href} className="ix-above btn btn-primary inline-flex min-h-11 w-full items-center justify-center px-5 text-sm sm:w-auto" data-showcase-shooting-link>See why they match <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>
        <Link href={href.replace("#shooting-dna", "#shooting-compare")} className="ix-above btn btn-secondary inline-flex min-h-11 w-full items-center justify-center px-5 text-sm sm:w-auto" data-showcase-compare-link>Compare any two players <span aria-hidden="true" className="ml-1">→</span></Link>
      </div>
      <p className="mt-2 text-xs text-stone">Shooting percentile: how close two players&rsquo; shot charts are (where they shot and how often), not how well they shot.</p>
    </div>
  );
}

function StatCol({ c, first }: { c: StatColumn; first: boolean }) {
  return (
    <div className={`flex min-w-0 items-center justify-between gap-3 px-4 py-3 [@media(max-width:22.4em)]:flex-col [@media(max-width:22.4em)]:items-start [@media(max-width:22.4em)]:gap-1 [@media(max-width:22.4em)]:py-2.5 sm:flex-col sm:items-center sm:justify-start sm:gap-0 sm:px-5 sm:py-4 sm:text-center ${first ? "" : "border-t border-[var(--line)] sm:border-l sm:border-t-0"}`} data-shot-insight={c.key}>
      <div className="min-w-0 sm:contents">
        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-stone-light sm:text-xs">{c.label}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-stone-light sm:order-last sm:mt-1.5">{c.phrase}</p>
      </div>
      <p className="flex shrink-0 items-start gap-3 sm:mt-1.5 sm:justify-center sm:gap-5">
        <span className="flex flex-col items-end [@media(max-width:22.4em)]:items-start sm:items-center"><span className="text-2xl font-bold leading-none text-ink tabular sm:text-3xl">{c.a.value}</span><span className="mt-1 text-[10.5px] text-[var(--series-a)]">{c.a.label}</span></span>
        <span className="flex flex-col items-end [@media(max-width:22.4em)]:items-start sm:items-center"><span className="text-2xl font-bold leading-none text-ink tabular sm:text-3xl">{c.b.value}</span><span className="mt-1 text-[10.5px] text-[var(--series-b)]">{c.b.label}</span></span>
      </p>
    </div>
  );
}
