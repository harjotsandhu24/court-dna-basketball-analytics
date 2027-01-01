"use client";
import { nonzeroPct } from "@/lib/format";

import Link from "@/components/AppLink";
import { useCallback, useEffect, useMemo, useState } from "react";
import FitName from "@/components/FitName";
import TeamLogo from "@/components/TeamLogo";
import ShootingDna from "@/components/ShootingDna";
import PatternCourts from "@/components/shooting/PatternCourts";
import ShootingEvolution from "@/components/shooting/ShootingEvolution";
import PlayerAutocomplete from "@/components/PlayerAutocomplete";
import { bandStyle, MatchPortrait } from "@/components/live/PlayedLike";
import { ordinal } from "@/lib/gameMatch/strength";
import { SEASON_MIN, SEASON_RANGE, seasonLabel as labelOf } from "@/lib/config";
import { teamLabel } from "@/lib/format";
import {
  AB3_NOTE, accuracyRows, zoneScaleMax, displayTeam, explainMatch, identityFacts, isCloseMatch, MATCH_MIN_FGA, NO_CLOSE, patternBand, surname,
  ZONE_KEYS, ZONE_LABEL, type EvolutionSeason, identityLead, type IdentityFact, type IdentityKey, type PatternFile, type PatternProfile,
} from "@/lib/shotPatterns";
import type { GroupKey } from "@/lib/shootingDna";
import { loadEvolutionFile, loadPatternFile } from "@/lib/shotPatternsData";
import { matchColumns, matchStory, ZONE_FAN, ZONE_SHORT, type StatColumn } from "@/lib/shotPatternsStory";
import { Side as FaceoffSide } from "@/components/home/ShotShowcase";
import { seriesVars } from "@/lib/teamChartColors";
import { SHOT_MATCH_PRESETS } from "@/lib/showcase";

/* ------------------------------------------------------------------ data */

type PatternState = { key: string; file: PatternFile | null; error?: boolean } | null;

/** The season's Shot Patterns file (null when the season doesn't qualify); undefined while loading. */
export function usePatternFile(playerId: string, season: number, enabled: boolean): PatternFile | null | undefined {
  const key = `${season}/${playerId}`;
  const [st, setSt] = useState<PatternState>(null);
  useEffect(() => {
    if (!enabled) return;
    let on = true;
    loadPatternFile(playerId, season)
      .then((file) => on && setSt({ key, file }))
      .catch(() => on && setSt({ key, file: null, error: true }));
    return () => { on = false; };
  }, [key, playerId, season, enabled]);
  if (!enabled) return null;
  return st?.key === key ? st.file : undefined;
}

const pctText = (v: number) => nonzeroPct(v);
const who = (p: PatternProfile) => `${p.name} ${labelOf(p.season)}`;

/**
 * The band's eyebrow says how strong the evidence is (owner, Dec 16): "Shoots most like" only for a similar or very
 * similar pattern (75th+), "Closest shot pattern" for a loosely similar one, "Closest available" under the 50th.
 */
export function matchEyebrow(pct: number, rank = 1): string {
  if (rank > 1) return `#${rank} closest`;
  if (pct >= 75) return "Shoots most like";
  if (pct >= 50) return "Closest shot pattern";
  return "Closest available";
}

/* ------------------------------------------------------------------ the percentile graphic */

function PatternPercentile({ value, weak, size = "lg" }: { value: number; weak: boolean; size?: "lg" | "sm" }) {
  const n = Math.round(value);
  const word = weak ? NO_CLOSE : patternBand(value)!;
  return (
    <span className="flex flex-col items-center text-center" data-pattern-pct={n} data-pattern-band={weak ? "none" : word} aria-label={`Shooting percentile: ${ordinal(n)}, ${word.toLowerCase()}`}>
      <span className={`font-display uppercase italic leading-[0.85] tabular ${size === "lg" ? "text-[2.4rem] sm:text-[3rem]" : "text-2xl"} ${weak ? "text-ink-light" : "text-court-orange-bright"}`}>{ordinal(n)}</span>
      <span className={`mt-1 font-bold uppercase tracking-[0.12em] text-ink ${size === "lg" ? "text-[10px]" : "text-[9px]"}`}>Shooting percentile</span>
      <span className={`mt-1 max-w-[8rem] text-[10px] font-semibold uppercase leading-tight tracking-[0.04em] ${weak ? "text-stone-light" : "text-court-orange-bright"}`}>{word}</span>
    </span>
  );
}

function PatternPercentileRow({ value, weak }: { value: number; weak: boolean }) {
  const n = Math.round(value);
  const word = weak ? NO_CLOSE : patternBand(value)!;
  return (
    <span className="flex items-baseline gap-2.5" data-pattern-pct={n} data-pattern-band={weak ? "none" : word} aria-label={`Shooting percentile: ${ordinal(n)}, ${word.toLowerCase()}`}>
      <span className={`font-display text-[2rem] uppercase italic leading-none tabular ${weak ? "text-ink-light" : "text-court-orange-bright"}`}>{ordinal(n)}</span>
      <span className="flex flex-col leading-tight">
        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink">Shooting percentile</span>
        <span className={`text-[10px] font-semibold uppercase tracking-[0.04em] ${weak ? "text-stone-light" : "text-court-orange-bright"}`}>{word}</span>
      </span>
    </span>
  );
}

/** Portrait band for a historical season: portrait over his season's logo on his team colour, name, season and team. */
export function PatternBand({ p, weak, eyebrow, big = false, href }: { p: PatternProfile; weak: boolean; eyebrow: string; big?: boolean; href: string }) {
  const team = displayTeam(p);
  return (
    <Link href={href} className={`ix-row group relative grid min-w-0 items-center gap-x-3 overflow-hidden rounded-2xl pl-2 pr-3 ring-1 ring-white/10 ${big ? "grid-cols-[5.5rem_minmax(0,1fr)] py-2.5 min-[400px]:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:grid-cols-[7.5rem_minmax(0,1fr)_auto]" : "grid-cols-[5rem_minmax(0,1fr)] pt-2"}`} style={bandStyle(team, weak ? 16 : 40)} aria-label={`${eyebrow}: ${p.name}, ${labelOf(p.season)} ${teamLabel(p.team)}, ${ordinal(Math.round(p.pct ?? 0))} shooting percentile. Open his ${labelOf(p.season)} Shot Profile.`} data-pattern-match={`${p.id}_${p.season}`}>
      <span className={`self-end ${big ? "-mb-2.5" : ""}`}><MatchPortrait x={{ id: p.id, name: p.name, team, season: p.season }} /></span>
      <span className="min-w-0 py-1">
        <span className={`block font-display text-[13px] uppercase italic tracking-wide ${weak ? "text-stone-light" : "text-court-orange-bright"}`}>{eyebrow}</span>
        <span className={`name-fit-box masthead mt-0.5 block font-display leading-[0.92] text-ink ${big ? "text-[1.6rem] sm:text-4xl" : "text-[1.35rem]"}`} data-pattern-name><FitName name={p.name} /></span>
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 whitespace-nowrap text-[13px] font-semibold text-ink-light">
          <TeamLogo abbrev={team} season={p.season} size={16} /><span className="tabular">{labelOf(p.season)}</span><span className="text-stone">·</span><span>{teamLabel(p.team)}</span>
          <span aria-hidden="true" className="ix-arrow text-xs text-stone">→</span>
        </span>
      </span>
      {/* Big band: the percentile beside the name from 400 px. Compact band (beside the court): its own row underneath. */}
      {p.pct != null && (
        <span className={big ? "col-span-2 flex justify-center border-t border-white/10 py-2 min-[400px]:col-span-1 min-[400px]:border-l min-[400px]:border-t-0 min-[400px]:py-0 min-[400px]:pl-3" : "col-span-2 -mx-2 -mr-3 flex items-center justify-center gap-3 border-t border-white/10 bg-black/15 py-2"}>
          {big ? <PatternPercentile value={p.pct} weak={weak} /> : <PatternPercentileRow value={p.pct} weak={weak} />}
        </span>
      )}
    </Link>
  );
}

const shotsHref = (p: PatternProfile) => `/shots?player=${p.id}&season=${p.season}#shooting-dna`;

function FactList({ facts, big = false }: { facts: IdentityFact[]; big?: boolean }) {
  return (
    <>
    <ul className={`grid gap-2.5 ${big ? "sm:grid-cols-2" : ""}`} data-identity-facts>
      {facts.map((f) => (
        <li key={f.key} className="flex min-w-0 items-baseline gap-3 rounded-xl bg-arena-bg/50 px-3 py-2.5" data-identity-fact={f.key}>
          <span className={`shrink-0 font-semibold not-italic text-ink tabular ${big ? "min-w-[3.6rem] text-2xl" : "min-w-[3.2rem] text-xl"}`}>{f.figure}</span>
          <span className="min-w-0 text-[13.5px] leading-snug text-ink-light">{f.caption}</span>
        </li>
      ))}
    </ul>
      {facts.some((f) => f.key === "unast2") && <p className="mt-2 text-xs leading-relaxed text-stone" data-identity-assist-note>Unassisted share: the share of his made twos that no teammate assisted (Basketball-Reference, season totals). It doesn&rsquo;t say how each shot was created: an unassisted shot isn&rsquo;t necessarily an isolation, and an assisted one isn&rsquo;t necessarily catch-and-shoot.</p>}
    </>
  );
}

/* ------------------------------------------------------------------ concise reveal (beside or above the court) */

/**
 * The concise Shot Patterns reveal (Shot Profiles, under the player card): the closest historical season with its
 * portrait, team, season, shooting percentile and one reason; or, when nothing is close, what made his shooting
 * unusual with the closest season for reference only. Nothing is shown for a season without a match file.
 */
export function ShotPatternsReveal({ file, seasonLbl }: { file: PatternFile; seasonLbl: string }) {
  const m = file.matches[0];
  const weak = !isCloseMatch(file.pct);
  const why = useMemo(() => explainMatch(file.player, m), [file, m]);
  const id = useMemo(() => identityFacts(file, 1), [file]);
  return (
    <section className="rounded-3xl bg-arena-panel/60 p-4 sm:p-5" aria-labelledby="sp-reveal-h" data-shot-patterns-reveal={weak ? "weak" : "match"}>
      <h2 id="sp-reveal-h" className="flex items-baseline justify-between gap-3">
        <span className="font-display text-2xl uppercase italic tracking-wide text-ink">Shooting DNA<span aria-hidden="true" className="ml-1.5 text-court-orange">/</span></span>
        <span className="text-xs text-stone">Shot Patterns</span>
      </h2>
      {weak ? (
        <div className="mt-3" data-pattern-none>
          <p className="font-display text-xl uppercase italic leading-tight tracking-wide text-court-orange-bright">{NO_CLOSE}</p>
          <p className="mt-1 text-[13px] leading-snug text-stone-light">among qualified seasons in COURT DNA. What stands out instead:</p>
          {id.facts.length > 0 && <div className="mt-3"><FactList facts={id.facts} /></div>}
          <p className="mt-1.5 text-[11px] text-stone">Compared with the {file.cohort} players with {MATCH_MIN_FGA}+ recorded shots in {seasonLbl}.</p>
          <p className="mt-3 text-xs text-stone" data-pattern-reference>
            Closest available, for reference only: <Link href={shotsHref(m)} className="font-semibold text-ink-light underline decoration-dotted underline-offset-4">{who(m)}</Link> · <span className="tabular">{ordinal(Math.round(m.pct!))}</span> shooting percentile
          </p>
        </div>
      ) : (
        <div className="mt-3">
          <PatternBand p={m} weak={false} eyebrow={matchEyebrow(file.pct)} href={shotsHref(m)} />
          <p className="mt-3 text-[14px] leading-snug text-ink-light" data-pattern-reason>{why.match[0]}</p>
        </div>
      )}
      <a href="#shooting-dna" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-court-orange-bright hover:underline" data-pattern-jump>
        {weak ? "What makes his shooting unusual" : "See why they match"} <span aria-hidden="true" className="ml-1">→</span>
      </a>
    </section>
  );
}

/* ------------------------------------------------------------------ the full panel */

type Tab = "patterns" | "identity" | "evolution";
const TAB_LABEL: Record<Tab, string> = { patterns: "Shot Patterns", identity: "Shooting Identity", evolution: "Shooting Evolution" };
const TAB_SHORT: Record<Tab, string> = { patterns: "Patterns", identity: "Identity", evolution: "Evolution" };
/** The simple question each view answers (owner, Dec 16): shown under the tabs. */
// Shot Patterns needs no heading: its two buttons carry the two questions (owner, Dec 28).
const TAB_QUESTION: Partial<Record<Tab, string>> = { identity: "What makes his shooting different?", evolution: "How has his shooting changed?" };
const TAB_HASH: Record<string, Tab> = { "#shot-patterns": "patterns", "#shooting-compare": "patterns", "#shooting-identity": "identity", "#shooting-evolution": "evolution" };
/** Every address that opens the Shooting DNA view on Shot Profiles (owner, Dec 28: Shot Chart | Shooting DNA). */
export const DNA_HASHES = ["#shooting-dna", ...Object.keys(TAB_HASH)];

export interface PanelProps {
  playerId: string;
  playerName: string;
  season: number;
  seasonLbl: string;
  trustedFga: number | null;
  /** the season in progress: no historical matching (Phase D not approved); identity is V1, evolution marks it */
  live?: { season: EvolutionSeason } | null;
  file: PatternFile | null | undefined;
  /** located shots this season (decides why there is no match file) */
  located: number;
  qualified: boolean;
}

/**
 * Season Shooting DNA (Phase C): Shot Patterns, Shooting Identity and Shooting Evolution as three clearly named tabs
 * under the court. Across Eras is not offered until it is approved.
 */
export default function SeasonShootingDnaPanel(props: PanelProps) {
  const { playerId, playerName, season, seasonLbl, trustedFga, live, file } = props;
  const tabs: Tab[] = live ? ["identity", "evolution"] : ["patterns", "identity", "evolution"];
  // A link to a tab (#shooting-identity, #shooting-evolution) opens it. The panel mounts after the season loads in the
  // browser, so the address is readable here.
  const [tab, setTab] = useState<Tab>(() => (typeof window !== "undefined" ? TAB_HASH[window.location.hash] : undefined) ?? tabs[0]);
  useEffect(() => {
    const h = window.location.hash;
    if (!(TAB_HASH[h] || h === "#shooting-dna")) return;
    const go = () => (document.getElementById("shot-views") ?? document.getElementById("shooting-dna"))?.scrollIntoView({ block: "start" });
    requestAnimationFrame(go);
    // The court and player card above can finish loading after the first scroll and push the section down: land on it
    // again once, unless the visitor has started scrolling himself.
    let moved = false;
    const stop = () => { moved = true; };
    window.addEventListener("wheel", stop, { once: true, passive: true });
    window.addEventListener("touchstart", stop, { once: true, passive: true });
    window.addEventListener("keydown", stop, { once: true });
    const t = window.setTimeout(() => { if (!moved) go(); }, 1200);
    return () => { window.clearTimeout(t); window.removeEventListener("wheel", stop); window.removeEventListener("touchstart", stop); window.removeEventListener("keydown", stop); };
  }, []);
  const cur = tabs.includes(tab) ? tab : tabs[0];
  const [leadGroup, setLeadGroup] = useState<GroupKey | null>(null);
  const seasonLead = !live && file ? identityLead(file, seasonLbl) : null;
  // Shot Patterns has two actions (Dec 28 brief): find the closest historical shot patterns (validated percentile) or
  // compare any two players yourself (descriptive only, no score).
  const [mode, setMode] = useState<PatternMode>(() => (typeof window !== "undefined" && window.location.hash === "#shooting-compare" ? "compare" : "similar"));
  return (
    <section id="shooting-dna" className="scroll-mt-24 rounded-3xl bg-arena-panel/60 px-3 pb-4 pt-4 sm:p-6" aria-labelledby="season-dna-h" data-season-shooting-dna data-tab={cur}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
        <h2 id="season-dna-h" className="font-display text-2xl uppercase italic tracking-wide text-ink sm:text-3xl">Shooting DNA<span aria-hidden="true" className="ml-1.5 text-court-orange">/</span> <span className="text-ink-light">{playerName}, {seasonLbl}</span></h2>
      </div>
      {/* Every view visible at once, phones included (no sideways scrolling to find Evolution). */}
      <div role="tablist" aria-label="Shooting DNA views" className={`mt-3 grid gap-1.5 sm:flex sm:w-auto ${tabs.length === 3 ? "grid-cols-3" : "grid-cols-2"}`} data-dna-tabs>
        {tabs.map((t) => (
          <button key={t} id={`dna-tab-${t}`} role="tab" type="button" aria-selected={cur === t} aria-controls={`dna-panel-${t}`} onClick={() => setTab(t)} className={`seg min-h-11 px-2 text-sm font-semibold leading-tight sm:px-4 ${cur === t ? "seg-on" : ""}`} data-dna-tab={t}>
            <span className="sm:hidden">{TAB_SHORT[t]}</span><span className="hidden sm:inline">{TAB_LABEL[t]}</span>
          </button>
        ))}
      </div>
      <div id={`dna-panel-${cur}`} role="tabpanel" aria-labelledby={`dna-tab-${cur}`} className="mt-4 min-w-0">
        {cur !== "patterns" && <p className="mb-3 font-display text-xl uppercase italic tracking-wide text-court-orange-bright sm:text-2xl" data-dna-question>{TAB_QUESTION[cur]}</p>}
        {cur === "patterns" && <PatternsTab {...props} mode={mode} setMode={setMode} />}
        {cur === "identity" && (
          <div className="space-y-6" data-identity-tab>
            {/* Discovery first (owner, Dec 28): the season's most interesting supported fact leads, with where he shoots
                beside it; the season's other standout measures follow as evidence. */}
            <ShootingDna playerId={playerId} playerName={playerName} season={season} seasonLabel={seasonLbl} trustedFga={trustedFga} embedded team={file ? displayTeam(file.player) : live?.season.team ?? null} onLead={setLeadGroup} seasonLead={seasonLead} />
            {!live && file && <IdentityBlock file={file} seasonLbl={seasonLbl} skip={leadGroup} skipKey={seasonLead?.key ?? null} />}
          </div>
        )}
        {cur === "evolution" && <ShootingEvolution playerId={playerId} playerName={playerName} season={season} live={live?.season ?? null} />}
      </div>
    </section>
  );
}

/** The identity measure that is the same number as the shot-mix lead (that area's share of his shots). */
const SAME_AS_LEAD: Partial<Record<GroupKey, IdentityKey>> = { three: "three", mid: "midall" };

function IdentityBlock({ file, seasonLbl, skip, skipKey }: { file: PatternFile; seasonLbl: string; skip: GroupKey | null; skipKey: IdentityKey | null }) {
  const { facts: all, tier } = identityFacts(file, 6);
  // The shot-mix bar above already shows his share of threes and of mid-range shots (marked when unusual), so those two
  // measures aren't repeated here; the lead's own measure never is.
  const facts = all.filter((f) => f.key !== "three" && f.key !== "midall" && f.key !== skipKey && (!skip || f.key !== SAME_AS_LEAD[skip])).slice(0, 4);
  return (
    <div data-identity-tier={tier}>
      <p className="font-display text-lg uppercase italic tracking-wide text-ink">{tier === "standout" ? "What else stands out" : tier === "tendency" ? "His clearest tendencies" : "Nothing else near either end"}</p>
      <p className="mt-0.5 text-[13px] text-stone-light">Compared with the {file.cohort} players with {MATCH_MIN_FGA}+ recorded shots in {seasonLbl}.</p>
      {facts.length ? <div className="mt-3"><FactGrid facts={facts} /></div> : <p className="mt-2 text-sm text-ink-light">No single shooting measure was near either end of his season.</p>}
      {facts.some((f) => f.key === "unast2") && <p className="mt-2 text-xs text-stone">Unassisted share: his made twos that no teammate assisted (Basketball-Reference); it doesn&rsquo;t say how each shot was created.</p>}
    </div>
  );
}

/**
 * Season facts as cards (owner, Dec 28-29 mockups): the number upright and large, what it is, and how it compares with
 * the named group. The grid follows the count, so no cell is ever left empty and nothing is added to fill one: four make
 * a two-by-two; three sit in three columns on wide screens; on narrower screens an odd last card spans the full width as
 * a horizontal card.
 */
export function FactGrid({ facts }: { facts: IdentityFact[] }) {
  const n = facts.length;
  return (
    <ul className={`grid grid-cols-2 gap-2 sm:gap-3 ${n === 3 ? "lg:grid-cols-3" : ""}`} data-fact-grid={n}>
      {facts.map((f, i) => {
        const wide = n % 2 === 1 && i === n - 1;
        return (
          <li
            key={f.key}
            className={`min-w-0 rounded-2xl bg-arena-bg/45 p-3 ring-1 ring-white/10 sm:grid sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:items-baseline sm:gap-x-3 sm:p-4 lg:grid-cols-[7.5rem_minmax(0,1fr)] ${wide ? `col-span-2 grid grid-cols-[5.75rem_minmax(0,1fr)] items-baseline gap-x-3 ${n === 3 ? "lg:col-span-1" : ""}` : ""}`}
            data-identity-fact={f.key}
          >
            <span className="block font-sans text-[1.85rem] font-bold leading-none tracking-tight text-ink tabular-nums sm:text-4xl">{f.figure}</span>
            <span className={`block min-w-0 sm:mt-0 ${wide ? "mt-0" : "mt-1.5"}`}>
              <span className="block text-[13.5px] font-semibold leading-snug text-ink sm:text-[15px]">{f.what.charAt(0).toUpperCase() + f.what.slice(1)}</span>
              <span className="mt-0.5 block text-[12px] leading-snug text-stone-light sm:text-[13px]">{f.vs.charAt(0).toUpperCase() + f.vs.slice(1)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function PatternsTab({ file, located, qualified, seasonLbl, playerName, mode, setMode }: PanelProps & { mode: PatternMode; setMode: (m: PatternMode) => void }) {
  const [pick, setPick] = useState(0);
  const [openCmp, setOpenCmp] = useState(false);
  if (file === undefined) return <div className="h-64 animate-pulse rounded-2xl bg-arena-bg/50" role="status" aria-label="Loading Shot Patterns" />;
  if (!file) {
    return (
      <p className="max-w-2xl text-sm leading-relaxed text-ink-light" data-pattern-unavailable>
        Shot Patterns compares qualified seasons (500+ minutes and 20+ games) with {MATCH_MIN_FGA}+ recorded shots.
        {" "}{!qualified ? `${playerName}'s ${seasonLbl} isn't a qualified season.` : `${playerName} has ${located.toLocaleString("en-US")} recorded shots in ${seasonLbl}.`}
        {" "}Shooting Identity and Shooting Evolution still describe his shots.
      </p>
    );
  }
  const weak = !isCloseMatch(file.pct);
  const i = Math.min(pick, file.matches.length - 1);
  const m = file.matches[i];
  const me = file.player;
  const modes = <PatternModes mode={mode} setMode={setMode} />;
  if (mode === "compare") return <div className="space-y-6" data-pattern-width>{modes}<CompareAnyTwo file={file} /></div>;
  const mWeak = weak || !isCloseMatch(m.pct!);
  const openMethod = () => {
    const d = document.querySelector<HTMLDetailsElement>("[data-pattern-method]");
    if (d) { d.open = true; d.scrollIntoView({ block: "center", behavior: "smooth" }); }
  };
  const method = (
    <details className="text-[13px] leading-relaxed text-stone-light" data-pattern-method>
      <summary className="disclosure-toggle">How Shot Patterns works</summary>
      <ul className="mt-2 max-w-3xl list-disc space-y-1.5 pl-4">
        <li>It compares where on the court a player took his shots (3-foot squares, both sides of the floor together, everything within 4 ft as one area) and how often he shot from each zone per 36 minutes. Accuracy is not part of it.</li>
        <li>The shooting percentile says how close the two patterns are, compared with how close players come to their own next season: the 50th means as close as a typical player is to himself a year later. It is not a share of identical shots, shooting skill or overall playing style, and it isn&rsquo;t the Style Match or Game DNA percentile.</li>
        <li>Bands (provisional): 90th and up very similar, 75th-89th similar, 50th-74th loosely similar; under the 50th there is no close match and the nearest season is shown for reference only.</li>
        <li>The pool is every qualified season since {labelOf(SEASON_MIN)} (500+ minutes, 20+ games) with 200+ recorded shots; a season gets a match with {MATCH_MIN_FGA}+. Matches are other players. The method and its percentiles were fixed before testing on held-out players and untouched 2026-27 games.</li>
        <li>Shot locations can&rsquo;t show defense, shot difficulty or why a shot was taken. Two players can take the same shots in very different roles.</li>
      </ul>
    </details>
  );
  // No close match (owner, Dec 28): his uniqueness is the discovery. His own card and what made the season unusual
  // lead; the nearest seasons follow, quieter, for reference; the full comparison stays one tap away.
  if (weak) {
    return (
      <div className="space-y-6" data-patterns-tab data-pattern-weak="true" data-pattern-width>
        {modes}
        <WeakDiscovery file={file} seasonLbl={seasonLbl} />
        <div className="space-y-3">
        <div data-pattern-next>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">Closest available · for reference only</p>
          {/* Phones (owner, Dec 29): the closest reference season, the comparison, then the others on request. Wider
              screens show all three across. */}
          <AltCards matches={file.matches} pick={i} quiet firstOnlyOnPhone onPick={(j) => { setPick(j); setOpenCmp(true); }} />
        </div>
        <details open={openCmp} onToggle={(e) => setOpenCmp((e.target as HTMLDetailsElement).open)} className="rounded-2xl bg-arena-bg/30 px-3 py-2 sm:px-4" data-pattern-weak-compare>
          <summary className="disclosure-toggle text-sm"><span>Compare his shots with {m.name}, <span className="whitespace-nowrap">{labelOf(m.season)}</span></span></summary>
          {openCmp && <div className="mt-4"><Comparison me={me} m={m} /></div>}
        </details>
        {file.matches.length > 1 && (
          <details className="rounded-2xl bg-arena-bg/30 px-3 py-2 md:hidden" data-pattern-other-refs>
            <summary className="disclosure-toggle text-sm">Other reference seasons ({file.matches.length - 1})</summary>
            <AltCards matches={file.matches} pick={i} quiet skipFirst onPick={(j) => { setPick(j); setOpenCmp(true); }} />
          </details>
        )}
        </div>
        {method}
      </div>
    );
  }
  return (
    <div className="space-y-6" data-patterns-tab data-pattern-width>
      {modes}
      <div>
        {/* What kind of result this is, then the connected face-off (the homepage graphic): his season left, the match
            right, the validated percentile between them. */}
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone" aria-live="polite" data-pattern-selected={i + 1}>
          {mWeak ? `#${i + 1} closest season · not a close match` : i === 0 ? "His closest shooting match" : `#${i + 1} closest shooting match`}
        </p>
        <Faceoff
          a={me}
          b={m}
          weak={mWeak}
          center={<PercentileRing pct={m.pct!} weak={mWeak} />}
          story={mWeak ? NO_CLOSE : autoHeadline(me, m)}
          band={mWeak ? "Shown for reference only" : (patternBand(m.pct!) ?? "")}
        />
        {/* What the percentile measures, beside it (owner, Dec 28), with the full method one tap away. */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-1" data-pattern-method-lead>
          {/* Exactly the calibration (100 × (1 − F(d)), F = players' distances to their own adjacent season), in plain words. */}
          <p className="text-[13px] leading-snug text-ink-light" data-pattern-percentile-line>Shooting percentile: these two seasons are closer than {Math.round(m.pct!)}% of players are to their own next season. It compares where and how often they shoot, not how well.</p>
          <button type="button" onClick={openMethod} className="link-accent inline-flex min-h-11 items-center text-[13px] font-semibold">How the match works <span aria-hidden="true" className="ml-1">›</span></button>
        </div>
      </div>
      <Comparison me={me} m={m} />
      {file.matches.length > 1 && (
        <div data-pattern-next>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">Closest shot patterns</p>
          <AltCards matches={file.matches} pick={i} onPick={setPick} />
        </div>
      )}
      {method}
    </div>
  );
}

/**
 * The closest seasons as the same cards as DNA Daily's "Also close" (team-colour band, portrait over his historical logo,
 * condensed name, rank, season and team, the percentile on the right). Choosing one shows it above (or, for a season
 * with no close match, in the comparison below). Quiet cards are greyer: reference only.
 */
function AltCards({ matches, pick, onPick, quiet = false, firstOnlyOnPhone = false, skipFirst = false }: { matches: PatternProfile[]; pick: number; onPick: (i: number) => void; quiet?: boolean; firstOnlyOnPhone?: boolean; skipFirst?: boolean }) {
  return (
    <ul className="mt-2 grid gap-2 md:grid-cols-3" role="group" aria-label="Closest shot patterns: pick one to compare" data-alt-cards>
      {matches.map((x, j) => {
        if (skipFirst && j === 0) return null;
        const team = displayTeam(x);
        const close = isCloseMatch(x.pct!);
        return (
          <li key={`${x.id}_${x.season}`} className={`min-w-0 ${firstOnlyOnPhone && j > 0 ? "max-md:hidden" : ""}`}>
            <button
              type="button"
              aria-pressed={j === pick}
              onClick={() => onPick(j)}
              className={`group relative grid min-h-[4.5rem] w-full min-w-0 grid-cols-[3.75rem_minmax(0,1fr)_5.25rem] items-center gap-x-2.5 overflow-hidden rounded-xl pl-2 pr-1 text-left ring-1 transition-shadow min-[360px]:grid-cols-[4.75rem_minmax(0,1fr)_6rem] min-[360px]:gap-x-3 ${quiet ? "saturate-[.55]" : ""} ${j === pick && !quiet ? "ring-2 ring-court-orange" : "ring-white/10 [@media(hover:hover)]:hover:ring-white/25"}`}
              style={bandStyle(team, quiet ? 12 : 22)}
              aria-label={`${x.name}, ${labelOf(x.season)} ${team}: #${j + 1} closest shot pattern, ${ordinal(Math.round(x.pct!))} percentile${close ? "" : ", not a close match"}`}
              data-pattern-option={j}
            >
              <span className="self-end"><MatchPortrait x={{ id: x.id, name: x.name, team, season: x.season }} /></span>
              <span className="min-w-0">
                <span className="block font-display text-[15px] italic leading-tight text-ink [overflow-wrap:break-word] min-[360px]:text-base sm:text-lg">{x.name}</span>
                <span className="flex flex-wrap items-center gap-x-1 text-xs text-stone-light tabular">{!quiet && <span className="whitespace-nowrap">#{j + 1} ·</span>}<span className="inline-flex flex-wrap items-center gap-x-1 min-[360px]:flex-nowrap" data-alt-season-team><TeamLogo abbrev={team} season={x.season} size={13} /><span className="whitespace-nowrap">{labelOf(x.season)}</span><span className="whitespace-nowrap">· {team}</span></span></span>
              </span>
              <span className="flex h-full flex-col items-center justify-center border-l border-white/10 text-center" data-pattern-option-pct={Math.round(x.pct!)}>
                <span className={`font-display text-2xl uppercase italic leading-none tabular sm:text-[1.75rem] ${close ? "text-court-orange-bright/90" : "text-stone-light"}`}>{ordinal(Math.round(x.pct!))}</span>
                <span className="mt-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-light">percentile</span>
                {!close && <span className="text-[9.5px] font-semibold uppercase leading-tight tracking-[0.04em] text-stone">Not close</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * No close historical match (owner, Dec 28): his own card, "A shooting pattern of his own", then what made the season
 * unusual from the existing Shooting Identity facts (same ranks, same group) as a two-by-two grid. With only milder
 * tendencies, or none, it says so instead of inventing a standout.
 */
function WeakDiscovery({ file, seasonLbl }: { file: PatternFile; seasonLbl: string }) {
  const me = file.player;
  const team = displayTeam(me);
  const { facts, tier } = identityFacts(file);
  return (
    <div className="space-y-5" data-pattern-none-intro data-identity-tier={tier}>
      <div className="relative grid min-h-[7.5rem] grid-cols-[6.5rem_minmax(0,1fr)] items-end gap-x-3 overflow-hidden rounded-2xl pl-2 ring-1 ring-white/10 min-[400px]:grid-cols-[8rem_minmax(0,1fr)] sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-x-5" style={bandStyle(team, 22)} data-pattern-own-card>
        <span className="self-end"><MatchPortrait x={{ id: me.id, name: me.name, team, season: me.season }} /></span>
        <span className="min-w-0 self-center py-3 pr-3">
          <span className="block font-display text-[1.7rem] uppercase italic leading-[0.95] tracking-wide text-ink [overflow-wrap:break-word] sm:text-5xl">{me.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1 text-sm text-ink-light tabular"><TeamLogo abbrev={team} season={me.season} size={15} />{seasonLbl} · {team}</span>
          {tier !== "none" && <span className="mt-1.5 block text-[11px] font-bold uppercase tracking-[0.1em] text-stone-light" data-pattern-none-label>No close historical match</span>}
        </span>
      </div>
      <div>
        {/* The headline follows the evidence (owner, Dec 29): standouts, milder tendencies, or none. Having no close match
            says nothing about rarity by itself, so the "none" state claims nothing. */}
        <p className="font-display text-2xl uppercase italic leading-tight tracking-wide text-ink sm:text-[2rem]" data-pattern-own={tier}>{tier === "standout" ? "A shooting pattern of his own" : tier === "tendency" ? "His clearest shooting tendencies" : "No close historical match"}</p>
        <p className="mt-1 max-w-3xl text-[13.5px] leading-snug text-ink-light">
          {tier === "standout" ? "No close historical match. These findings stand out compared with players from his season." : tier === "tendency" ? "No close historical match. Nothing reached either end of his season; these were his clearest tendencies." : `No qualified season in COURT DNA (${SEASON_RANGE}) matches his shot locations and volume closely. No individual measure stood out against his season.`}
        </p>
        {facts.length > 0 && <div className="mt-3"><FactGrid facts={facts} /></div>}
        {facts.length > 0 && <p className="mt-2 text-xs text-stone">Compared with the {file.cohort} players with {MATCH_MIN_FGA}+ recorded shots in {seasonLbl}.{facts.some((f) => f.key === "unast2") ? " Unassisted share: his made twos that no teammate assisted (Basketball-Reference); it doesn\u2019t say how each shot was created." : ""}</p>}
      </div>
    </div>
  );
}

function Comparison({ me, m, custom = false }: { me: PatternProfile; m: PatternProfile; custom?: boolean }) {
  const e = useMemo(() => explainMatch(me, m), [me, m]);
  // A pair the visitor chose: describe, never imply the method found them alike ("spread across the court in a similar
  // way" is only said of listed matches).
  const top = (p: PatternProfile) => p.z.indexOf(Math.max(...p.z));
  const sameTopFar = top(me) === top(m) && Math.abs(me.z[top(me)] / me.n - m.z[top(m)] / m.n) >= 0.05;
  const alike = custom
    ? e.match.filter((l) => !l.startsWith("Their shots spread across the court in a similar way") && !(sameTopFar && (l.startsWith("Their most common shot area was the same") || l.startsWith("Both took most of their shots"))))
    : e.match;
  const differ = e.differ;
  const acc = useMemo(() => accuracyRows(me, m), [me, m]);
  // One scale for both players that always holds the largest share shown (owner, Dec 28: Harden's 51% on a "0-50%" scale).
  const scaleMax = zoneScaleMax([...me.z.map((x) => x / me.n), ...m.z.map((x) => x / m.n)], 0.5);
  const A = surname(me.name), B = surname(m.name);
  const sameName = A === B;
  const an = sameName ? `${A} ${labelOf(me.season)}` : A, bn = sameName ? `${B} ${labelOf(m.season)}` : B;
  return (
    <div className="space-y-5" data-pattern-comparison={`${m.id}_${m.season}`} data-pattern-custom={custom ? "true" : undefined}>
      <EvidenceRows a={me} b={m} />
      {/* Courts centred at a capped width: full width would make each half-court over 600 px tall. */}
      <div className="mx-auto max-w-5xl">
      <PatternCourts
        a={{ id: me.id, season: me.season, name: me.name, label: `${me.name} ${labelOf(me.season)}`, sub: `${me.n.toLocaleString("en-US")} shots · ${me.per36.toFixed(1)} per 36 min` }}
        b={{ id: m.id, season: m.season, name: m.name, label: `${m.name} ${labelOf(m.season)}`, sub: `${m.n.toLocaleString("en-US")} shots · ${m.per36.toFixed(1)} per 36 min` }}
      />
      </div>
      {/* Detail on demand (owner, Dec 28): every zone, the plain-words reasons and the accuracy stay one tap away. */}
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
      <details className="rounded-2xl bg-arena-bg/40 px-3 py-2 text-[13px] lg:open:col-span-2" data-pattern-breakdown>
        <summary className="disclosure-toggle">Full shot breakdown</summary>
        <div className="mt-3 max-w-2xl" data-pattern-zones data-zone-scale={scaleMax}>
          <p className="flex flex-wrap gap-x-4 text-xs text-stone"><span><span aria-hidden="true" className="mr-1 inline-block h-2 w-3 rounded-full bg-court-orange align-middle" />{an}</span><span><span aria-hidden="true" className="mr-1 inline-block h-2 w-3 rounded-full bg-[#9fb3d9] align-middle" />{bn}</span><span>Share of each player&rsquo;s shots · bars on one scale (0-{Math.round(scaleMax * 100)}%)</span></p>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 text-[13px] sm:grid-cols-[13rem_minmax(0,1fr)]">
            <span className="sr-only">Zone</span><span className="sr-only">Shares</span>
            {ZONE_KEYS.map((k, i) => {
              const a = me.z[i] / me.n, b = m.z[i] / m.n;
              return (
                <div key={k} className="contents" data-pattern-zone={k}>
                  <span className="col-span-2 text-ink-light sm:col-span-1">{ZONE_LABEL[k]} <span className="text-stone tabular">({me.z[i]} · {m.z[i]} shots)</span></span>
                  <span className="col-span-2 grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-2 gap-y-0.5 sm:col-span-1">
                    <span className="h-2 rounded-full bg-arena-bg/70"><span className="block h-2 rounded-full bg-court-orange" style={{ width: `${Math.min(100, (a / scaleMax) * 100)}%` }} /></span>
                    <span className="text-right text-ink tabular">{pctText(a)}</span>
                    <span className="h-2 rounded-full bg-arena-bg/70"><span className="block h-2 rounded-full bg-[#9fb3d9]" style={{ width: `${Math.min(100, (b / scaleMax) * 100)}%` }} /></span>
                    <span className="text-right text-ink-light tabular">{pctText(b)}</span>
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-stone">{AB3_NOTE}</p>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <Why title={custom ? "Where they\u2019re alike" : "Why their shooting patterns match"} tone="match" lines={alike.length ? alike : ["No shot area stands out for both of them."]} data="match" />
          <Why title={custom ? "Other differences" : "Where they differ"} tone="differ" lines={differ} data="differ" />
          <Why title="How often they shoot" tone="volume" lines={[e.volume]} data="volume" />
        </div>
      </details>
      <details className="rounded-2xl bg-arena-bg/40 px-3 py-2 text-[13px] lg:open:col-span-2" data-pattern-accuracy>
        <summary className="disclosure-toggle">Shooting accuracy · {custom ? "not part of this comparison" : "not part of the match"}</summary>
        {acc.length ? (
          <table className="mt-2 w-full max-w-xl text-left tabular">
            <thead><tr className="text-[11px] uppercase tracking-[0.06em] text-stone"><th className="py-1 font-semibold">Zone</th><th className="py-1 text-right font-semibold">{an}</th><th className="py-1 text-right font-semibold">{bn}</th></tr></thead>
            <tbody>
              {acc.map((r) => (
                <tr key={r.zone} className="border-t border-white/5"><td className="py-1.5 text-ink-light">{ZONE_LABEL[r.zone]}</td><td className="py-1.5 text-right text-ink">{(r.a * 100).toFixed(1)}%</td><td className="py-1.5 text-right text-ink">{(r.b * 100).toFixed(1)}%</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="mt-2 text-stone-light">No zone where both took 75+ shots.</p>}
        <p className="mt-2 text-xs text-stone">Field-goal percentage in zones where both took 75+ shots. Same kinds of shots can come with very different accuracy.</p>
      </details>
      </div>
    </div>
  );
}

function Why({ title, lines, tone, data }: { title: string; lines: string[]; tone: "match" | "differ" | "volume"; data: string }) {
  const c = tone === "match" ? "#8fd6b4" : tone === "differ" ? "#f0a6a6" : "#9fb3d9";
  return (
    <div className="min-w-0 border-l-2 pl-3" style={{ borderColor: `${c}99` }} data-pattern-why={data}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: c }}>{title}</p>
      <ul className="mt-1 space-y-1.5">
        {lines.map((l) => <li key={l} className="text-[14.5px] leading-snug text-ink-light">{l}</li>)}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ two actions: find similar / compare any two */

export type PatternMode = "similar" | "compare";

function PatternModes({ mode, setMode }: { mode: PatternMode; setMode: (m: PatternMode) => void }) {
  const items: [PatternMode, string, string][] = [
    ["similar", "Find similar players", "Who shoots like him?"],
    ["compare", "Compare any two", "How do they shoot differently?"],
  ];
  return (
    <div className="grid grid-cols-2 gap-1.5 sm:max-w-xl" role="group" aria-label="Shot Patterns" data-pattern-modes>
      {items.map(([k, t, sub]) => (
        <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`min-h-14 rounded-xl border px-3 py-2 text-left transition-colors ${mode === k ? "border-court-orange bg-court-orange/15" : "border-white/10 bg-arena-bg/40 hover:bg-arena-bg/70"}`} data-pattern-mode={k}>
          <span className="block text-sm font-semibold leading-tight text-ink">{t}</span>
          <span className="mt-0.5 block text-[11.5px] leading-tight text-stone-light">{sub}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Compare any two (Dec 28 brief): the visitor picks a second player-season with a Shot Patterns profile (qualified,
 * MATCH_MIN_FGA+ recorded shots) and sees both side by side with the same courts, zone shares and volume as a listed
 * match. Descriptive only: no similarity score is computed for a chosen pair (Dec 17 research: the frozen percentile
 * misleads for arbitrary pairs). If the pick happens to be one of his listed matches, that validated percentile is named.
 */
function CompareAnyTwo({ file }: { file: PatternFile }) {
  const me = file.player;
  // The chosen player-season lives in the address (?vs=id_season), so refresh, Back and a shared link keep the pair.
  const [other, setOther] = useState<{ id: string; name: string; season: number } | null>(() => {
    if (typeof window === "undefined") return null;
    const m = /^([a-z0-9]+)_(\d{4})$/.exec(new URLSearchParams(window.location.search).get("vs") ?? "");
    return m ? { id: m[1], name: "", season: parseInt(m[2], 10) } : null;
  });
  useEffect(() => {
    const u = new URL(window.location.href);
    if (other) u.searchParams.set("vs", `${other.id}_${other.season}`); else u.searchParams.delete("vs");
    if (u.href !== window.location.href) window.history.replaceState(window.history.state, "", u.href);
  }, [other]);
  const [avail, setAvail] = useState<{ id: string; seasons: number[] } | null>(null);
  const otherId = other?.id ?? null;
  useEffect(() => {
    if (!otherId) return;
    let on = true;
    loadEvolutionFile(otherId)
      .then((f) => on && setAvail({ id: otherId, seasons: (f?.seasons ?? []).filter((x) => x.match && !x.live).map((x) => x.season) }))
      .catch(() => on && setAvail({ id: otherId, seasons: [] }));
    return () => { on = false; };
  }, [otherId]);
  const seasons = other && avail?.id === other.id ? avail.seasons : null;
  const season = other && seasons?.length ? (seasons.includes(other.season) ? other.season : seasons[seasons.length - 1]) : null;
  const self = other != null && other.id === me.id && season === me.season;
  const pf = usePatternFile(other?.id ?? "", season ?? 0, other != null && season != null && !self);
  const listed = other && season != null ? file.matches.find((x) => x.id === other.id && x.season === season) : undefined;
  const otherName = pf?.player.name || other?.name || "";
  return (
    <div className="space-y-5" data-compare-any-two>
      <div className="max-w-xl">
        <PlayerAutocomplete
          seasonPool="all"
          preferredSeason={me.season}
          clearOnSelect
          label={`Compare ${surname(me.name)} with`}
          placeholder={`Compare ${surname(me.name)} with…`}
          onSelect={(p) => setOther({ id: p.id, name: p.name, season: p.season })}
        />
      </div>
      {other && seasons === null && <div className="h-10 max-w-xl animate-pulse rounded-xl bg-arena-bg/50" role="status" aria-label="Loading his seasons" />}
      {other && seasons?.length === 0 && (
        <p className="max-w-xl text-sm text-ink-light" data-compare-none>{otherName || "That player"} has no season with {MATCH_MIN_FGA}+ recorded shots in a qualified season (500+ minutes, 20+ games), so there is no shot pattern to compare.</p>
      )}
      {other && season != null && seasons && seasons.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-compare-pick>
          <p className="text-sm font-semibold text-ink">{otherName}</p>
          <label className="flex items-center gap-2 text-sm text-stone-light">
            <span>Season</span>
            <select value={season} onChange={(e) => setOther({ ...other, season: parseInt(e.target.value, 10) })} className="min-h-11 rounded-lg border border-white/15 bg-arena-bg px-2 text-ink" data-compare-season>
              {seasons.map((x) => <option key={x} value={x}>{labelOf(x)}</option>)}
            </select>
          </label>
        </div>
      )}
      {self && <p className="text-sm text-ink-light">That&rsquo;s the season on screen. Pick another season or player.</p>}
      {other && season != null && !self && (pf === undefined ? (
        <div className="h-64 animate-pulse rounded-2xl bg-arena-bg/50" role="status" aria-label="Loading his shots" />
      ) : !pf ? (
        <p className="text-sm text-stone-light">Couldn&rsquo;t load that season&rsquo;s shots.</p>
      ) : (
        <>
          <Faceoff a={me} b={pf.player} weak={false} center={<VsRing />} story={pairHeadline(me, pf.player)} band="Your comparison · no similarity score" />
          {listed && <p className="text-sm text-ink-light" data-compare-listed>{otherName} {labelOf(season)} is also one of {surname(me.name)}&rsquo;s closest shot patterns: <span className="font-semibold text-court-orange-bright">{ordinal(Math.round(listed.pct!))} percentile</span>.</p>}
          <Comparison me={me} m={pf.player} custom />
          <Link href={`/compare?a=${me.id}_${me.season}&b=${pf.player.id}_${pf.player.season}`} className="link-accent inline-flex min-h-11 items-center text-sm" data-compare-overall>Compare their overall playing style <span aria-hidden="true" className="ml-1">→</span></Link>
        </>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ the face-off (shared with the homepage) */

/** The homepage's connected face-off (owner, Dec 28): the selected season left, the other right, team colours behind
 *  the portraits, the centre (percentile or VS) on the seam, one headline and its label under them. */
function Faceoff({ a, b, center, story, band, weak }: { a: PatternProfile; b: PatternProfile; center: React.ReactNode; story: string; band: string; weak: boolean }) {
  const ta = displayTeam(a), tb = displayTeam(b);
  const [kinds, setKinds] = useState<{ a: string; b: string }>({ a: "tile", b: "tile" });
  const kindA = useCallback((k: string) => setKinds((s) => (s.a === k ? s : { ...s, a: k })), []);
  const kindB = useCallback((k: string) => setKinds((s) => (s.b === k ? s : { ...s, b: k })), []);
  const framed = kinds.a === "portrait" || kinds.b === "portrait";
  return (
    <div style={seriesVars(ta, tb) as React.CSSProperties} data-pattern-faceoff={weak ? "weak" : "close"}>
      <div className={`overflow-hidden rounded-3xl bg-arena-panel/70 ${weak ? "saturate-[.55]" : ""}`}>
        <div className="relative grid grid-cols-2 items-stretch [@media(max-width:17.5em)]:grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <FaceoffSide p={a} framed={framed} onKind={kindA} />
          <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex aspect-[2/0.73] translate-y-[6%] items-end justify-center [@media(max-width:17.5em)]:static [@media(max-width:17.5em)]:order-first [@media(max-width:17.5em)]:aspect-auto [@media(max-width:17.5em)]:translate-y-0 [@media(max-width:17.5em)]:py-3 sm:static sm:z-auto sm:aspect-auto sm:translate-y-0 sm:flex-col sm:items-center sm:justify-center sm:px-4 sm:py-4" data-pattern-ring>
            {center}
          </div>
          <FaceoffSide p={b} right framed={framed} onKind={kindB} />
        </div>
        <div className="border-t border-[var(--line)] px-4 py-3 text-center sm:py-4">
          <p className={`font-display text-xl uppercase italic leading-tight tracking-wide sm:text-3xl ${weak ? "text-ink-light" : "text-ink"}`} data-pattern-story>{story}</p>
          {band && <p className={`mt-1 text-[11px] font-bold uppercase tracking-[0.1em] sm:text-xs ${weak ? "text-stone-light" : "text-court-orange-bright"}`} data-pattern-band>{band}</p>}
        </div>
      </div>
    </div>
  );
}

function PercentileRing({ pct, weak }: { pct: number; weak: boolean }) {
  const v = Math.round(pct);
  return (
    <div className={`score-ring h-[5.25rem] w-[5.25rem] shadow-[0_6px_24px_rgb(0_0_0/0.45)] sm:h-36 sm:w-36 sm:shadow-none ${weak ? "!border-stone/60" : ""}`} role="img" aria-label={`Shooting percentile: ${ordinal(v)}${weak ? ", not a close match" : ""}`} data-pattern-pct={v}>
      <span className={`font-display text-[1.85rem] leading-none tabular sm:text-6xl ${weak ? "text-ink-light" : "text-court-orange-bright"}`}>{ordinal(v)}</span>
      <span className="mt-0.5 text-center text-[8px] font-bold uppercase leading-tight tracking-[0.1em] text-ink sm:text-[10px]">Shooting<br />percentile</span>
    </div>
  );
}

/** A chosen pair has no score: the centre says so instead of showing a number. */
function VsRing() {
  return (
    <div className="score-ring h-[4.5rem] w-[4.5rem] shadow-[0_6px_24px_rgb(0_0_0/0.45)] sm:h-28 sm:w-28 sm:shadow-none" role="img" aria-label="Versus: a side-by-side comparison with no similarity score" data-pattern-vs>
      <span className="font-display text-[1.7rem] italic leading-none text-ink sm:text-5xl">VS</span>
    </div>
  );
}

/** The automatic match's headline: the owner's written line for the four homepage pairs, else the existing story card. */
function autoHeadline(a: PatternProfile, b: PatternProfile): string {
  const preset = SHOT_MATCH_PRESETS.find((x) => x.a.id === a.id && x.a.season === a.season && x.b.id === b.id && x.b.season === b.season);
  return preset?.story ?? matchStory(a, b)[0]?.title ?? "";
}

/** A chosen pair's headline: its biggest difference in where they shot (shares with one decimal where it is close). */
function pairHeadline(a: PatternProfile, b: PatternProfile): string {
  const sa = a.z.map((x) => x / a.n), sb = b.z.map((x) => x / b.n);
  const g = ZONE_KEYS.map((k, i) => ({ k, i, d: sb[i] - sa[i] })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0];
  const A = surname(a.name), B = surname(b.name);
  const an = A === B ? `${A} ${labelOf(a.season)}` : A, bn = A === B ? `${B} ${labelOf(b.season)}` : B;
  if (Math.abs(g.d) < 0.03) return "Nearly the same shot mix";
  return `${g.d > 0 ? bn : an} relied more on ${ZONE_FAN[g.k].noun}`;
}

/**
 * The evidence (owner, Dec 28): both players named above their columns, then the existing three choices (matchColumns:
 * the shared or most common zone, shot volume, the biggest other difference) as aligned rows with one shared label.
 */
function EvidenceRows({ a, b }: { a: PatternProfile; b: PatternProfile }) {
  const A = surname(a.name), B = surname(b.name);
  const an = A === B ? `${A} ${labelOf(a.season)}` : A, bn = A === B ? `${B} ${labelOf(b.season)}` : B;
  // matchColumns can name one zone twice (most common for both and also the biggest gap, as for Tatum and Harden):
  // keep its first row and fill the place with the next-largest gap in another zone, worded the same way.
  const cols: StatColumn[] = [];
  for (const c of matchColumns(a, b)) if (!c.zone || !cols.some((x) => x.zone === c.zone)) cols.push(c);
  if (cols.length < 3) {
    const used = new Set(cols.map((c) => c.zone));
    const g = ZONE_KEYS.map((k, i) => ({ k, sa: a.z[i] / a.n, sb: b.z[i] / b.n })).filter((x) => !used.has(x.k)).sort((x, y) => Math.abs(y.sb - y.sa) - Math.abs(x.sb - x.sa))[0];
    if (g) cols.push({ key: "differ", zone: g.k, label: ZONE_SHORT[g.k], phrase: `${g.sb > g.sa ? bn : an} took ${Math.abs(g.sb - g.sa) < 0.03 ? "slightly " : ""}more`, a: { label: an, value: pctText(g.sa) }, b: { label: bn, value: pctText(g.sb) } });
  }
  return (
    <div data-pattern-evidence>
      {/* Desktop and tablets (owner, Dec 28 mockup): the three comparisons as equal cards across the full width, each
          with its label, both numbers named, and the plain-words difference. */}
      <ul className="hidden gap-3 md:grid md:grid-cols-3" data-pattern-evidence-cards>
        {cols.map((c) => {
          const per36 = c.key === "often";
          return (
            <li key={`${c.key}-${c.zone ?? ""}`} className="flex min-w-0 flex-col rounded-2xl bg-arena-panel/60 px-4 pb-3.5 pt-3 text-center ring-1 ring-white/[0.08]" data-pattern-card={c.key}>
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-light">{per36 ? "Shots per 36 minutes" : c.label.replace("*", "")}</span>
              <span className="mt-2 grid grid-cols-2 gap-2">
                {[{ v: c.a.value, n: an, tone: "text-[var(--series-a)]" }, { v: c.b.value, n: bn, tone: "text-[var(--series-b)]" }].map((x) => (
                  <span key={x.n} className="min-w-0">
                    <span className="block font-sans text-[2rem] font-bold leading-none tracking-tight text-ink tabular-nums lg:text-[2.5rem]">{x.v}</span>
                    <span className={`mt-1 block truncate text-xs font-semibold ${x.tone}`}>{x.n}</span>
                  </span>
                ))}
              </span>
              <span className="mt-2 text-[12.5px] leading-snug text-stone-light">{c.phrase}</span>
            </li>
          );
        })}
      </ul>
      <div className="overflow-hidden rounded-2xl bg-arena-panel/60 md:hidden">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] items-end gap-2 border-b border-[var(--line)] px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em]">
          <span className="truncate text-[var(--series-a)]">{an}</span>
          <span className="text-center text-stone">Compared</span>
          <span className="truncate text-right text-[var(--series-b)]">{bn}</span>
        </div>
        {cols.map((c) => {
          const per36 = c.key === "often";
          return (
            <div key={`${c.key}-${c.zone ?? ""}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] items-center gap-2 border-b border-[var(--line)] px-4 py-3 last:border-b-0" data-pattern-row={c.key}>
              <span className="text-2xl font-bold leading-none text-ink tabular sm:text-3xl">{c.a.value}</span>
              <span className="min-w-0 text-center">
                <span className="block text-[13.5px] font-semibold leading-tight text-ink">{per36 ? "Shots per 36 minutes" : c.label.replace("*", "")}</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-stone-light">{c.phrase}</span>
              </span>
              <span className="text-right text-2xl font-bold leading-none text-ink tabular sm:text-3xl">{c.b.value}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 px-1 text-[11.5px] leading-snug text-stone md:mt-2">
        Shots per 36 minutes: shot attempts adjusted for playing time.{cols.some((c) => c.zone === "ab3") ? ` ${AB3_NOTE}` : ""}
      </p>
    </div>
  );
}
