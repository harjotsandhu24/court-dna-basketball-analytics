"use client";

/**
 * PROPOSALS ONLY (owner request, Dec 16): illustrations of the simplified Shooting DNA, built from the real components
 * and data so portraits, logos and numbers are real. Shown only on /qa/proposals/shooting-dna (preview deployments,
 * not linked, not indexed). Nothing here changes an existing page.
 */
import Link from "@/components/AppLink";
import { useEffect, useMemo, useState } from "react";
import FitName from "@/components/FitName";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import ShotCourtPreview from "@/components/ShotCourtPreview";
import ShootingDna from "@/components/ShootingDna";
import ShootingEvolution from "@/components/shooting/ShootingEvolution";
import { pairColors, seriesVars } from "@/lib/teamChartColors";
import { teamColors } from "@/lib/teamColors";
import { teamLabel } from "@/lib/format";
import { seasonLabel } from "@/lib/config";
import { ordinal } from "@/lib/gameMatch/strength";
import { BASKET, COURT_H, COURT_W, threeLineFor, threePointLinePath, zonePathsFor, ZONE_ORDER } from "@/lib/courtGeometry";
import { COURT_BG, LINE_COLOR } from "@/lib/courtColors";
import { shareFill } from "@/lib/shotZones";
import { decodeShots, loadPlayerShots, type Shot, type ShotFile } from "@/lib/shotLocations";
import { displayTeam, EVOLUTION_METRICS, evolutionChanges, evolutionSeries, identityFacts, isCloseMatch, NO_CLOSE, patternBand, type EvolutionFile, type PatternFile, type PatternProfile } from "@/lib/shotPatterns";
import { evolutionHeadline, identityLabel, identityPlain, matchStory, type StoryCard } from "@/lib/shotPatternsStory";
import { loadEvolutionFile, loadPatternFile } from "@/lib/shotPatternsData";
import { zoneLines, VERDICT_TEXT } from "@/lib/gameShooting";
import type { GameShootingPayload } from "@/lib/live/gameShootingServer";
import { LIVE_SEASON } from "@/lib/liveSeason";

const lbl = (s: number) => seasonLabel(s);
const pc = (v: number) => `${Math.round(v * 100)}%`;

function usePattern(id: string, season: number) {
  const [f, setF] = useState<PatternFile | null>(null);
  useEffect(() => { loadPatternFile(id, season).then(setF).catch(() => setF(null)); }, [id, season]);
  return f;
}
function useShots(id: string, season: number) {
  const [s, setS] = useState<Shot[] | null>(null);
  useEffect(() => { loadPlayerShots(id, season).then((f) => setS(decodeShots(f))).catch(() => setS(null)); }, [id, season]);
  return s;
}

/* ---------------------------------------------------------------- the face-off (Compare preview's structure) */

function Side({ p, right }: { p: PatternProfile; right?: boolean }) {
  const team = displayTeam(p);
  const [c1] = teamColors(team);
  return (
    <div className="flex min-w-0 flex-col justify-end" style={{ background: `linear-gradient(${right ? "270deg" : "90deg"}, color-mix(in srgb, ${c1} 46%, transparent) 0%, color-mix(in srgb, ${c1} 26%, transparent) 55%, transparent 100%)` }}>
      <div className={`flex min-w-0 flex-col gap-2 px-3 pt-4 ${right ? "items-end text-right" : "items-start"}`}>
        <div className={`stand flex w-full ${right ? "justify-end" : "justify-start"}`}>
          <div className="photo-resp wide fluid photo-blend-sides [&_[data-portrait-stage]]:!hidden" style={{ "--m": "132px", "--d": "250px" } as React.CSSProperties}>
            <PlayerPhoto playerId={p.id} name={p.name} team={team} season={p.season} size={280} shape="wide" rounded="lg" decorative bare preferCutout logoSide={right ? "right" : "left"} />
          </div>
        </div>
        <div className="w-full min-w-0 pb-4">
          <p className={`name-fit-box masthead font-display text-xl leading-[0.92] sm:text-4xl ${right ? "text-[var(--series-b)]" : "text-[var(--series-a)]"}`}><FitName name={p.name} /></p>
          <p className={`mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-light sm:text-sm ${right ? "justify-end" : ""}`}><TeamLogo abbrev={team} season={p.season} size={18} /><span className="tabular">{lbl(p.season)}</span><span>· {teamLabel(p.team)}</span></p>
        </div>
      </div>
    </div>
  );
}

export function Faceoff({ me, m, pct }: { me: PatternProfile; m: PatternProfile; pct: number }) {
  const close = isCloseMatch(pct);
  const word = close ? patternBand(pct)! : NO_CLOSE;
  const ta = displayTeam(me), tb = displayTeam(m);
  return (
    <div className="grid grid-cols-2 items-stretch overflow-hidden rounded-3xl bg-arena-panel/70 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]" style={seriesVars(ta, tb) as React.CSSProperties} data-series-a={pairColors(ta, tb).a} data-proposal-faceoff>
      <Side p={me} />
      <div className="order-first col-span-2 flex items-center justify-center gap-3 border-b border-[var(--line)] px-4 py-3 sm:order-none sm:col-span-1 sm:flex-col sm:gap-0 sm:border-0 sm:py-4">
        <div className="score-ring h-[5.25rem] w-[5.25rem] sm:h-36 sm:w-36" role="img" aria-label={`Shooting percentile ${ordinal(Math.round(pct))}: ${word}`}>
          <span className="font-display text-4xl leading-none text-ink tabular sm:text-6xl">{ordinal(Math.round(pct))}</span>
          <span className="text-[10px] text-stone-light sm:text-xs">percentile</span>
        </div>
        <span className="flex flex-col items-start sm:items-center">
          <span className="max-w-[11rem] text-sm font-semibold leading-tight text-ink-light sm:mt-2 sm:max-w-[10rem] sm:text-center sm:text-xs">{word}</span>
          <span className="mt-0.5 text-[11px] text-stone sm:text-center">How alike their shooting was</span>
        </span>
      </div>
      <Side p={m} right />
    </div>
  );
}

export function StoryCards({ cards }: { cards: StoryCard[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-3" data-proposal-story>
      {cards.map((c) => (
        <div key={c.key} className="min-w-0 rounded-2xl bg-arena-bg/50 p-4 ring-1 ring-white/5">
          <p className="font-display text-sm uppercase italic tracking-wide text-court-orange-bright">{c.eyebrow}</p>
          <p className="mt-1 text-[15px] font-semibold leading-snug text-ink">{c.title}</p>
          {c.a && c.b && (
            <dl className="mt-3 grid grid-cols-2 gap-2">
              {[c.a, c.b].map((x, i) => (
                <div key={i} className="min-w-0">
                  <dt className={`text-[11px] leading-tight ${i ? "text-[var(--series-b)]" : "text-[var(--series-a)]"}`}>{x.label}</dt>
                  <dd className="text-2xl font-bold text-ink tabular">{x.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {c.key === "often" && <p className="mt-1 text-[11px] text-stone">Shots per 36 minutes</p>}
        </div>
      ))}
    </div>
  );
}

function TwoCourts({ a, b, sa, sb }: { a: PatternProfile; b: PatternProfile; sa: Shot[] | null; sb: Shot[] | null }) {
  return (
    <div className="grid max-w-[900px] grid-cols-2 gap-2 sm:gap-4">
      {([[a, sa], [b, sb]] as const).map(([p, s], i) => (
        <figure key={i} className="min-w-0">
          <ShotCourtPreview shots={s} season={p.season} label={`${p.name} ${lbl(p.season)}: every recorded shot`} />
          <figcaption className={`mt-1 text-[12px] font-semibold ${i ? "text-[var(--series-b)]" : "text-[var(--series-a)]"}`}>{p.name} {lbl(p.season)} <span className="font-normal text-stone">· {p.n.toLocaleString("en-US")} shots</span></figcaption>
        </figure>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- 1. Shot Profiles with two experiences */

const EXAMPLES = [
  { id: "tatumja01", season: 2020, tag: "Strong match" },
  { id: "thompkl01", season: 2016, tag: "Loose match" },
  { id: "hardeja01", season: 2019, tag: "No close match" },
];

export function TwoExperiences() {
  const [ex, setEx] = useState(0);
  const [view, setView] = useState<"chart" | "dna">("dna");
  const [tab, setTab] = useState<"who" | "what" | "how">("who");
  const e = EXAMPLES[ex];
  const f = usePattern(e.id, e.season);
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Example">
        {EXAMPLES.map((x, i) => <button key={x.id} type="button" aria-pressed={ex === i} onClick={() => setEx(i)} className={`seg ${ex === i ? "seg-on" : ""}`}>{x.tag}</button>)}
      </div>
      <div className="rounded-3xl bg-arena-panel/40 p-3 sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone">Unchanged: player and season pickers, player card</p>
        {/* The two experiences, side by side with equal weight; the pickers above stay shared. */}
        <div className="mt-3 grid grid-cols-2 gap-2" role="tablist" aria-label="Shot Profiles view" data-proposal-switch>
          {([["chart", "Shot Chart", "Where he shoots"], ["dna", "Shooting DNA", "Who shoots like him, what makes him different, how he changed"]] as const).map(([k, t, sub]) => (
            <button key={k} role="tab" aria-selected={view === k} type="button" onClick={() => setView(k)} className={`min-h-16 rounded-2xl border px-3 py-2.5 text-left transition-colors ${view === k ? "border-court-orange bg-court-orange/15" : "border-line bg-arena-bg/40 hover:border-line-strong"}`}>
              <span className="block font-display text-lg uppercase italic leading-none tracking-wide text-ink sm:text-2xl">{t}</span>
              <span className="mt-1 block text-[11.5px] leading-tight text-stone-light sm:text-[13px]">{sub}</span>
            </button>
          ))}
        </div>
        {view === "chart" ? (
          <p className="mt-4 rounded-2xl bg-arena-bg/50 p-6 text-sm text-stone-light">The existing interactive court, zones, filters, deep-three selection and zone statistics, unchanged.</p>
        ) : !f ? (
          <div className="mt-4 h-96 animate-pulse rounded-2xl bg-arena-bg/50" />
        ) : (
          <div className="mt-4">
            <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Shooting DNA questions">
              {([["who", "Who shoots like him?"], ["what", "What makes him different?"], ["how", "How has he changed?"]] as const).map(([k, q]) => (
                <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={`seg min-h-12 justify-center whitespace-normal px-2 text-center text-[12.5px] font-semibold leading-tight sm:text-sm ${tab === k ? "seg-on" : ""}`}>{q}</button>
              ))}
            </div>
            <div className="mt-4">
              {tab === "who" && <WhoTab f={f} />}
              {tab === "what" && <IdentityProposal f={f} />}
              {tab === "how" && <EvolutionProposal id={e.id} name={f.player.name} season={e.season} />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function WhoTab({ f }: { f: PatternFile }) {
  const m = f.matches[0];
  const sa = useShots(f.player.id, f.player.season), sb = useShots(m.id, m.season);
  if (!isCloseMatch(f.pct)) return <NoCloseProposal f={f} />;
  const ta = displayTeam(f.player), tb = displayTeam(m);
  return (
    <div className="space-y-4" style={seriesVars(ta, tb) as React.CSSProperties}>
      <Faceoff me={f.player} m={m} pct={f.pct} />
      <StoryCards cards={matchStory(f.player, m)} />
      <TwoCourts a={f.player} b={m} sa={sa} sb={sb} />
      <NextClosest f={f} />
      <p className="text-xs text-stone">Below, unchanged and one tap away: share of shots by zone, how well they made them, heat map, and how the match works.</p>
    </div>
  );
}

function NextClosest({ f }: { f: PatternFile }) {
  return (
    <div>
      <p className="font-display text-sm uppercase italic tracking-wide text-stone-light">Next closest <span className="text-court-orange">{"//"}</span></p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {f.matches.slice(1).map((x) => (
          <div key={`${x.id}${x.season}`} className="flex min-h-14 items-center gap-2 rounded-xl border border-line bg-arena-bg/40 px-2 py-1.5">
            <span className="w-14 shrink-0"><PlayerPhoto playerId={x.id} name={x.name} team={displayTeam(x)} season={x.season} size={56} rounded="lg" decorative /></span>
            <span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold leading-tight text-ink">{x.name}</span><span className="flex items-center gap-1 text-[11px] text-stone tabular"><TeamLogo abbrev={displayTeam(x)} season={x.season} size={13} />{lbl(x.season)}</span></span>
            <span className="text-right"><span className="block font-display text-xl italic leading-none text-court-orange-bright tabular">{ordinal(Math.round(x.pct!))}</span><span className="text-[9px] font-bold uppercase tracking-[0.1em] text-stone">percentile</span></span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- 2. No close match */

export function NoCloseProposal({ f }: { f: PatternFile }) {
  const { facts } = identityFacts(f, 3);
  const m = f.matches[0];
  return (
    <div className="space-y-4" data-proposal-noclose>
      <div className="flex items-center gap-4 rounded-3xl p-4 sm:p-5" style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${teamColors(displayTeam(f.player))[0]} 40%, transparent), transparent 80%)` }}>
        <span className="w-24 shrink-0 sm:w-36"><PlayerPhoto playerId={f.player.id} name={f.player.name} team={displayTeam(f.player)} season={f.player.season} size={160} shape="wide" rounded="lg" decorative bare preferCutout /></span>
        <div className="min-w-0">
          <p className="font-display text-sm uppercase italic tracking-wide text-court-orange-bright">No close shooting match</p>
          <p className="masthead font-display text-2xl leading-none text-ink sm:text-4xl">What made his shooting different?</p>
          <p className="mt-1 text-[13px] text-stone-light">{f.player.name}, {lbl(f.player.season)}. No qualified season in COURT DNA comes close, so here&rsquo;s what stood out.</p>
        </div>
      </div>
      <IdentityCards facts={facts} />
      <div className="flex items-center gap-3 rounded-xl border border-line/70 bg-arena-bg/30 px-3 py-2 text-[13px] text-stone-light">
        <span className="w-10 shrink-0 opacity-80"><PlayerPhoto playerId={m.id} name={m.name} team={displayTeam(m)} season={m.season} size={40} rounded="lg" decorative /></span>
        <span className="min-w-0 flex-1">Closest available, for reference: <span className="font-semibold text-ink-light">{m.name} {lbl(m.season)}</span> · {ordinal(Math.round(m.pct!))} percentile, not a close match</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- 3. Shooting Identity */

function IdentityCards({ facts }: { facts: ReturnType<typeof identityFacts>["facts"] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3" data-proposal-identity>
      {facts.map((x) => {
        const p = identityPlain(x);
        return (
          <div key={x.key} className="min-w-0 rounded-2xl bg-arena-bg/50 p-4 ring-1 ring-white/5">
            <p className="font-display text-base uppercase italic tracking-wide text-court-orange-bright">{identityLabel(x)}</p>
            <p className="mt-1 text-3xl font-bold text-ink tabular">{p.figure}</p>
            <p className="text-[13.5px] leading-snug text-ink-light">{p.text}</p>
            <p className="mt-1 text-[11.5px] text-stone">{p.rank.charAt(0).toUpperCase() + p.rank.slice(1)}</p>
          </div>
        );
      })}
    </div>
  );
}

export function IdentityProposal({ f }: { f: PatternFile }) {
  const { facts } = identityFacts(f, 3);
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-stone-light">Compared once with the {f.cohort} players who took 300+ shots in {lbl(f.season)}.</p>
      {facts.length ? <IdentityCards facts={facts} /> : <p className="text-sm text-ink-light">Nothing in his shooting was near either end of his season: a typical shot mix.</p>}
      {facts.some((x) => x.key === "unast2") && <p className="text-xs text-stone">Without an assist: made twos that no teammate assisted (Basketball-Reference). That isn&rsquo;t the same as isolation scoring.</p>}
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">Kept as it is: where he shoots, where his points come from, how well he shoots</p>
        <ShootingDna playerId={f.player.id} playerName={f.player.name} season={f.season} seasonLabel={lbl(f.season)} trustedFga={null} embedded />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- 4. Shooting Evolution */

export function EvolutionProposal({ id, name, season }: { id: string; name: string; season: number }) {
  const [file, setFile] = useState<EvolutionFile | null>(null);
  useEffect(() => { loadEvolutionFile(id).then(setFile).catch(() => setFile(null)); }, [id]);
  const story = useMemo(() => {
    if (!file) return null;
    // The measure with the biggest named career change leads (three-point share first on ties).
    let best: { key: string; noun: string; h: ReturnType<typeof evolutionHeadline>; size: number } | null = null;
    for (const m of EVOLUTION_METRICS) {
      if (m.key === "per36") continue;
      const pts = evolutionSeries(file, m.key);
      const ch = evolutionChanges(pts, m.key);
      const h = evolutionHeadline(name, m.noun, m.key, pts, ch);
      const size = h?.from && h.to ? Math.abs(h.to.value! - h.from.value!) : 0;
      if (ch.length && (!best || size > best.size + 0.02)) best = { key: m.key, noun: m.noun, h, size };
    }
    return best;
  }, [file, name]);
  return (
    <div className="space-y-4">
      {story?.h?.from && story.h.to ? (
        <div className="rounded-3xl bg-arena-bg/50 p-4 ring-1 ring-white/5 sm:p-5" data-proposal-evolution-headline>
          <p className="font-display text-sm uppercase italic tracking-wide text-court-orange-bright">{name}</p>
          <p className="masthead font-display text-2xl leading-tight text-ink sm:text-4xl">{story.h.title}</p>
          <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-2">
            <span><span className="block text-xs text-stone">{lbl(story.h.from.season)}</span><span className="text-3xl font-bold text-ink tabular">{pc(story.h.from.value!)}</span></span>
            <span aria-hidden="true" className="pb-2 text-2xl text-court-orange">→</span>
            <span><span className="block text-xs text-stone">{lbl(story.h.to.season)}</span><span className="text-3xl font-bold text-court-orange-bright tabular">{pc(story.h.to.value!)}</span></span>
            <span className="pb-1.5 text-sm text-stone-light">{story.noun.replace(/^share of /, "of his shots: ")}</span>
          </div>
        </div>
      ) : (
        <p className="text-sm text-stone-light">No big change in where he shot.</p>
      )}
      <ShootingEvolution playerId={id} playerName={name} season={season} live={null} />
    </div>
  );
}

/* ---------------------------------------------------------------- 5. Game Shooting DNA */

const fileOf = (packed: string): ShotFile => ({ v: 2, s: packed, attempts: packed.length / 5 }) as unknown as ShotFile;
const NOUN: Record<string, string> = { rim: "shots at the rim", short: "shots from 3-10 ft", mid: "mid-range shots", long2: "long twos", corner3: "corner threes", ab3: "above-the-break threes", deep3: "deep threes" };

export function GameProposal({ gameId, playerId, name }: { gameId: string; playerId: string; name: string }) {
  const [d, setD] = useState<GameShootingPayload | null | "error">(null);
  useEffect(() => { fetch(`/api/live/game-shooting/${gameId}/${playerId}`).then((r) => (r.ok ? r.json() : "error")).then(setD).catch(() => setD("error")); }, [gameId, playerId]);
  if (d === "error") return <p className="text-sm text-stone">Live game data isn&rsquo;t available here.</p>;
  if (!d) return <div className="h-80 animate-pulse rounded-2xl bg-arena-bg/50" />;
  const b = d.before;
  const usual = b.usual ?? b.z.map((x) => x / b.shots);
  const n = d.game.shots;
  const lines = zoneLines(d.game.z, usual);
  const cards = [...lines.more.map((l) => ({ ...l, more: true })), ...lines.fewer.map((l) => ({ ...l, more: false }))].slice(0, 3);
  const unusual = b.verdict === "unusual";
  return (
    <div className="space-y-4" data-proposal-game>
      <p className={`font-display text-2xl uppercase italic leading-tight tracking-wide sm:text-3xl ${unusual ? "text-court-orange-bright" : "text-[#8fd6b4]"}`}>{VERDICT_TEXT[b.verdict]}</p>
      {cards.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {cards.map((c) => (
            <div key={c.zone} className="rounded-2xl bg-arena-bg/50 p-4 ring-1 ring-white/5">
              <p className="font-display text-base uppercase italic tracking-wide text-ink">{c.more ? "More" : "Fewer"} {NOUN[c.zone]} {c.more ? "than usual" : ""}</p>
              <div className="mt-2 flex items-end gap-5">
                <span><span className="block text-3xl font-bold text-court-orange-bright tabular">{pc(c.game / n)}</span><span className="text-xs text-stone">tonight ({c.game} of {n})</span></span>
                <span><span className="block text-3xl font-bold text-[#9fb3d9] tabular">{pc(c.usual)}</span><span className="text-xs text-stone">usually</span></span>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="grid max-w-[820px] grid-cols-2 gap-2 sm:gap-4">
        <figure className="min-w-0">
          <ShotCourtPreview shots={decodeShots(fileOf(d.game.packed))} season={LIVE_SEASON} label={`${name}'s shots tonight`} />
          <figcaption className="mt-1 text-[13px] font-semibold text-ink">Tonight <span className="font-normal text-stone">· every shot ({n})</span></figcaption>
        </figure>
        <figure className="min-w-0">
          <ZoneShareCourt z={b.z} season={LIVE_SEASON} label={`${name}'s usual shot mix by zone`} />
          <figcaption className="mt-1 text-[13px] font-semibold text-ink">Usually <span className="font-normal text-stone">· share of his shots by zone, {b.games} games before this one</span></figcaption>
        </figure>
      </div>
      <p className="text-xs text-stone">Same court, same zones as the Shot Chart. The heat map stays available as an option. Below, unchanged: every zone tonight vs usual with shot counts, whole-season option, and how &ldquo;unusual&rdquo; is decided.</p>
    </div>
  );
}

/** His usual mix drawn on the Shot Chart's own zones and colour scale (six court zones; corner threes sit in "threes"). */
export function ZoneShareCourt({ z, season, label }: { z: number[]; season: number; label: string }) {
  const n = z.reduce((a, b) => a + b, 0) || 1;
  const six: Record<string, number> = { x0_3: z[0] / n, x3_10: z[1] / n, x10_16: z[2] / n, x16_3p: z[3] / n, x3p: (z[4] + z[5]) / n, x3d: z[6] / n };
  const paths = zonePathsFor(season);
  const pos: Record<string, [number, number]> = { x0_3: [250, 60], x3_10: [250, 125], x10_16: [250, 195], x16_3p: [250, 262], x3p: [250, 330], x3d: [250, 385] };
  return (
    <svg viewBox={`0 0 ${COURT_W} ${COURT_H}`} className="block h-auto w-full rounded-2xl" style={{ background: COURT_BG }} role="img" aria-label={label}>
      <defs><clipPath id="zsc"><rect width={COURT_W} height={COURT_H} /></clipPath></defs>
      <g clipPath="url(#zsc)">{ZONE_ORDER.map((k) => <path key={k} d={paths[k]} fillRule="evenodd" fill={shareFill(six[k])} stroke={COURT_BG} strokeWidth="2" />)}</g>
      <g fill="none" stroke={LINE_COLOR} strokeWidth="1.75"><path d={threePointLinePath(threeLineFor(season))} /><rect x="170" y="0" width="160" height="190" /><circle cx={BASKET.x} cy={BASKET.y} r="7.5" /></g>
      {ZONE_ORDER.map((k) => <text key={k} x={pos[k][0]} y={pos[k][1]} textAnchor="middle" fontSize="20" fontWeight="700" fill="#fff" stroke="rgba(0,0,0,.5)" strokeWidth="3" paintOrder="stroke">{pc(six[k])}</text>)}
    </svg>
  );
}

/* ---------------------------------------------------------------- 6. Homepage preview */

export function HomeProposal({ id, season }: { id: string; season: number }) {
  const f = usePattern(id, season);
  const m = f?.matches[0];
  const sa = useShots(id, season), sb = useShots(m?.id ?? id, m?.season ?? season);
  if (!f || !m) return <div className="h-96 animate-pulse rounded-3xl bg-arena-bg/50" />;
  const cards = matchStory(f.player, m);
  const ta = displayTeam(f.player), tb = displayTeam(m);
  return (
    <section className="rounded-3xl bg-arena-panel/60 p-4 sm:p-6" style={seriesVars(ta, tb) as React.CSSProperties} data-proposal-home>
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Shooting DNA</p>
      <h2 className="section-label mt-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Who shot like {f.player.name}?</h2>
      <div className="mt-4"><Faceoff me={f.player} m={m} pct={f.pct} /></div>
      <p className="mt-4 text-[15px] leading-snug text-ink-light">{cards[0].title} {cards[1].title}</p>
      <div className="mt-4"><TwoCourts a={f.player} b={m} sa={sa} sb={sb} /></div>
      <Link href={`/shots?player=${id}&season=${season}#shooting-dna`} className="btn btn-primary mt-4 inline-flex min-h-11 w-full items-center justify-center px-5 text-sm sm:w-auto">Explore Shooting DNA <span aria-hidden="true" className="ml-1">→</span></Link>
    </section>
  );
}
