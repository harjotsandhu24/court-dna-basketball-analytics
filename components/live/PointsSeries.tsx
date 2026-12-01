"use client";

import { useRef, useState } from "react";
import { formatLeagueDate } from "@/lib/live/dates";

/**
 * A player's points in every game of the season so far, drawn as a line with the featured game called out and the
 * pregame average as a dashed reference. Real values only; a game without a points value breaks the line.
 *
 * Every game can be inspected: the nearest game to the pointer (anywhere over the plot, no need to hit the dot) is
 * highlighted with a tooltip giving its date, points and opponent from the game log; a tap does the same on phones, and
 * the chart is focusable, with Left/Right to step through games and Escape to close. Values never change.
 */
export default function PointsSeries({
  series,
  average,
  playerName,
}: {
  series: Array<{ gameId: string; date: string; pts: number | null; current: boolean; opp?: string | null; home?: boolean | null }>;
  average: number | null;
  playerName: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const W = 520;
  const H = 230;
  const PAD = { l: 30, r: 16, t: 26, b: 24 };
  const vals = series.map((s) => s.pts ?? 0);
  const top = Math.max(10, Math.ceil(Math.max(...vals, average ?? 0) / 10) * 10);
  const n = series.length;
  const x = (i: number) => (n <= 1 ? (PAD.l + W - PAD.r) / 2 : PAD.l + (i * (W - PAD.l - PAD.r)) / (n - 1));
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / top);
  const ticks = [0, top / 2, top];
  const currentIdx = series.findIndex((s) => s.current);
  const current = currentIdx >= 0 ? series[currentIdx] : null;

  // Line segments between consecutive games that both have a value; a missing value leaves a gap.
  const segs: string[] = [];
  let run: string[] = [];
  series.forEach((s, i) => {
    if (s.pts == null) {
      if (run.length) segs.push(run.join(" "));
      run = [];
    } else run.push(`${run.length ? "L" : "M"}${x(i).toFixed(1)},${y(s.pts).toFixed(1)}`);
  });
  if (run.length) segs.push(run.join(" "));
  const valid = series.map((s, i) => ({ s, i })).filter((p) => p.s.pts != null);
  const area =
    valid.length > 1 && valid.length === n
      ? `M${x(0)},${y(0)} ` + valid.map((p) => `L${x(p.i).toFixed(1)},${y(p.s.pts!).toFixed(1)}`).join(" ") + ` L${x(n - 1)},${y(0)} Z`
      : null;

  // Pregame-average label: a chip whose bottom edge sits 3px above the dashed line. Its x is the candidate spot where
  // the least of the points line passes through the chip (sampled along each segment); ties go to the left.
  const avgText = average != null ? `Pregame avg ${average.toFixed(1)}` : "";
  const avgLabel = (() => {
    if (average == null) return null;
    const w = Math.ceil(avgText.length * 6.1);
    const top = y(average) - 3 - 16;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const a = series[i].pts;
      if (a == null) continue;
      pts.push([x(i), y(a)]);
      const b = i + 1 < n ? series[i + 1].pts : null;
      if (b != null) for (let k = 1; k < 24; k++) pts.push([x(i) + ((x(i + 1) - x(i)) * k) / 24, y(a) + ((y(b) - y(a)) * k) / 24]);
    }
    if (current?.pts != null) for (let dx = -20; dx <= 20; dx += 4) for (let dy = -30; dy <= 6; dy += 4) pts.push([x(currentIdx) + dx, y(current.pts) + dy]);
    const lo = PAD.l + 8, hi = W - PAD.r - w - 8;
    let best = { x: lo, hits: Infinity };
    for (let cx = lo; cx <= hi; cx += 12) {
      const hits = pts.filter(([px, py]) => px >= cx - 8 && px <= cx + w + 8 && py >= top - 4 && py <= top + 20).length;
      if (hits < best.hits) best = { x: cx, hits };
    }
    return { x: best.x, top, w };
  })();

  // Nearest game (by x) to a pointer position, among games that have a points value.
  const pick = (clientX: number) => {
    const el = svgRef.current;
    if (!el || valid.length === 0) return;
    const r = el.getBoundingClientRect();
    const vx = ((clientX - r.left) / r.width) * W;
    let best = valid[0].i;
    for (const p of valid) if (Math.abs(x(p.i) - vx) < Math.abs(x(best) - vx)) best = p.i;
    setActive(best);
  };
  const act = active != null ? series[active] : null;
  const tipLabel = act ? `${formatLeagueDate(act.date, { weekday: false, year: true })}: ${act.pts} points${act.opp ? `, ${act.home === false ? "at" : act.home ? "vs." : "against"} ${act.opp}` : ""}` : "";

  return (
    <figure className="relative m-0" data-points-chart>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full cursor-crosshair touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        tabIndex={0}
        onPointerMove={(e) => { if (e.pointerType === "mouse") pick(e.clientX); }}
        onPointerDown={(e) => { if (e.pointerType !== "mouse") pick(e.clientX); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setActive(null); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const order = valid.map((p) => p.i);
            const at = active == null ? (e.key === "ArrowRight" ? -1 : order.length) : order.indexOf(active);
            const next = order[Math.max(0, Math.min(order.length - 1, at + (e.key === "ArrowRight" ? 1 : -1)))];
            if (next != null) setActive(next);
          } else if (e.key === "Escape") setActive(null);
        }}
        onBlur={() => setActive(null)}
        role="img" aria-label={`${playerName}'s points in each of ${n} games this season${average != null ? `; pregame average ${average.toFixed(1)}` : ""}${current?.pts != null ? `; ${current.pts} in the featured game` : ""}.`}>
        <defs>
          <linearGradient id="pts-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--court-orange)" stopOpacity="0.28" />
            <stop offset="1" stopColor="var(--court-orange)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--stone-light)" className="tabular">{t}</text>
          </g>
        ))}
        {area && <path d={area} fill="url(#pts-area)" />}
        {average != null && (
          <g>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(average)} y2={y(average)} stroke="#86B9F5" strokeWidth={1.5} strokeDasharray="5 4" />
          </g>
        )}
        {segs.map((d, i) => <path key={i} d={d} fill="none" stroke="var(--court-orange-bright)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
        {series.map((s, i) => (s.pts == null || s.current ? null : <circle key={s.gameId} cx={x(i)} cy={y(s.pts)} r={3} fill="var(--arena-panel, #12151d)" stroke="var(--court-orange-bright)" strokeWidth={1.6} />))}
        {/* Drawn after the line, so the chip sits above it. */}
        {average != null && avgLabel && (
          <g>
              {/* The label sits on its own dark chip just above the dashed line, at the spot the season's line crosses
                least, so neither line ever runs through the text. */}
              <rect x={avgLabel!.x - 4} y={avgLabel!.top} width={avgLabel!.w + 8} height={16} rx={4} fill="var(--arena-panel, #12151d)" fillOpacity={0.92} data-avg-chip />
              <text x={avgLabel!.x} y={avgLabel!.top + 12} fontSize={11} fill="#86B9F5" data-avg-label>{avgText}</text>
          </g>
        )}
        {current && current.pts != null && (
          <g>
            <circle cx={x(currentIdx)} cy={y(current.pts)} r={5.5} fill="var(--court-orange-bright)" stroke="#fff" strokeWidth={1.5} />
            <rect x={Math.min(W - PAD.r - 34, Math.max(PAD.l, x(currentIdx) - 17))} y={y(current.pts) - 27} width={34} height={19} rx={4} fill="var(--court-orange)" />
            <text x={Math.min(W - PAD.r - 17, Math.max(PAD.l + 17, x(currentIdx)))} y={y(current.pts) - 13} textAnchor="middle" fontSize={12} fontWeight={700} fill="#14100a" className="tabular">{current.pts}</text>
          </g>
        )}
        {n > 0 && (
          <>
            <text x={PAD.l} y={H - 5} fontSize={11} fill="var(--stone-light)">{formatLeagueDate(series[0].date, { weekday: false })}</text>
            <text x={W - PAD.r} y={H - 5} textAnchor="end" fontSize={11} fill="var(--stone-light)">{formatLeagueDate(series[n - 1].date, { weekday: false })}</text>
          </>
        )}
        {act && act.pts != null && (
          <g pointerEvents="none" data-active-game={act.gameId}>
            <line x1={x(active!)} x2={x(active!)} y1={PAD.t} y2={H - PAD.b} stroke="rgb(255 255 255 / 0.25)" strokeWidth={1} />
            <circle cx={x(active!)} cy={y(act.pts)} r={7} fill="var(--court-orange-bright)" stroke="#fff" strokeWidth={2} />
          </g>
        )}
      </svg>
      {act && act.pts != null && (() => {
        // Tooltip in the figure's own coordinates, flipped to the left near the right edge and kept inside the figure.
        const left = (x(active!) / W) * 100;
        const flip = left > 62;
        const below = y(act.pts) / H < 0.42; // high points: the tooltip opens under the dot so it never leaves the card
        return (
          <div
            role="status"
            className="pointer-events-none absolute z-10 min-w-[9.5rem] rounded-lg border border-line-strong bg-arena-panel-strong/95 px-3 py-2 shadow-xl"
            style={{ left: `${left}%`, top: `${(y(act.pts) / H) * 100}%`, transform: `translate(${flip ? "calc(-100% - 14px)" : "14px"}, ${below ? "10px" : "calc(-100% - 10px)"})` }}
            data-points-tip
          >
            <p className="text-[11px] text-stone-light">{formatLeagueDate(act.date, { weekday: false, year: true })}</p>
            <p className="font-display text-xl leading-tight text-ink tabular">{act.pts} PTS</p>
            {act.opp && <p className="text-xs text-ink-light">{act.home === false ? "at" : act.home ? "vs." : "against"} {act.opp}</p>}
          </div>
        );
      })()}
      <p className="sr-only" aria-live="polite">{tipLabel}</p>
      <figcaption className="sr-only">Points in each game this season, featured game highlighted{average != null ? ", with his average before it" : ""}. Hover, tap, or focus the chart and use the arrow keys to read each game.</figcaption>
    </figure>
  );
}
