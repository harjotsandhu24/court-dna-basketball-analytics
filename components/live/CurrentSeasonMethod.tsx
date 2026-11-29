import { MIN_BASELINE_GAMES, TREND_ACTIVE_DAYS, TREND_MIN_PRIOR, TREND_RECENT } from "@/lib/live/derive";
import { METRICS } from "@/lib/live/metrics";

/** Methodology for everything current-season. Kept next to the code constants it describes so the two can't drift. */
export default function CurrentSeasonMethod() {
  return (
    <section id="current-season" className="mb-12 scroll-mt-24">
      <h2 className="font-display text-2xl text-ink mb-3">Current season: DNA Daily, Game DNA, Player Evolution</h2>
      <div className="space-y-4 text-sm leading-relaxed text-stone-light [&_strong]:text-ink-light">
        <p>
          <strong>Source.</strong> Schedules, scores, team and player box scores and play-by-play come from{" "}
          <a href="https://github.com/llimllib/nba_data" className="text-court-orange-bright hover:underline" target="_blank" rel="noreferrer noopener">llimllib/nba_data</a>,
          a free, keyless dataset built from stats.nba.com and refreshed through the night as games finish (about every 30 minutes
          from 2:05 pm to 6:35 am Eastern, with full refreshes in the morning). COURT DNA reads it server-side and
          regenerates each page at most every 15 minutes. It is not a live feed: a game in progress is labeled with
          the time it was checked, and its box score appears after it ends.
        </p>
        <p>
          <strong>Checks against independent data.</strong> For the 2025-26 season, every one of 391 single-team players
          in COURT DNA&rsquo;s Basketball-Reference data matched this source&rsquo;s game count exactly, and points per game
          matched within rounding. Shot locations matched the historical shot files shot for shot: 6,708 of 6,708
          shots for six players (same x, y, make and shot value), so current shots use the same court frame and the
          same zone rule (deep threes are three-point attempts 30 ft or more from the basket).
        </p>
        <p>
          <strong>Validation on every refresh.</strong> Required columns must be present (otherwise the update stops and
          the previous good pages stay up). Duplicate rows are kept once. A game&rsquo;s result comes from the team box
          score; if player points don&rsquo;t add up to it, the player table is labeled incomplete. A finished game
          without a box score shows &ldquo;box score pending&rdquo;, never an inferred score. Freshness is shown as the
          last final-score date, when the source last published, and when COURT DNA last checked; updates are marked
          delayed if the source hasn&rsquo;t published for 36 hours while games were played.
        </p>
        <p>
          <strong>Dates.</strong> Games are grouped by the league&rsquo;s game date in US Eastern time; tip-offs are stored
          as UTC instants and shown in Eastern time with the zone named. A missing tip-off time is shown as TBD.
        </p>
        <p><strong>Rules for what&rsquo;s featured.</strong></p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Featured story: among a date&rsquo;s final games, the most points above the player&rsquo;s own average from earlier games of the same type (at least {MIN_BASELINE_GAMES}); ties by points, then player id. Before anyone has {MIN_BASELINE_GAMES} games, the top scorer, labeled as such.</li>
          <li>Standout performances: most points; ties by assists, then player id.</li>
          <li>Trending scorers: regular season only. The last {TREND_RECENT} games versus every earlier game (at least {TREND_MIN_PRIOR}), so the samples never overlap; players whose latest game is more than {TREND_ACTIVE_DAYS} days old are left out. Rising and falling are listed separately and symmetrically.</li>
          <li>Records and form: regular-season final games strictly before the date, so a previewed game is never counted. The NBA Cup final doesn&rsquo;t count in records. No predictions, betting lines, injury notes or projected lineups are shown.</li>
          <li>&ldquo;PTS vs avg&rdquo; in Game DNA: points minus the player&rsquo;s average from earlier games of the same type, with the sample size, from {MIN_BASELINE_GAMES} earlier games.</li>
        </ul>
        <p><strong>Metrics.</strong> Window rates are computed from summed totals, never by averaging game percentages. A zero denominator shows a dash.</p>
        <ul className="list-disc space-y-1 pl-5">
          {METRICS.map((m) => <li key={m.key}><strong>{m.label}</strong> ({m.short}): {m.definition}</li>)}
        </ul>
        <p>
          <strong>Windows.</strong> Last 5, 10 and 20 count a player&rsquo;s regular-season appearances with a box-score line,
          in date order, ending at the selected game; &ldquo;previous&rdquo; is the same number of games just before them.
          Players who didn&rsquo;t play have no line, and nothing is inferred about why.
        </p>
        <p>
          <strong>What isn&rsquo;t computed for the current season.</strong> The historical Style Match (similarity)
          score and Player Map positions need all 12 historical inputs with Basketball-Reference definitions
          (including per-100-possession scoring, usage, AST%, TOV%, TRB%, STL%, BLK% and season-relative
          normalization within a qualified cohort). Those inputs haven&rsquo;t been reproduced and checked against the
          archive for this season, so no current player gets a Style Match score or a Player Map dot, and no score
          is ever built from a partial set of inputs.
        </p>
        <p>
          <strong>Links to historical profiles</strong> need two independent checks to agree: an NBA-id to
          Basketball-Reference-id map (from the same dataset&rsquo;s reviewed id table) and the current name matching
          COURT DNA&rsquo;s name. Names never create a link on their own.
        </p>
        <p>
          <strong>Rights.</strong> The source repository has no license file and its numbers originate at stats.nba.com,
          whose terms apply to NBA data. COURT DNA shows derived statistics with attribution and does not offer the
          data for download or as an API.
        </p>
      </div>
    </section>
  );
}
