"use client";

import Link from "@/components/AppLink";
import { SEASON_MAX } from "@/lib/config";
import { ELIGIBILITY } from "@/lib/gameMatch/model";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { METRICS, METRIC_BY_KEY, formatDelta, formatMetric, isMetricKey, metricForGame, metricOver, type MetricKey } from "@/lib/live/metrics";
import { WINDOWS, defaultWindow, isWindowKey, rollingSeries, windowAt, type WindowKey } from "@/lib/live/derive";
import { formatLeagueDate } from "@/lib/live/dates";
import { currentSummary, whatChanged } from "@/lib/live/whatChanged";
import { useTweenedValues } from "@/lib/useTween";
import LiveShotCourt, { LIVE_SHOT_UI, type LiveShotPayload, type LiveShotUi } from "./LiveShotCourt";
import { formatMinutes } from "./BoxScoreTable";
import type { PlayerGameLine } from "@/lib/live/types";

export interface EvolutionLine extends PlayerGameLine {
  oppAbbrev: string;
  result: string;
}

/**
 * Player Evolution: two tools side by side. The DNA Timeline (one metric, a window of recent games ending at the
 * selected game) and the shot chart for the same games. The window averages, the chart line, the shot chart and
 * the game log all follow one selection; pointer, touch and keyboard move it the same way. Rolling values come
 * from summed counts over the window that ends at each game (rates are never averaged).
 */
export default function PlayerEvolution({ playerId, playerName, lines, shotsAvailable, historicalShotsHref }: { playerId: string; playerName: string; lines: EvolutionLine[]; shotsAvailable: boolean; historicalShotsHref?: string | null }) {
  const latest = lines.length - 1;
  const [metric, setMetric] = useState<MetricKey>("pts");
  // Opens on the latest game, with the longest window that can actually be compared (Last 10, else Last 5, else Season).
  const [win, setWinState] = useState<WindowKey>(() => defaultWindow(lines, latest));
  const [winChosen, setWinChosen] = useState(false);
  const [sel, setSelRaw] = useState(latest);
  // A game picked by the visitor (or named in the link) stays selected. Otherwise the selection follows the latest game,
  // also when newer data arrives after the first paint (owner, Dec 17: the page showed the new game in the log while the
  // charts were still labelled with the previous one).
  const picked = useRef(false);
  const setSel = useCallback((v: number | ((prev: number) => number)) => {
    picked.current = true;
    setSelRaw(v);
  }, []);
  useEffect(() => {
    // Follow the latest game until the visitor picks one.
    if (!picked.current) setSelRaw(lines.length - 1);
  }, [lines.length]);
  const setWin = (k: WindowKey) => {
    setWinState(k);
    setWinChosen(true);
  };

  // Shareable state: ?game=0022600123&window=5&metric=ts_pct. A game in the URL (e.g. from Game DNA) is selected
  // exactly; a window in the URL is kept as chosen; otherwise the window follows the default rule for that game.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const m = q.get("metric");
    const w = q.get("window");
    const g = q.get("game");
    const gi = g ? lines.findIndex((l) => l.gameId === g) : -1;
    /* eslint-disable react-hooks/set-state-in-effect -- one-time sync from the URL after hydration */
    if (isMetricKey(m)) setMetric(m);
    if (gi >= 0) setSel(gi);
    if (isWindowKey(w)) {
      setWinState(w);
      setWinChosen(true);
    } else if (gi >= 0) setWinState(defaultWindow(lines, gi));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [lines, setSel]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (metric !== "pts") q.set("metric", metric);
    else q.delete("metric");
    if (winChosen) q.set("window", win);
    else q.delete("window");
    if (sel >= 0 && sel < latest) q.set("game", lines[sel].gameId);
    else q.delete("game");
    const qs = q.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }, [metric, win, winChosen, sel, lines, latest]);

  const n = WINDOWS.find((w) => w.key === win)!.n;
  const def = METRIC_BY_KEY[metric];
  const perGame = useMemo(() => lines.map((l) => metricForGame(metric, l)), [lines, metric]);
  const rolling = useMemo(() => rollingSeries(lines, metric, n), [lines, metric, n]);
  const w = windowAt(lines, sel, n);
  const season = windowAt(lines, sel, null).current;
  const cur = metricOver(metric, w.current);
  const prev = w.previous ? metricOver(metric, w.previous) : null;
  const selLine = lines[sel];

  if (!lines.length) return <p className="text-stone">No regular-season games yet this season.</p>;
  const through = formatLeagueDate(selLine.date, { weekday: false });
  const windowName = n == null ? `Season through ${through}` : `Last ${w.current.length} ${w.current.length === 1 ? "game" : "games"} through ${through}`;

  return (
    <div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] xl:items-start">
        {/* Performance over time */}
        <section aria-labelledby="timeline-h" className="min-w-0 rounded-3xl bg-arena-panel/60 px-3 py-4 sm:px-6 sm:py-6" data-evolution-timeline>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="timeline-h" className="section-label"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Performance over time</h2>
            <div>
              <label htmlFor="metric" className="sr-only">Stat on the chart</label>
              <select id="metric" value={metric} onChange={(e) => setMetric(e.target.value as MetricKey)} className="min-h-11 w-full rounded-lg border border-line-strong bg-arena-bg px-3 text-ink sm:w-64">
                {(["Scoring", "Efficiency", "Playmaking", "Rebounding", "Minutes", "Shot selection", "Defense"] as const).map((g) => (
                  <optgroup key={g} label={g}>
                    {METRICS.filter((m) => m.group === g).map((m) => <option key={m.key} value={m.key}>{m.label} ({m.short})</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span id="win-label" className="text-sm text-stone-light">Games to look at</span>
            <div role="group" aria-labelledby="win-label" className="flex flex-wrap gap-1" data-window-group>
              {WINDOWS.map((o) => (
                <button key={o.key} type="button" aria-pressed={win === o.key} onClick={() => setWin(o.key)} className="seg" data-window={o.key}>{o.label}</button>
              ))}
            </div>
          </div>
          {/* What this chart shows, stated above it (owner, Dec 17). The shot chart has its own selection, labelled there. */}
          <p className="mt-2 text-sm" data-chart-selection>
            <span className="font-semibold text-ink">{windowName}</span>
            <span className="text-stone"> · dots: each game · line: {n == null ? "season average so far" : `${n}-game average ending at each game`}</span>
          </p>

          <TrendVerdict cur={cur} prev={prev} n={n} have={windowAt(lines, sel, null).current.length - w.current.length} through={through} label={def.label} higherIsBetter={def.key === "tov" ? false : ["min", "fg3a", "fg3a_rate", "fta_rate"].includes(def.key) ? null : true} />

          <div className="mt-3">
            <Timeline lines={lines} perGame={perGame} rolling={rolling} metric={metric} sel={sel} setSel={setSel} windowLabel={n == null ? "Season to date" : `${n}-game average`} playerName={playerName} />
          </div>

          <WindowAverages current={w.current} previous={w.previous} season={season} n={n} windowName={windowName} />

          {/* Selected game */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-arena-bg/50 px-3 py-2.5 sm:px-4" data-selected-game={selLine.gameId}>
            <p className="min-w-0 text-sm text-ink-light">
              <span className="text-stone">Selected game:</span> <strong className="font-semibold text-ink">{formatLeagueDate(selLine.date)} {selLine.home ? "vs" : "at"} {selLine.oppAbbrev}</strong>
              <span className="text-stone">, {selLine.result}</span>
              <span className="block tabular sm:inline sm:before:content-['_·_']">{selLine.pts ?? "—"} PTS · {selLine.reb ?? "—"} REB · {selLine.ast ?? "—"} AST</span>
            </p>
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {matchEligible(selLine) && (
                <Link href={`/game/${selLine.gameId}?player=${selLine.playerId}#played-like`} className="link-accent inline-flex min-h-11 items-center text-sm" data-evolution-match-link>
                  See who he played like <span aria-hidden="true" className="ix-arrow ml-1">→</span>
                </Link>
              )}
              <Link href={`/game/${selLine.gameId}?player=${selLine.playerId}`} className="btn btn-secondary ix-cta inline-flex min-h-11 items-center px-4 text-sm font-semibold" data-evolution-game-link>
                Open Game DNA <span aria-hidden="true" className="ix-arrow ml-1.5">→</span>
              </Link>
            </span>
          </div>
        </section>

        {/* Shooting profile */}
        <ShotsSection playerId={playerId} available={shotsAvailable} historicalHref={historicalShotsHref ?? null} win={win} sel={selLine} isLatest={sel === latest} windowGames={w.current.length} windowName={windowName} />
      </div>

      {/* What changed: the broader picture for the chosen games (the chart's own stat is described next to the chart) */}
      <WhatChanged current={w.current} previous={w.previous} season={season} n={n} metric={metric} />

      {/* All metrics for this window */}
      <WindowTable lines={lines} sel={sel} n={n} />

      {/* Game log: the table alternative to the chart */}
      <GameLog lines={lines} sel={sel} setSel={setSel} metric={metric} perGame={perGame} />
    </div>
  );
}

/**
 * "What changed": two or three sentences from lib/live/whatChanged.ts. Against the same number of games before when
 * possible, else against his season so far; for the whole season (or when nothing earlier exists) it says what these
 * games show instead of inventing a comparison.
 */
function WhatChanged({ current, previous, season, n, metric }: { current: EvolutionLine[]; previous: EvolutionLine[] | null; season: EvolutionLine[]; n: number | null; metric: MetricKey }) {
  const base = previous ?? (n != null && season.length > current.length ? season : null);
  const obs = whatChanged(current, base, metric);
  const summary = obs.length ? null : currentSummary(current);
  const sub = previous
    ? `His last ${current.length} games compared with the ${previous.length} before`
    : base
      ? `His last ${current.length} games compared with his season so far (not enough earlier games for the ${n} before)`
      : n == null
        ? "The whole season so far: pick Last 5, 10 or 20 to see what changed"
        : "Nothing earlier to compare with yet";
  return (
    <section aria-labelledby="changed-h" className="mt-5 rounded-3xl bg-arena-panel/60 px-4 py-4 sm:px-6 sm:py-5" data-what-changed={previous ? "previous" : base ? "season" : "none"}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="changed-h" className="section-label"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>What changed</h2>
        <p className="text-xs text-stone">{sub}</p>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3 sm:gap-4">
        {obs.map((o) => (
          <li key={o.key} className="flex gap-2.5 text-[15px] leading-snug text-ink" data-change={o.key} data-change-move={o.move}>
            <span aria-hidden="true" className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm ${o.move === "steady" ? "bg-arena-panel-strong text-stone" : "bg-court-orange/15 text-court-orange-bright"}`}>
              {o.move === "up" ? "↑" : o.move === "down" ? "↓" : "→"}
            </span>
            <span>{o.text}</span>
          </li>
        ))}
        {summary?.map((t) => (
          <li key={t} className="text-[15px] leading-snug text-ink-light" data-change="summary">{t}</li>
        ))}
      </ul>
    </section>
  );
}

const AVG_KEYS: MetricKey[] = ["pts", "reb", "ast", "ts_pct", "min"];

/**
 * The window's averages for the everyday stats, each against the same number of games before it. When there aren't
 * enough earlier games, each is set against his season average through the selected game instead (never a dash).
 */
function WindowAverages({ current, previous, season, n, windowName }: { current: EvolutionLine[]; previous: EvolutionLine[] | null; season: EvolutionLine[]; n: number | null; windowName: string }) {
  const base = previous ?? (n != null && season.length > current.length ? season : null);
  const baseName = previous ? `vs the ${previous.length} games before` : base ? "vs his season average" : null;
  // Phase 2: the benchmark sits beside each change it qualifies, and a window with fewer games than asked says so.
  const shortBy = n != null && current.length < n ? current.length : null;
  const vsShort = previous ? `vs prev ${previous.length}` : "vs season";
  return (
    <div className="mt-5" aria-live="polite" aria-atomic="true" data-window-averages>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-stone">
        <span className="font-semibold uppercase tracking-[0.08em] text-stone-light">{windowName}{shortBy != null && <span className="ml-1.5 font-normal normal-case tracking-normal text-stone" data-window-short>(Last {n} chosen; {shortBy} played so far)</span>}</span>
        {baseName && <span data-averages-base={previous ? "previous" : "season"}>{baseName}</span>}
      </p>
      <dl className="mt-2 grid grid-cols-3 gap-x-3 gap-y-3 sm:grid-cols-5">
        {AVG_KEYS.map((k) => {
          const c = metricOver(k, current);
          const b = base ? metricOver(k, base) : null;
          const d = c != null && b != null ? c - b : null;
          const flat = d == null || Math.abs(METRIC_BY_KEY[k].percent ? d * 100 : d) < 0.05;
          return (
            <div key={k} className="min-w-0 border-t border-white/5 pt-2" data-average={k}>
              <dt className="text-xs text-stone">{METRIC_BY_KEY[k].label}</dt>
              {/* A wrapping row: on a narrow phone the change drops under the value instead of running into the next column. */}
              <dd className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="font-display text-2xl leading-none tabular text-ink sm:text-3xl">{formatMetric(k, c)}</span>
                {d != null && (
                  <span className={`min-w-0 text-xs tabular ${flat ? "text-stone" : "text-stone-light"}`}>
                    <span className="whitespace-nowrap">{formatDelta(k, d).replace(" pts", "")}</span> <span className="whitespace-nowrap text-stone" data-average-vs>{vsShort}</span>
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/** A round top for the y axis with an even number of steps, so the middle gridline is a round number too. */
function niceMax(v: number, percent: boolean): number {
  if (percent) return Math.min(1.6, Math.ceil(v * 5) / 5);
  const step = v > 80 ? 20 : v > 20 ? 10 : v > 8 ? 5 : v > 4 ? 2 : 1;
  const k = Math.max(1, Math.ceil(v / step));
  return (k % 2 ? k + 1 : k) * step;
}

function Timeline({ lines, perGame, rolling, metric, sel, setSel, windowLabel, playerName }: {
  lines: EvolutionLine[]; perGame: Array<number | null>; rolling: Array<number | null>; metric: MetricKey; sel: number; setSel: (i: number | ((prev: number) => number)) => void; windowLabel: string; playerName: string;
}) {
  const def = METRIC_BY_KEY[metric];
  // The drawing is laid out at the width it is shown at, so labels stay readable on a phone instead of shrinking.
  const figRef = useRef<HTMLElement>(null);
  const [boxW, setBoxW] = useState(760);
  useEffect(() => {
    const el = figRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBoxW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const W = Math.max(300, Math.min(1100, boxW));
  const H = W < 560 ? 240 : 300;
  const P = { l: 44, r: 12, t: 14, b: 28 };
  // Stable scale per metric: the same y range for every window, so switching windows only moves the line.
  const top = useMemo(() => {
    const vals = perGame.filter((v): v is number => v != null);
    return niceMax(Math.max(def.percent ? 0.6 : 1, ...vals), def.percent);
  }, [perGame, def.percent]);
  const tween = useTweenedValues(rolling, 200);
  const n = lines.length;
  const x = useCallback((i: number) => P.l + (n === 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (n - 1)), [n, P.l, P.r, W]);
  const y = (v: number) => P.t + (H - P.t - P.b) * (1 - Math.min(v, top) / top);
  const svgRef = useRef<SVGSVGElement>(null);
  const scrubbing = useRef(false);
  // Tooltip: the game under the mouse, or the game just clicked or tapped (which also offers a Game DNA link).
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState(false);
  // The tooltip's link can't be hit by the click a tap synthesizes on release (it would open Game DNA by accident).
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (armTimer.current) clearTimeout(armTimer.current); }, []);

  const indexAt = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return sel;
    const vx = ((clientX - r.left) / r.width) * W;
    const t = n === 1 ? 0 : Math.round(((vx - P.l) / (W - P.l - P.r)) * (n - 1));
    return Math.max(0, Math.min(n - 1, t));
  };
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    scrubbing.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setSel(indexAt(e.clientX));
    setPinned(true);
    setArmed(false);
    if (armTimer.current) clearTimeout(armTimer.current);
    armTimer.current = setTimeout(() => setArmed(true), 450);
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const i = indexAt(e.clientX);
    if (scrubbing.current) setSel(i);
    if (e.pointerType === "mouse") setHover(i);
  };
  const onUp = () => {
    scrubbing.current = false;
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const step: Record<string, (i: number) => number> = {
      ArrowLeft: (i) => i - 1,
      ArrowRight: (i) => i + 1,
      Home: () => 0,
      End: () => n - 1,
      PageUp: (i) => i - 5,
      PageDown: (i) => i + 5,
    };
    if (e.key === "Escape") {
      setPinned(false);
      return;
    }
    const f = step[e.key];
    if (!f) return;
    e.preventDefault();
    setSel((i) => Math.max(0, Math.min(n - 1, f(i)))); // functional: repeated keys never act on a stale selection
  };

  let d = "";
  let pen = false;
  tween.forEach((v, i) => {
    if (v == null) {
      pen = false;
      return;
    }
    d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    pen = true;
  });
  const ticks = [0, top / 2, top];
  const sl = lines[sel];
  const tip = hover ?? (pinned ? sel : null);

  return (
    <figure ref={figRef} className="relative m-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone">
        <span><span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-full bg-[#64748b] align-middle" />Each game</span>
        <span><span aria-hidden="true" className="mr-1 inline-block w-4 border-t-2 border-court-orange-bright align-middle" />{windowLabel}</span>
        <span className="ml-auto">Point at or tap a game for its box score · click to select</span>
      </div>
      <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full cursor-pointer select-none"
        style={{ touchAction: "pan-y" }}
        tabIndex={0}
        role="slider"
        aria-label={`DNA Timeline for ${playerName}: ${def.label}`}
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={sel + 1}
        aria-valuetext={`Game ${sel + 1} of ${n}, ${formatLeagueDate(sl.date)} ${sl.home ? "vs" : "at"} ${sl.oppAbbrev}: ${formatMetric(metric, perGame[sel])} that game, ${formatMetric(metric, rolling[sel])} ${windowLabel.toLowerCase()}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={(e) => {
          if (!figRef.current?.contains(e.relatedTarget as Node | null)) setPinned(false);
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : "3 5"} />
            <text x={P.l - 8} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--stone-light)" className="tabular">{def.percent ? `${Math.round(t * 100)}%` : Math.round(t)}</text>
          </g>
        ))}
        <line x1={x(sel)} x2={x(sel)} y1={P.t} y2={H - P.b} stroke="var(--line-strong)" strokeWidth={1.5} />
        {/* Single games are the context (quiet dots); the rolling window is the story (bold line, soft fill, value tag). */}
        {/* Any point in a game's column picks that game (nearest game by position, full chart height); the hovered column
            is shaded so the target is visible (owner, Dec 17: dots needed precise aim). */}
        {hover != null && hover !== sel && (() => {
          const step = n > 1 ? (W - P.l - P.r) / (n - 1) : W - P.l - P.r;
          const cw = Math.max(10, Math.min(48, step));
          return <rect x={x(hover) - cw / 2} y={P.t} width={cw} height={H - P.t - P.b} rx={4} fill="var(--ink)" fillOpacity={0.05} data-evo-hover-col />;
        })()}
        {hover != null && hover !== sel && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--line)" strokeWidth={1} />}
        {perGame.map((v, i) => (v == null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={i === sel ? 5.5 : i === hover ? 5 : 4} fill={i === sel || i === hover ? "var(--ink)" : "#8b95a8"} fillOpacity={i === sel || i === hover ? 1 : 0.7} />))}
        {d && (() => {
          const pts = tween.map((v, i) => (v == null ? null : [x(i), y(v)] as const)).filter((p): p is readonly [number, number] => p != null);
          if (pts.length < 2 || pts.length !== tween.filter((v) => v != null).length) return null;
          const first = pts[0];
          const last = pts[pts.length - 1];
          const contiguous = tween.slice(tween.findIndex((v) => v != null)).every((v, i, arr) => v != null || arr.slice(i).every((u) => u == null));
          if (!contiguous) return null;
          return <path d={`M${first[0]} ${y(0)} ${pts.map((p) => `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ")} L${last[0]} ${y(0)} Z`} fill="var(--court-orange)" fillOpacity={0.07} />;
        })()}
        <path d={d} fill="none" stroke="var(--court-orange-bright)" strokeWidth={3.25} strokeLinejoin="round" strokeLinecap="round" />
        {tween[sel] != null && (
          <g>
            <circle cx={x(sel)} cy={y(tween[sel]!)} r={6} fill="var(--arena-bg-raised)" stroke="var(--court-orange-bright)" strokeWidth={3} />
            {(() => {
              const label = formatMetric(metric, rolling[sel]);
              const w = Math.max(38, label.length * 8 + 14);
              const lx = Math.min(W - P.r - w, Math.max(P.l, x(sel) - w / 2));
              // Above both the window value and that game's dot, so the tag never hides the selected game.
              const ly = Math.max(2, Math.min(y(tween[sel]!), perGame[sel] != null ? y(perGame[sel]!) : Infinity) - 32);
              return (
                <g aria-hidden="true">
                  <rect x={lx} y={ly} width={w} height={22} rx={5} fill="var(--court-orange)" />
                  <text x={lx + w / 2} y={ly + 15.5} textAnchor="middle" fontSize={13} fontWeight={700} fill="#14100a" className="tabular">{label}</text>
                </g>
              );
            })()}
          </g>
        )}
        <text x={P.l} y={H - 8} fontSize={12} fill="var(--stone-light)">{formatLeagueDate(lines[0].date, { weekday: false })}</text>
        <text x={W - P.r} y={H - 8} textAnchor="end" fontSize={12} fill="var(--stone-light)">{formatLeagueDate(lines[n - 1].date, { weekday: false })}</text>
      </svg>
      {tip != null && <GameTip line={lines[tip]} left={(x(tip) / W) * 100} top={(y(perGame[tip] ?? 0) / H) * 100} selected={tip === sel && pinned} armed={armed} />}
      </div>
      <figcaption className="sr-only">Each dot is one game; the line is the {windowLabel.toLowerCase()} ending at each game. The game log table below lists the same values.</figcaption>
    </figure>
  );
}

/** The game's own line, over the chart: date, opponent, result and PTS/REB/AST. A clicked game adds its Game DNA link. */
function GameTip({ line, left, top, selected, armed }: { line: EvolutionLine; left: number; top: number; selected: boolean; armed: boolean }) {
  const below = top < 42; // near the top of the chart: show it under the dot
  const shift = left < 18 ? "0%" : left > 82 ? "-100%" : "-50%";
  return (
    <div
      className={`absolute z-10 w-max max-w-[16rem] rounded-xl border border-line-strong bg-arena-bg-raised/95 px-3 py-2 text-left text-xs shadow-lg backdrop-blur ${selected && armed ? "pointer-events-auto" : "pointer-events-none"}`}
      style={{ left: `${left}%`, top: `${top}%`, transform: `translate(${shift}, ${below ? "14px" : "calc(-100% - 14px)"})` }}
      role="status"
      data-timeline-tip={line.gameId}
    >
      <p className="font-semibold text-ink">{formatLeagueDate(line.date)} {line.home ? "vs" : "at"} {line.oppAbbrev}</p>
      <p className="text-stone-light">{line.result}</p>
      <p className="mt-1 tabular text-sm text-ink">
        <strong>{line.pts ?? "—"}</strong> PTS · <strong>{line.reb ?? "—"}</strong> REB · <strong>{line.ast ?? "—"}</strong> AST
      </p>
      {selected && (
        <Link href={`/game/${line.gameId}?player=${line.playerId}`} className="link-accent mt-1 inline-flex min-h-9 items-center font-semibold" data-tip-game-link>
          Open Game DNA <span aria-hidden="true" className="ml-1">→</span>
        </Link>
      )}
    </div>
  );
}

const TABLE_KEYS: MetricKey[] = ["pts", "reb", "ast", "tov", "min", "ts_pct", "efg_pct", "fg3a", "fg3a_rate", "fta_rate"];

function WindowTable({ lines, sel, n }: { lines: EvolutionLine[]; sel: number; n: number | null }) {
  const w = windowAt(lines, sel, n);
  const season = windowAt(lines, sel, null).current;
  return (
    <details className="mt-6">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-ink-light hover:text-ink">All metrics for this window</summary>
      <div className="table-scroll mt-2" role="region" aria-label="All metrics for this window" tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr><th scope="col">Metric</th><th scope="col" className="num">{n == null ? "Season" : `Last ${w.current.length}`}</th>{n != null && <th scope="col" className="num">Previous {n}</th>}{n != null && <th scope="col" className="num">Change</th>}<th scope="col" className="num">Season to date</th></tr>
          </thead>
          <tbody>
            {TABLE_KEYS.map((k) => {
              const c = metricOver(k, w.current);
              const p = w.previous ? metricOver(k, w.previous) : null;
              return (
                <tr key={k}>
                  <th scope="row">{METRIC_BY_KEY[k].label}</th>
                  <td className="num text-ink">{formatMetric(k, c)}</td>
                  {n != null && <td className="num">{formatMetric(k, p)}</td>}
                  {n != null && <td className="num">{c != null && p != null ? formatDelta(k, c - p) : "—"}</td>}
                  <td className="num">{formatMetric(k, metricOver(k, season))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * The shot chart for the same games as the timeline: the window ending at the selected game, or that one game.
 * Shown straight away when the source has shot locations; otherwise says so and points to his past seasons' Shot
 * Profiles (never historical shots in place of this season's).
 */
function ShotsSection({ playerId, available, historicalHref, win, sel, isLatest, windowGames, windowName }: { playerId: string; available: boolean; historicalHref: string | null; win: WindowKey; sel: EvolutionLine; isLatest: boolean; windowGames: number; windowName: string }) {
  // Owner, Dec 15, 2026 (Phase A): the window stays the default; the whole season is one tap away.
  const [scope, setScope] = useState<"window" | "season" | "game">("window");
  const key = scope === "game" ? `g${sel.gameId}` : scope === "season" ? "season" : isLatest ? win : `${win}-${sel.gameId}`;
  const [state, setState] = useState<{ key: string; status: "loading" | "ok" | "error" | "empty"; data?: LiveShotPayload } | null>(null);
  const [retry, setRetry] = useState(0);
  const [shotUi, setShotUi] = useState<LiveShotUi>(LIVE_SHOT_UI);

  // The chart, its label and its description always belong to one request key. A new selection shows a loading state
  // (never the previous game's shots under the new label); an older response is cancelled and, should one still
  // arrive, ignored; a request that takes too long ends in the "Try again" message.
  useEffect(() => {
    if (!available) return;
    const ctl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, 20000);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading state for a request this effect starts
    setState((s) => (s?.key === key && s.status === "ok" ? s : { key, status: "loading" }));
    const settle = (next: NonNullable<typeof state>) => { if (!ctl.signal.aborted) setState(next); };
    fetch(`/api/live/shots/${playerId}/${key}`, { signal: ctl.signal })
      .then(async (r) => {
        if (r.status === 404) return settle({ key, status: "empty" });
        if (!r.ok) throw new Error(String(r.status));
        const data = (await r.json()) as LiveShotPayload;
        settle({ key, status: "ok", data });
      })
      .catch((e) => {
        if (timedOut) setState({ key, status: "error" });
        else if ((e as Error).name !== "AbortError") settle({ key, status: "error" });
      })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); ctl.abort(); }; // a newer selection cancels the older request
  }, [available, key, playerId, retry]);
  const current = state?.key === key ? state : null;

  const day = formatLeagueDate(sel.date, { weekday: false });
  const gameName = `${day} ${sel.home ? "vs" : "at"} ${sel.oppAbbrev}`;
  const label = scope === "game" ? gameName : scope === "season" ? "Whole season so far" : win === "season" ? `Season through ${day}` : `Last ${windowGames} games through ${day}`;
  return (
    <section aria-labelledby="shots-h" className="min-w-0 rounded-3xl bg-arena-panel/60 px-3 py-4 sm:px-6 sm:py-6" data-evolution-shots>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="shots-h" className="section-label"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Where he shoots</h2>
        {available && (
          <div role="group" aria-label="Shots from" className="flex flex-wrap gap-1">
            <button type="button" className="seg" aria-pressed={scope === "window"} onClick={() => setScope("window")} data-shot-scope="window">{win === "season" ? "Season" : `Last ${win}`}</button>
            {win !== "season" && <button type="button" className="seg" aria-pressed={scope === "season"} onClick={() => setScope("season")} data-shot-scope="season">Whole season</button>}
            <button type="button" className="seg" aria-pressed={scope === "game"} onClick={() => setScope("game")} data-shot-scope="game">Selected game</button>
          </div>
        )}
      </div>
      {/* The court's own selection, stated above it, and whether it matches the performance chart (owner, Dec 17). */}
      {available && (
        <div className="mt-2" data-shot-selection={scope}>
          <p className="text-sm" data-shot-label><span className="font-semibold text-ink">{scope === "game" ? `Selected game: ${gameName}` : label}</span><span className="text-stone"> · recorded shots from {scope === "game" ? "that game only" : "those games"}</span></p>
          <p className="text-xs text-stone" data-shot-same={scope === "window" ? "true" : "false"}>{scope === "window" ? "Same games as the performance chart." : `Not the same games as the performance chart (${windowName.charAt(0).toLowerCase()}${windowName.slice(1)}).`}</p>
        </div>
      )}
      <div className="mt-3">
        {!available ? (
          <div className="rounded-2xl border border-dashed border-line px-4 py-6 text-sm text-stone-light" data-shots-unavailable>
            <p className="font-semibold text-ink-light">This season&rsquo;s shot locations aren&rsquo;t available from the data source.</p>
            <p className="mt-1">The timeline and box scores are complete; only the shot spots are missing, so no court is drawn.</p>
            {historicalHref && (
              <Link href={historicalHref} className="link-accent mt-2 inline-flex min-h-11 items-center" data-shots-link>
                His shot charts from past seasons <span aria-hidden="true" className="ix-arrow ml-1">→</span>
              </Link>
            )}
          </div>
        ) : current?.status === "ok" && current.data ? (
          <div data-shot-key={current.key}>
            <LiveShotCourt data={current.data} label={label} ui={shotUi} onUi={setShotUi} />
          </div>
        ) : current?.status === "empty" ? (
          <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-sm text-stone" data-shots-empty>No plotted shots for {scope === "game" ? "this game" : "these games"}.</p>
        ) : current?.status === "error" ? (
          <p className="text-sm text-stone" role="alert">The shot chart couldn&rsquo;t load. <button type="button" className="link-accent min-h-11" onClick={() => setRetry((r) => r + 1)}>Try again</button></p>
        ) : (
          <div role="status" aria-busy="true" data-shots-loading={key} className="flex aspect-[5/4] w-full items-center justify-center rounded-md border border-line bg-[#111820] px-4 text-center text-sm text-stone">Loading shots for {label}…</div>
        )}
      </div>
      {available && historicalHref && (
        <div className="mt-2 flex flex-wrap gap-x-5">
          <Link href={`${historicalHref}&season=${SEASON_MAX + 1}`} className="link-accent inline-flex min-h-11 items-center text-sm" data-shots-season-link>
            Every shot this season in Shot Profiles <span aria-hidden="true" className="ix-arrow ml-1">→</span>
          </Link>
          <Link href={`${historicalHref}&season=${SEASON_MAX}`} className="link-accent inline-flex min-h-11 items-center text-sm" data-shots-link>
            Past seasons in Shot Profiles <span aria-hidden="true" className="ix-arrow ml-1">→</span>
          </Link>
        </div>
      )}
    </section>
  );
}

const BOX_COLUMNS: ReadonlySet<MetricKey> = new Set<MetricKey>(["pts", "reb", "ast", "min", "tov"]);

function GameLog({ lines, sel, setSel, metric, perGame }: { lines: EvolutionLine[]; sel: number; setSel: (i: number) => void; metric: MetricKey; perGame: Array<number | null> }) {
  const def = METRIC_BY_KEY[metric];
  // The selected chart stat gets its own column only when the box-score columns don't already show it (PTS, REB, AST,
  // MIN and TOV did appear twice, e.g. "42" and "42.0").
  const extra = !BOX_COLUMNS.has(metric);
  return (
    <section aria-labelledby="log-h" className="mt-10">
      <h2 id="log-h" className="text-lg font-semibold text-ink">Game log</h2>
      <p className="mt-1 text-sm text-stone">Newest first. Select a row to move the timeline to that game.</p>
      <div className="table-scroll mt-3 lg:max-h-[28rem] lg:overflow-y-auto" role="region" aria-label="Game log" tabIndex={0}>
        <table className="data-table">
          <thead className="sticky top-0 z-[2] bg-arena-bg">
            <tr>
              <th scope="col" className="sticky-col">Date</th><th scope="col">Opp</th><th scope="col">Result</th>
              <th scope="col" className="num">MIN</th><th scope="col" className="num">PTS</th><th scope="col" className="num">REB</th><th scope="col" className="num">AST</th>
              <th scope="col" className="num">FG</th><th scope="col" className="num">3P</th><th scope="col" className="num">FT</th><th scope="col" className="num">TOV</th>
              {extra && <th scope="col" className="num" data-log-metric-col>{def.short}</th>}<th scope="col"><span className="sr-only">Links</span></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => ({ l, i })).reverse().map(({ l, i }) => (
              <tr key={l.gameId} aria-selected={i === sel} className={i === sel ? "bg-arena-panel" : ""}>
                <th scope="row" className={`sticky-col ${i === sel ? "bg-arena-panel" : ""}`}>
                  <button type="button" onClick={() => setSel(i)} className="min-h-8 text-left hover:text-court-orange-bright" aria-label={`Select ${formatLeagueDate(l.date)} on the timeline`}>
                    {formatLeagueDate(l.date, { weekday: false })}
                  </button>
                </th>
                <td>{l.home ? "vs" : "@"} {l.oppAbbrev}</td>
                <td>{l.result}</td>
                <td className="num">{formatMinutes(l.min)}</td>
                <td className="num text-ink">{l.pts ?? "—"}</td>
                <td className="num">{l.reb ?? "—"}</td>
                <td className="num">{l.ast ?? "—"}</td>
                <td className="num">{l.fgm ?? "—"}-{l.fga ?? "—"}</td>
                <td className="num">{l.fg3m ?? "—"}-{l.fg3a ?? "—"}</td>
                <td className="num">{l.ftm ?? "—"}-{l.fta ?? "—"}</td>
                <td className="num">{l.tov ?? "—"}</td>
                {extra && <td className="num text-ink">{formatMetric(metric, perGame[i])}</td>}
                <td><Link href={`/game/${l.gameId}`} className="link-quiet text-xs">Game <span aria-hidden="true">→</span></Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Fan-friendly names for the chart's verdict sentence (the metric list's labels stay as they are). */
const NOUN: Record<string, string> = { Points: "Scoring", Rebounds: "Rebounding", "True shooting": "Shooting efficiency", "3-point attempt rate": "His share of shots from three" };

/**
 * One plain sentence before the numbers: up, down or about the same versus the previous window. "About the
 * same" is a change under 5% of the earlier value; it only words the comparison the readout already shows.
 */
function TrendVerdict({ cur, prev, n, have, through, label, higherIsBetter }: { cur: number | null; prev: number | null; n: number | null; have: number; through: string; label: string; higherIsBetter: boolean | null }) {
  if (cur == null) return null;
  if (n == null)
    return (
      <p className="mt-4 text-sm text-stone-light" data-testid="trend-verdict">
        {label}: every game this season through {through}. The line is his season average so far.
      </p>
    );
  if (prev == null)
    return (
      <p className="mt-4 text-sm text-stone-light" data-testid="trend-verdict" data-verdict="no-compare">
        {have > 0
          ? `His last ${n} can\u2019t be compared with the ${n} before yet: he has only ${have} earlier ${have === 1 ? "game" : "games"}. The numbers below use his season average instead.`
          : `These are all his games so far, so there\u2019s nothing earlier to compare with.`}
      </p>
    );
  const rel = prev === 0 ? (cur === 0 ? 0 : 1) : (cur - prev) / Math.abs(prev);
  const dir = Math.abs(rel) < 0.05 ? "same" : cur > prev ? "up" : "down";
  const good = dir === "same" || higherIsBetter == null ? null : (dir === "up") === higherIsBetter;
  const noun = NOUN[label] ?? label;
  const be = /s$/.test(noun) && noun !== "Usage rate" ? "are" : "is";
  const text = dir === "same" ? `${noun} ${be} about the same as in the ${n} games before.` : `${noun} ${be} ${dir} over his last ${n} games, compared with the ${n} before.`;
  return (
    <p className="mt-4 flex items-center gap-2 text-base font-semibold text-ink sm:text-lg" data-testid="trend-verdict">
      <span aria-hidden="true" className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${good == null ? "bg-arena-panel-strong text-stone" : good ? "bg-court-orange/15 text-court-orange-bright" : "bg-arena-panel-strong text-ink-light"}`}>
        {dir === "same" ? "→" : dir === "up" ? "↑" : "↓"}
      </span>
      {text}
    </p>
  );
}

/** The Daily DNA Match's own sample rule (lib/gameMatch/calibration.json), so the link only appears where Game DNA shows a match. */
function matchEligible(l: EvolutionLine): boolean {
  const { minMinutes, minPlays, minFga } = ELIGIBILITY;
  const fga = l.fga ?? 0;
  return (l.min ?? 0) >= minMinutes && fga >= minFga && fga + 0.44 * (l.fta ?? 0) + (l.tov ?? 0) >= minPlays;
}
