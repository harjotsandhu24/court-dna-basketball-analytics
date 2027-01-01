import Link from "@/components/AppLink";
import PlayerPhoto from "@/components/PlayerPhoto";
import TeamLogo from "@/components/TeamLogo";
import { photoIdFor } from "@/lib/live/identity";
import { TREND_STATS, statMoves, trendSummary, type PregameTrend, type StatMove, type TeamTrends, type TrendStat } from "@/lib/live/pregameTrends";
import { TREND_RECENT } from "@/lib/live/derive";

const LABEL: Record<TrendStat, string> = { pts: "Points", reb: "Rebounds", ast: "Assists" };
const UP = "text-[#5eead4]";
const DOWN = "text-[#f0a6a6]";

function StatLine({ k, c, move, driver }: { k: TrendStat; c: PregameTrend["stats"][TrendStat]; move: StatMove; driver: boolean }) {
  const tone = move === "up" ? UP : move === "down" ? DOWN : "text-stone-light";
  const arrow = move === "up" ? "↑" : move === "down" ? "↓" : "→";
  return (
    <li className={`flex min-w-0 items-baseline justify-between gap-2 ${driver ? "text-[15px]" : "text-[13px]"}`} data-trend-stat={k} data-trend-move={move} data-trend-driver={driver || undefined}>
      <span className={`whitespace-nowrap ${driver ? "font-semibold text-ink" : "text-stone"}`}>
        <span aria-hidden="true" className={`mr-1 inline-block w-3 ${tone}`}>{arrow}</span>
        {LABEL[k]}
      </span>
      <span className="min-w-0 whitespace-nowrap text-right tabular">
        {c.pct != null ? (
          <span className={`font-semibold ${tone}`}>{c.pct > 0 ? "+" : c.pct < 0 ? "−" : "±"}{Math.abs(c.pct).toFixed(0)}%</span>
        ) : (
          <span className="text-stone" title="Earlier average too small for a meaningful percentage">% n/a</span>
        )}
        <span className="ml-1.5 text-[11px] text-stone">
          {c.recent != null ? c.recent.toFixed(1) : "—"} <span aria-hidden="true">vs</span><span className="sr-only">compared with</span> {c.earlier != null ? c.earlier.toFixed(1) : "—"}
        </span>
      </span>
    </li>
  );
}

function TrendCard({ t, name, abbrev, direction }: { t: PregameTrend; name: string; abbrev: string; direction: "up" | "down" }) {
  const pct = (k: TrendStat) => (t.stats[k].pct == null ? `${LABEL[k].toLowerCase()} ${t.stats[k].recent?.toFixed(1)} per game, was ${t.stats[k].earlier?.toFixed(1)}` : `${LABEL[k].toLowerCase()} ${t.stats[k].pct! >= 0 ? "up" : "down"} ${Math.abs(t.stats[k].pct!).toFixed(0)}%`);
  const sum = trendSummary(t);
  const mv = statMoves(t);
  return (
    <li className="min-w-0">
      <Link
        href={`/players/${t.playerId}/current`}
        className="ix-card group grid h-full grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-2xl bg-arena-panel/70 p-3"
        aria-label={`${name}, ${abbrev}, trending ${direction}: ${sum.text} Last ${t.recentGames} games against his ${t.earlierGames} before: ${TREND_STATS.map(pct).join(", ")}. Open his current season.`}
        data-pregame-card={direction}
        data-pregame-mixed={sum.mixed || undefined}
      >
        <span className="relative w-14 self-start">
          <PlayerPhoto playerId={photoIdFor(t.playerId, name)} name={name} team={abbrev} season="current" size={56} rounded="lg" decorative fluid />
        </span>
        <span className="min-w-0">
          <span className="flex items-baseline justify-between gap-2">
            <span className="ix-title truncate text-[15px] font-semibold text-ink" data-pregame-name>{name}</span>
            <span aria-hidden="true" className="ix-arrow text-xs text-stone">→</span>
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-ink-light" data-pregame-summary>{sum.text}</span>
          <ul className="mt-1.5 space-y-0.5" aria-hidden="true">
            {TREND_STATS.map((k) => <StatLine key={k} k={k} c={t.stats[k]} move={mv[k].move} driver={k === sum.driver} />)}
          </ul>
        </span>
      </Link>
    </li>
  );
}

function Side({ trends, label, list, name, abbrev }: { trends: TeamTrends; label: string; list: "up" | "down"; name: (id: string) => string; abbrev: string }) {
  const rows = trends[list];
  return (
    <div className="min-w-0">
      <h4 className={`text-xs font-semibold uppercase tracking-[0.08em] ${list === "up" ? UP : DOWN}`}>{list === "up" ? "↑" : "↓"} {label}</h4>
      {rows.length ? (
        <ul className="mt-2 grid gap-2">{rows.map((t) => <TrendCard key={t.playerId} t={t} name={name(t.playerId)} abbrev={abbrev} direction={list} />)}</ul>
      ) : (
        <p className="mt-2 rounded-xl bg-arena-panel/40 px-3 py-3 text-sm text-stone" data-pregame-empty={list}>No player on this team meets the rules for this list right now.</p>
      )}
    </div>
  );
}

/** Both teams side by side (stacked on phones): two players producing more and two producing less, each. */
export default function PregameTrends({ teams, name }: { teams: Array<{ trends: TeamTrends; abbrev: string; teamName: string; side: string }>; name: (id: string) => string }) {
  return (
    <section aria-labelledby="trends-h" className="mt-10" data-pregame-trends>
      <h2 id="trends-h" className="section-label"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>Player trends coming in</h2>
      <p className="mt-1 max-w-prose text-sm text-stone">Points, rebounds and assists in each player&rsquo;s last {TREND_RECENT} games, compared with his games before that. Players are placed by the combined change in all three; each card says which stats moved, and the biggest move is in bold. Arrows: ↑ clearly up, ↓ clearly down, → a smaller change (grey). Recent trends, not a prediction of who plays or how tonight goes.</p>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        {teams.map(({ trends, abbrev, teamName, side }) => (
          <div key={trends.teamId} className="min-w-0 rounded-3xl bg-arena-panel/40 p-4 sm:p-5" data-pregame-team={abbrev}>
            <div className="flex items-center gap-3">
              <TeamLogo abbrev={abbrev} teamId={trends.teamId} size={36} />
              <div className="min-w-0">
                <p className="masthead font-display text-2xl leading-none text-ink">{teamName}</p>
                <p className="text-xs text-stone">{side}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <Side trends={trends} label="Recently trending up" list="up" name={name} abbrev={abbrev} />
              <Side trends={trends} label="Recently trending down" list="down" name={name} abbrev={abbrev} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
