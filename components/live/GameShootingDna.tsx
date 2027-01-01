"use client";
import { nonzeroPct } from "@/lib/format";

import { useEffect, useMemo, useState } from "react";
import Link from "@/components/AppLink";
import ShotCourtPreview from "@/components/ShotCourtPreview";
import CourtZoom from "@/components/shooting/CourtZoom";
import { HeatCourt } from "@/components/shooting/PatternCourts";
import { decodeShots, type ShotFile } from "@/lib/shotLocations";
import { surname } from "@/lib/names";
import { MIN_BASE_GAMES, MIN_BASE_SHOTS, MIN_GAME_SHOTS, VERDICT_TEXT, zoneLines } from "@/lib/gameShooting";
import { AB3_NOTE, ZONE_KEYS, ZONE_LABEL, zoneScaleMax } from "@/lib/shotPatterns";
import { LIVE_SEASON } from "@/lib/liveSeason";
import { seasonLabel } from "@/lib/config";
import type { GameShootingBaseline, GameShootingPayload } from "@/lib/live/gameShootingServer";

export interface GameShooter {
  playerId: string;
  name: string;
  team: string;
  fga: number;
  /** His COURT DNA id when the identity link is confirmed: adds Shot Profile and Career links for 2026-27. */
  courtDnaId?: string | null;
}

const fileOf = (packed: string): ShotFile => ({ v: 2, s: packed, attempts: packed.length / 5 }) as unknown as ShotFile;
const pct = (v: number) => nonzeroPct(v);
const NOUN = { rim: "shots at the rim", short: "close-range shots (3–10 ft)", mid: "mid-range shots (10–16 ft)", long2: "long twos", corner3: "corner threes", ab3: "above-the-break threes", deep3: "deep threes (30+ ft)" } as const;

/**
 * Game Shooting DNA (Phase C): one player's shots tonight against his own season, under the unchanged overall match.
 * The default comparison is his games before this one; the whole season with this game left out is a labelled option.
 * No historical player is named for a single game.
 */
export default function GameShootingDna({ gameId, players }: { gameId: string; players: GameShooter[] }) {
  const [sel, setSel] = useState(players[0]?.playerId ?? null);
  const [basis, setBasis] = useState<"before" | "season">("before");
  const [st, setSt] = useState<{ key: string; d: GameShootingPayload | null; error?: boolean } | null>(null);
  const key = `${gameId}/${sel}`;
  useEffect(() => {
    // Arriving for one player (a story's "?player=" link) opens his shooting, as "Played most like" already does.
    const p = new URLSearchParams(window.location.search).get("player");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the starting player from the URL
    if (p && players.some((x) => x.playerId === p)) setSel(p);
  }, [players]);
  useEffect(() => {
    if (!sel) return;
    let on = true;
    fetch(`/api/live/game-shooting/${gameId}/${sel}`)
      .then((r) => (r.ok ? r.json() : r.status === 404 ? null : Promise.reject(new Error(String(r.status)))))
      .then((d) => on && setSt({ key, d }))
      .catch(() => on && setSt({ key, d: null, error: true }));
    return () => { on = false; };
  }, [key, gameId, sel]);
  const cur = st?.key === key ? st : null;
  const who = players.find((p) => p.playerId === sel);
  if (!who) return null;
  const d = cur?.d ?? null;
  const b: GameShootingBaseline | null = d ? d[basis] : null;
  return (
    <div data-game-shooting data-player={sel}>
      {players.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Player">
          {players.map((p) => (
            <button key={p.playerId} type="button" aria-pressed={p.playerId === sel} onClick={() => setSel(p.playerId)} className={`seg ${p.playerId === sel ? "seg-on" : ""}`} data-game-shooting-player={p.playerId}>
              {surname(p.name)} <span className="ml-1 text-xs opacity-70 tabular">{p.team} · {p.fga} FGA</span>
            </button>
          ))}
        </div>
      )}
      <div className="mt-4 rounded-3xl bg-arena-panel/60 p-4 sm:p-5">
        {!cur ? (
          <div className="h-64 animate-pulse rounded-2xl bg-arena-bg/50" role="status" aria-label="Loading his shooting" />
        ) : !d || !b ? (
          <p className="text-sm text-stone-light">{cur.error ? "Couldn’t load his shots for this game." : "No recorded shots for this game."}</p>
        ) : (
          <Body d={d} b={b} basis={basis} setBasis={setBasis} name={who.name} />
        )}
        {cur && (
          <nav aria-label={`More on ${who.name}`} className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-arena-line/60 pt-3 text-sm" data-game-shooting-links>
            <Link href={`/players/${who.playerId}/current?game=${gameId}`} className="link-accent inline-flex min-h-11 items-center">{surname(who.name)}&rsquo;s season <span aria-hidden="true" className="ml-1">→</span></Link>
            {who.courtDnaId && <Link href={`/shots?player=${who.courtDnaId}&season=${LIVE_SEASON}`} className="link-accent inline-flex min-h-11 items-center" data-game-shooting-profile>{seasonLabel(LIVE_SEASON)} Shot Profile <span aria-hidden="true" className="ml-1">→</span></Link>}
            {who.courtDnaId && <Link href={`/career/${who.courtDnaId}?season=${LIVE_SEASON}`} className="link-accent inline-flex min-h-11 items-center">Career <span aria-hidden="true" className="ml-1">→</span></Link>}
          </nav>
        )}
      </div>
    </div>
  );
}

function Body({ d, b, basis, setBasis, name }: { d: GameShootingPayload; b: GameShootingBaseline; basis: "before" | "season"; setBasis: (x: "before" | "season") => void; name: string }) {
  const n = d.game.shots;
  const usual = useMemo(() => b.usual ?? (b.shots ? b.z.map((x) => x / b.shots) : null), [b]);
  const lines = useMemo(() => (usual ? zoneLines(d.game.z, usual) : null), [d, usual]);
  // The discovery: his biggest supported change in where he shot (same zoneLines rule as the list), only when the night
  // was judged. The verdict stays visible above it.
  const top = useMemo(() => {
    if (!lines || !n || (b.verdict !== "unusual" && b.verdict !== "usual")) return null;
    return [...lines.more, ...lines.fewer].sort((x, y) => Math.abs(y.game / n - y.usual) - Math.abs(x.game / n - x.usual))[0] ?? null;
  }, [lines, n, b.verdict]);
  const rest = lines ? { more: lines.more.filter((l) => l !== top), fewer: lines.fewer.filter((l) => l !== top) } : null;
  const gameShots = useMemo(() => decodeShots(fileOf(d.game.packed)), [d]);
  // The bar scale holds the largest share shown, tonight or usual (a 70% night no longer overflows a 0-60% scale).
  const scaleMax = zoneScaleMax([...(n ? d.game.z.map((x) => x / n) : []), ...(usual ?? [])], 0.6);
  const baseShots = useMemo(() => decodeShots(fileOf(b.packed)), [b]);
  const last = surname(name);
  const tone = b.verdict === "unusual" ? "text-court-orange-bright" : b.verdict === "usual" ? "text-[#8fd6b4]" : "text-stone-light";
  const per36 = (shots: number, min: number) => (min > 0 ? ((shots * 36) / min).toFixed(1) : "—");
  return (
    <div data-game-shooting-verdict={b.verdict} data-game-shooting-basis={basis} data-game-shooting-p={b.p ?? undefined}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {top ? (
            <>
              <p className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${tone}`} data-game-shooting-kicker>{b.verdict === "usual" ? "Within his usual range overall" : VERDICT_TEXT[b.verdict]}</p>
              <p className="mt-1 font-display text-2xl uppercase italic leading-tight tracking-wide text-ink sm:text-3xl" data-game-shooting-headline>{top.extra > 0 ? "More" : "Fewer"} {NOUN[top.zone]} than usual</p>
            </>
          ) : (
            <p className={`font-display text-2xl uppercase italic leading-tight tracking-wide sm:text-3xl ${tone}`} data-game-shooting-headline>{VERDICT_TEXT[b.verdict]}</p>
          )}
          <p className="mt-1 text-sm text-ink-light">
            {n} recorded shot{n === 1 ? "" : "s"} tonight against {b.shots.toLocaleString("en-US")} in his {b.games} {basis === "before" ? "games before this one" : "other games this season"}.
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-1 sm:flex sm:w-auto" role="group" aria-label="Compare with">
          <button type="button" aria-pressed={basis === "before"} onClick={() => setBasis("before")} className={`seg min-h-10 text-xs ${basis === "before" ? "seg-on" : ""}`} data-game-shooting-basis-option="before">Before this game</button>
          <button type="button" aria-pressed={basis === "season"} onClick={() => setBasis("season")} className={`seg min-h-10 text-xs ${basis === "season" ? "seg-on" : ""}`} data-game-shooting-basis-option="season">Whole season</button>
        </div>
      </div>
      {top && (
        <div className="mt-4 max-w-md" data-game-shooting-top={top.zone}>
          <div className="flex items-end justify-between gap-4">
            <p><span className="block font-display text-5xl italic leading-none text-court-orange-bright tabular">{pct(top.game / n)}</span><span className="mt-1 block text-sm font-semibold text-ink">Tonight <span className="font-normal text-stone">· {top.game} of {n}</span></span></p>
            <p className="text-right"><span className="block font-display text-5xl italic leading-none text-ink tabular">{pct(top.usual)}</span><span className="mt-1 block text-sm text-stone-light">{basis === "before" ? "Before this game" : "Whole season · not tonight"}</span></p>
          </div>
          <p className="mt-2 text-[13px] text-stone">Share of his shots that were {NOUN[top.zone]}.</p>
        </div>
      )}
      {basis === "season" && <p className="mt-2 text-xs text-stone" data-game-shooting-retro>Looking back: every other game of his {seasonLabel(LIVE_SEASON)} season so far, including games played after this one. This game is left out.</p>}

      <div className="-mx-2 mt-4 grid max-w-5xl grid-cols-2 gap-1.5 sm:mx-0 sm:gap-5" data-game-shooting-courts>
        <figure className="min-w-0">
          <CourtZoom label={`${name}'s shots tonight`} title={`${name} · tonight`} sub={`${n} recorded shots`}>
            <ShotCourtPreview shots={gameShots} season={LIVE_SEASON} label={`${name}'s ${n} recorded shots in this game`} />
          </CourtZoom>
          <figcaption className="mt-1.5 text-[13px] font-semibold text-ink">Tonight <span className="font-normal text-stone">· every shot</span></figcaption>
        </figure>
        <figure className="min-w-0">
          <CourtZoom label={`${name}'s usual shot locations`} title={`${name} · his usual`} sub={basis === "before" ? "Before this game" : "Whole season"}>
            <HeatCourt shots={baseShots} season={LIVE_SEASON} label={`${name}'s usual shot locations`} />
          </CourtZoom>
          <figcaption className="mt-1.5 text-[13px] font-semibold text-ink">His usual <span className="font-normal text-stone">· {basis === "before" ? "before this game" : "whole season"}</span></figcaption>
        </figure>
      </div>

      {rest && (rest.more.length > 0 || rest.fewer.length > 0) && (
        <ul className="mt-4 space-y-1.5" data-game-shooting-changes>
          {rest.more.map((l) => <li key={l.zone} className="text-[14.5px] leading-snug text-ink-light">More {NOUN[l.zone]} than usual: {l.game} of {n} ({pct(l.game / n)}) against his usual {pct(l.usual)}.</li>)}
          {rest.fewer.map((l) => <li key={l.zone} className="text-[14.5px] leading-snug text-ink-light">Fewer {NOUN[l.zone]} than usual: {l.game} of {n} ({pct(l.game / n)}) against his usual {pct(l.usual)}.</li>)}
        </ul>
      )}

      {usual && (
        <div className="mt-4 max-w-2xl" data-game-shooting-zones>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone">Share of shots by zone · same scale</p>
          <ul className="mt-2 space-y-2">
            {ZONE_KEYS.map((k, i) => (
              <li key={k} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-x-3 text-[13px]" data-game-shooting-zone={k}>
                <span className="text-ink-light">{ZONE_LABEL[k]}</span>
                <span className="grid grid-cols-[minmax(0,1fr)_6.75rem] items-center gap-x-2 gap-y-1">
                  <span className="h-2 rounded-full bg-arena-bg/70"><span className="block h-2 rounded-full bg-court-orange" style={{ width: `${n ? Math.min(100, (d.game.z[i] / n / scaleMax) * 100) : 0}%` }} /></span>
                  <span className="text-right text-ink tabular">{d.game.z[i]} of {n} · {n ? pct(d.game.z[i] / n) : "—"}</span>
                  <span className="h-2 rounded-full bg-arena-bg/70"><span className="block h-2 rounded-full bg-[#9fb3d9]" style={{ width: `${Math.min(100, (usual[i] / scaleMax) * 100)}%` }} /></span>
                  <span className="text-right text-ink-light tabular">usual {pct(usual[i])}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-stone">Orange: tonight (shots and share). Blue: his usual share. Both bars on one scale (0-{Math.round(scaleMax * 100)}% of his shots). {AB3_NOTE}</p>
        </div>
      )}

      <p className="mt-4 text-sm text-ink-light" data-game-shooting-volume>
        How often he shot: {n} recorded shots in {Math.round(d.minutes)} minutes ({per36(n, d.minutes)} per 36), against his usual {per36(b.shots, b.minutes)} per 36.
      </p>

      <details className="mt-3 text-[12.5px] leading-relaxed text-stone" data-game-shooting-method>
        <summary className="disclosure-toggle">How &ldquo;unusual&rdquo; is decided</summary>
        <ul className="mt-2 max-w-3xl list-disc space-y-1.5 pl-4">
          <li>Only shot selection: which of the court&rsquo;s seven zones his shots came from. Accuracy, defense and volume aren&rsquo;t part of it.</li>
          <li>We simulate thousands of ordinary nights for him with tonight&rsquo;s number of shots, allowing for how much we know about his usual mix and for the normal ups and downs between games. Tonight is unusual when fewer than 1 in 20 of those nights are as far from his usual mix. On real 2026-27 games, about 5% of nights get the label, whether a player took 9 shots or 25.</li>
          <li>A small game needs a much bigger change to count. With under {MIN_GAME_SHOTS} recorded shots, or fewer than {MIN_BASE_SHOTS} shots in {MIN_BASE_GAMES}+ earlier games, there is no verdict.</li>
          <li>{last}&rsquo;s game is never compared with historical players here: single games are too small for a stable historical shooting match.</li>
          {b.p != null && <li>Tonight: {Math.round(b.p * 1000) / 10}% of simulated ordinary nights were at least this far from his usual mix.</li>}
        </ul>
      </details>
    </div>
  );
}
