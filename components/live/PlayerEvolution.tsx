"use client";

import Link from "next/link";
import { ELIGIBILITY } from "@/lib/gameMatch/model";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { METRICS, METRIC_BY_KEY, formatDelta, formatMetric, isMetricKey, metricForGame, metricOver, type MetricKey } from "@/lib/live/metrics";
import { WINDOWS, isWindowKey, rollingSeries, windowAt, type WindowKey } from "@/lib/live/derive";
import { formatLeagueDate } from "@/lib/live/dates";
import { useTweenedValues } from "@/lib/useTween";
import LiveShotCourt, { type LiveShotPayload } from "./LiveShotCourt";
import { formatMinutes } from "./BoxScoreTable";
import type { PlayerGameLine } from "@/lib/live/types";

export interface EvolutionLine extends PlayerGameLine {
  oppAbbrev: string;
  result: string;
}

/**
 * Player Evolution: one metric at a time, one window at a time, one selected game. The chart, the readout
 * and the game log all show the same selection; pointer, touch and keyboard move it the same way. Rolling
 * values come from summed counts over the window that ends at each game (rates are never averaged).
 */
export default function PlayerEvolution({ playerId, playerName, lines, shotsAvailable }: { playerId: string; playerName: string; lines: EvolutionLine[]; shotsAvailable: boolean }) {
  const [metric, setMetric] = useState<MetricKey>("pts");
  const [win, setWin] = useState<WindowKey>("10");
  const [sel, setSel] = useState(lines.length - 1);

  // Shareable state: ?metric=ts_pct&window=5&game=0022600123 (read once after hydration, then kept in sync).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const m = q.get("metric");
    const w = q.get("window");
    const g = q.get("game");
    /* eslint-disable react-hooks/set-state-in-effect -- one-time sync from the URL after hydration */
    if (isMetricKey(m)) setMetric(m);
    if (isWindowKey(w)) setWin(w);
    if (g) {
      const i = lines.findIndex((l) => l.gameId === g);
      if (i >= 0) setSel(i);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [lines]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    q.set("metric", metric);
    q.set("window", win);
    if (sel >= 0 && sel < lines.length - 1) q.set("game", lines[sel].gameId);
    else q.delete("game");
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?${q.toString()}`);
  }, [metric, win, sel, lines]);

  const n = WINDOWS.find((w) => w.key === win)!.n;
  const def = METRIC_BY_KEY[metric];
  const perGame = useMemo(() => lines.map((l) => metricForGame(metric, l)), [lines, metric]);
  const rolling = useMemo(() => rollingSeries(lines, metric, n), [lines, metric, n]);
  const w = windowAt(lines, sel, n);
  const cur = metricOver(metric, w.current);
  const prev = w.previous ? metricOver(metric, w.previous) : null;
  const selLine = lines[sel];

  if (!lines.length) return <p className="text-stone">No regular-season games yet this season.</p>;

  return (
    <div>
      {/* DNA Timeline: the page's main attraction. Controls sit on the chart's own card. */}
      <section aria-labelledby="timeline-h" className="rounded-3xl bg-arena-panel/60 px-3 py-4 sm:px-6 sm:py-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <h2 id="timeline-h" className="section-label w-full sm:w-auto"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>DNA Timeline</h2>
          <div className="w-full sm:w-auto">
          <label htmlFor="metric" className="sr-only">Stat</label>
          <select id="metric" value={metric} onChange={(e) => setMetric(e.target.value as MetricKey)} className="min-h-11 w-full rounded-lg border border-line-strong bg-arena-bg px-3 text-ink sm:w-72">
            {(["Scoring", "Efficiency", "Playmaking", "Rebounding", "Minutes", "Shot selection", "Defense"] as const).map((g) => (
              <optgroup key={g} label={g}>
                {METRICS.filter((m) => m.group === g).map((m) => <option key={m.key} value={m.key}>{m.label} ({m.short})</option>)}
              </optgroup>
            ))}
          </select>
          </div>
        </div>
        <div role="group" aria-label="Window" className="flex flex-wrap gap-1">
          {WINDOWS.map((o) => (
            <button key={o.key} type="button" aria-pressed={win === o.key} onClick={() => setWin(o.key)} className="seg">{o.label}</button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-stone">{def.definition}</p>

      {/* The answer first: is he trending up, down or holding steady in this stat? */}
      <TrendVerdict cur={cur} prev={prev} n={n} label={def.label} higherIsBetter={def.key === "tov" ? false : ["min", "fg3a", "fg3a_rate", "fta_rate"].includes(def.key) ? null : true} />

      <div className="mt-3">
        <Timeline lines={lines} perGame={perGame} rolling={rolling} metric={metric} sel={sel} setSel={setSel} windowLabel={n == null ? "Season to date" : `${n}-game window`} playerName={playerName} />
      </div>

      {/* Window readout */}
      <div className="mt-5 grid grid-cols-3 gap-3 sm:gap-6" aria-live="polite" aria-atomic="true">
        <Readout
          label={n == null ? `Season through ${formatLeagueDate(selLine.date, { weekday: false })}` : `${w.current.length === 1 ? "Last game" : `Last ${w.current.length} games`} through ${formatLeagueDate(selLine.date, { weekday: false })}`}
          value={formatMetric(metric, cur)}
          note={!w.complete && n != null ? `Only ${w.current.length} ${w.current.length === 1 ? "game" : "games"} available` : `${w.current.length} ${w.current.length === 1 ? "game" : "games"}`}
          strong
        />
        <Readout
          label={n == null ? "Previous window" : `The ${n} games before that`}
          value={n == null ? "—" : formatMetric(metric, prev)}
          note={n == null ? "Choose Last 5, 10 or 20 to compare" : w.previous ? `${w.previous.length} games, no overlap` : `Needs ${n} earlier games`}
        />
        <Readout label="Change" value={cur != null && prev != null ? formatDelta(metric, cur - prev) : "—"} note={cur != null && prev != null ? (def.percent ? "percentage points" : def.short) : "Not enough games to compare"} />
      </div>

      {/* Selected game */}
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
        <p className="text-ink-light">
          <span className="text-stone">Selected:</span> {formatLeagueDate(selLine.date)} {selLine.home ? "vs" : "at"} {selLine.oppAbbrev}, {selLine.result} ·{" "}
          <strong className="text-ink">{formatMetric(metric, perGame[sel])}</strong> {def.short} that game
        </p>
        <span className="flex flex-wrap items-center gap-x-4">
          {matchEligible(selLine) && (
            <Link href={`/game/${selLine.gameId}?player=${selLine.playerId}#played-like`} className="link-accent inline-flex min-h-11 items-center text-sm" data-evolution-match-link>
              Who did this game play like? <span aria-hidden="true" className="ix-arrow ml-1">→</span>
            </Link>
          )}
          <Link href={`/game/${selLine.gameId}`} className="link-accent inline-flex min-h-11 items-center text-sm">Game DNA <span aria-hidden="true" className="ix-arrow ml-1">→</span></Link>
        </span>
      </div>
      </section>

      {/* All metrics for this window */}
      <WindowTable lines={lines} sel={sel} n={n} />

      {/* Shots */}
      {shotsAvailable && <ShotsSection playerId={playerId} win={win} gameId={selLine.gameId} gameLabel={`${formatLeagueDate(selLine.date, { weekday: false })} ${selLine.home ? "vs" : "at"} ${selLine.oppAbbrev}`} />}

      {/* Game log: the table alternative to the chart */}
      <GameLog lines={lines} sel={sel} setSel={setSel} metric={metric} perGame={perGame} />
    </div>
  );
}

function Readout({ label, value, note, strong }: { label: string; value: string; note: string; strong?: boolean }) {
  return (
    <div className="border-t border-white/5 pt-3">
      <p className="text-xs text-stone sm:text-sm">{label}</p>
      <p className={`mt-1 tabular ${strong ? "font-display text-3xl text-ink sm:text-4xl" : "text-2xl text-ink-light sm:text-3xl"}`}>{value}</p>
      <p className="mt-1 text-xs text-stone-light">{note}</p>
    </div>
  );
}

function niceMax(v: number, percent: boolean): number {
  if (percent) return Math.min(1.5, Math.ceil(v * 10) / 10);
  const step = v > 40 ? 10 : v > 10 ? 5 : v > 4 ? 2 : 1;
  return Math.max(step, Math.ceil(v / step) * step);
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
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (scrubbing.current) setSel(indexAt(e.clientX));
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

  return (
    <figure ref={figRef} className="m-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone">
        <span><span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-full bg-[#64748b] align-middle" />Each game</span>
        <span><span aria-hidden="true" className="mr-1 inline-block w-4 border-t-2 border-court-orange-bright align-middle" />{windowLabel}</span>
        <span className="ml-auto hidden sm:inline">Drag, tap, or use ← → Home End</span>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full cursor-crosshair select-none"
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
        onKeyDown={onKey}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : "3 5"} />
            <text x={P.l - 8} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--stone-light)" className="tabular">{def.percent ? `${Math.round(t * 100)}%` : Math.round(t)}</text>
          </g>
        ))}
        <line x1={x(sel)} x2={x(sel)} y1={P.t} y2={H - P.b} stroke="var(--line-strong)" strokeWidth={1.5} />
        {/* Single games are the context (quiet dots); the rolling window is the story (bold line, soft fill, value tag). */}
        {perGame.map((v, i) => (v == null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={i === sel ? 4.5 : 2.75} fill={i === sel ? "var(--ink)" : "#7b879b"} fillOpacity={i === sel ? 1 : 0.6} />))}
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
      <figcaption className="sr-only">Each dot is one game; the line is the {windowLabel.toLowerCase()} ending at each game. The game log table below lists the same values.</figcaption>
    </figure>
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

function ShotsSection({ playerId, win, gameId, gameLabel }: { playerId: string; win: WindowKey; gameId: string; gameLabel: string }) {
  const [scope, setScope] = useState<"window" | "game">("window");
  const [want, setWant] = useState(false);
  const key = scope === "game" ? `g${gameId}` : win;
  const [state, setState] = useState<{ key: string; status: "loading" | "ok" | "error" | "empty"; data?: LiveShotPayload } | null>(null);

  useEffect(() => {
    if (!want) return;
    const ctl = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading state for a request this effect starts
    setState((s) => (s?.key === key && s.status === "ok" ? s : { key, status: "loading", data: s?.data }));
    fetch(`/api/live/shots/${playerId}/${key}`, { signal: ctl.signal })
      .then(async (r) => {
        if (r.status === 404) return setState({ key, status: "empty" });
        if (!r.ok) throw new Error(String(r.status));
        setState({ key, status: "ok", data: (await r.json()) as LiveShotPayload });
      })
      .catch((e) => {
        if ((e as Error).name !== "AbortError") setState({ key, status: "error" });
      });
    return () => ctl.abort(); // a newer selection cancels the older request
  }, [want, key, playerId]);

  const label = scope === "game" ? gameLabel : win === "season" ? "Season" : `Last ${win} games`;
  return (
    <section aria-labelledby="shots-h" className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="shots-h" className="text-lg font-semibold text-ink">Shot profile</h2>
        <div role="group" aria-label="Shot chart scope" className="flex gap-1">
          <button type="button" className="seg" aria-pressed={scope === "window"} onClick={() => setScope("window")}>{win === "season" ? "Season" : `Last ${win}`}</button>
          <button type="button" className="seg" aria-pressed={scope === "game"} onClick={() => setScope("game")}>Selected game</button>
        </div>
      </div>
      <div className="mt-3 min-h-24">
        {!want ? (
          <button type="button" onClick={() => setWant(true)} className="btn btn-secondary min-h-11 px-4 text-sm">Show shot chart</button>
        ) : state?.status === "ok" || (state?.status === "loading" && state.data) ? (
          <div className={state.status === "loading" ? "opacity-60 transition-opacity" : ""} aria-busy={state.status === "loading"}>
            <LiveShotCourt data={state.data!} label={label} />
          </div>
        ) : state?.status === "empty" ? (
          <p className="text-sm text-stone">No plotted shots are available for this selection.</p>
        ) : state?.status === "error" ? (
          <p className="text-sm text-stone" role="alert">The shot chart couldn&rsquo;t load. <button type="button" className="link-accent" onClick={() => { setWant(false); setTimeout(() => setWant(true)); }}>Try again</button></p>
        ) : (
          <div className="flex aspect-[5/4] max-w-[520px] items-center justify-center rounded-md border border-line bg-[#111820] text-sm text-stone">Loading shots…</div>
        )}
      </div>
    </section>
  );
}

function GameLog({ lines, sel, setSel, metric, perGame }: { lines: EvolutionLine[]; sel: number; setSel: (i: number) => void; metric: MetricKey; perGame: Array<number | null> }) {
  const def = METRIC_BY_KEY[metric];
  return (
    <section aria-labelledby="log-h" className="mt-10">
      <h2 id="log-h" className="text-lg font-semibold text-ink">Game log</h2>
      <p className="mt-1 text-sm text-stone">Newest first. Select a row to move the timeline to that game.</p>
      <div className="table-scroll mt-3 max-h-[28rem] overflow-y-auto" role="region" aria-label="Game log" tabIndex={0}>
        <table className="data-table">
          <thead className="sticky top-0 z-[2] bg-arena-bg">
            <tr>
              <th scope="col" className="sticky-col">Date</th><th scope="col">Opp</th><th scope="col">Result</th>
              <th scope="col" className="num">MIN</th><th scope="col" className="num">PTS</th><th scope="col" className="num">REB</th><th scope="col" className="num">AST</th>
              <th scope="col" className="num">FG</th><th scope="col" className="num">3P</th><th scope="col" className="num">FT</th><th scope="col" className="num">TOV</th>
              <th scope="col" className="num">{def.short}</th><th scope="col"><span className="sr-only">Links</span></th>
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
                <td className="num text-ink">{formatMetric(metric, perGame[i])}</td>
                <td><Link href={`/game/${l.gameId}`} className="link-quiet text-xs">Game <span aria-hidden="true">→</span></Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * One plain sentence before the numbers: up, down or about the same versus the previous window. "About the
 * same" is a change under 5% of the earlier value; it only words the comparison the readout already shows.
 */
function TrendVerdict({ cur, prev, n, label, higherIsBetter }: { cur: number | null; prev: number | null; n: number | null; label: string; higherIsBetter: boolean | null }) {
  if (n == null || cur == null) return null;
  if (prev == null)
    return (
      <p className="mt-4 text-sm text-stone" data-testid="trend-verdict">
        Not enough games yet to compare his last {n} with the {n} before. Try Last 5.
      </p>
    );
  const rel = prev === 0 ? (cur === 0 ? 0 : 1) : (cur - prev) / Math.abs(prev);
  const dir = Math.abs(rel) < 0.05 ? "same" : cur > prev ? "up" : "down";
  const good = dir === "same" || higherIsBetter == null ? null : (dir === "up") === higherIsBetter;
  const text = dir === "same" ? `${label}: about the same as the ${n} games before` : `${label}: ${dir} over his last ${n} games compared with the ${n} before`;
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
