import { formatLeagueDate } from "@/lib/live/dates";

/**
 * A player's points in every game of the season so far, drawn as a line with the featured game called out and the
 * pregame average as a dashed reference. Real values only; a game without a points value breaks the line.
 */
export default function PointsSeries({
  series,
  average,
  playerName,
}: {
  series: Array<{ gameId: string; date: string; pts: number | null; current: boolean }>;
  average: number | null;
  playerName: string;
}) {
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

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${playerName}'s points in each of ${n} games this season${average != null ? `; pregame average ${average.toFixed(1)}` : ""}${current?.pts != null ? `; ${current.pts} in the featured game` : ""}.`}>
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
      </svg>
      <figcaption className="sr-only">Points in each game this season, featured game highlighted{average != null ? ", with his average before it" : ""}.</figcaption>
    </figure>
  );
}
