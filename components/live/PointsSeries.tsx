import { formatLeagueDate } from "@/lib/live/dates";

/**
 * A player's points in every game of the season so far, with the featured game marked and the pregame
 * average drawn as a reference line. Real values only; a game without a points value is left as a gap.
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
  const W = 480;
  const H = 168;
  const PAD = { l: 28, r: 8, t: 10, b: 22 };
  const vals = series.map((s) => s.pts ?? 0);
  const top = Math.max(10, Math.ceil(Math.max(...vals, average ?? 0) / 10) * 10);
  const n = series.length;
  const step = (W - PAD.l - PAD.r) / Math.max(n, 1);
  const bw = Math.max(2, Math.min(18, step * 0.7));
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / top);
  const ticks = [0, top / 2, top];
  const current = series.find((s) => s.current);

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${playerName}'s points in each of ${n} games this season${average != null ? `; pregame average ${average.toFixed(1)}` : ""}${current?.pts != null ? `; ${current.pts} in the featured game` : ""}.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--stone-light)" className="tabular">{t}</text>
          </g>
        ))}
        {series.map((s, i) => {
          if (s.pts == null) return null;
          const x = PAD.l + i * step + (step - bw) / 2;
          return <rect key={s.gameId} x={x} y={y(s.pts)} width={bw} height={Math.max(0, y(0) - y(s.pts))} rx={1} fill={s.current ? "var(--court-orange-bright)" : "#4b5568"} />;
        })}
        {average != null && (
          <g>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(average)} y2={y(average)} stroke="#86B9F5" strokeWidth={1.5} strokeDasharray="5 4" />
            <text x={W - PAD.r} y={y(average) - 5} textAnchor="end" fontSize={11} fill="#86B9F5">Pregame avg {average.toFixed(1)}</text>
          </g>
        )}
        {n > 0 && (
          <>
            <text x={PAD.l} y={H - 5} fontSize={11} fill="var(--stone-light)">{formatLeagueDate(series[0].date, { weekday: false })}</text>
            <text x={W - PAD.r} y={H - 5} textAnchor="end" fontSize={11} fill="var(--stone-light)">{formatLeagueDate(series[n - 1].date, { weekday: false })}</text>
          </>
        )}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone">
        <span><span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 bg-court-orange-bright align-middle" />This game</span>
        <span><span aria-hidden="true" className="mr-1 inline-block h-2.5 w-2.5 bg-[#4b5568] align-middle" />Other games</span>
        {average != null && <span><span aria-hidden="true" className="mr-1 inline-block w-4 border-t-2 border-dashed border-[#86B9F5] align-middle" />Average before this game</span>}
      </figcaption>
    </figure>
  );
}
