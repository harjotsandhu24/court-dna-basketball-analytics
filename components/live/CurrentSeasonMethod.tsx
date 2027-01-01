import { FEATURED_RULE, MIN_BASELINE_GAMES, TREND_ACTIVE_DAYS, TREND_MIN_PRIOR, TREND_RECENT } from "@/lib/live/derive";
import { METRICS } from "@/lib/live/metrics";

import { STYLE_MIN_COHORT } from "@/lib/style/season";
import { SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";

/** The last completed season in the archive (the current season is compared with seasons up to this one). */
const seasonBefore = seasonLabel(SEASON_MAX);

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
          checks it every 15 minutes, refreshing current-season pages whenever new results are published; completed seasons never change. It is not a live feed: a game in progress is labeled with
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
          <li>Featured performances: Game Score (PTS + 0.4 FGM &minus; 0.7 FGA &minus; 0.4 missed FT + 0.7 OREB + 0.3 DREB + STL + 0.7 AST + 0.7 BLK &minus; 0.4 PF &minus; TOV) for every line in a date&rsquo;s final games, ranked against this season&rsquo;s player games through that date. Featured: the top {(100 - FEATURED_RULE.exceptionalPercentile).toFixed(1)}%, or the top {(100 - FEATURED_RULE.strongPercentile).toFixed(1)}% with a stat line reached by no more than {(FEATURED_RULE.rareShare * 100).toFixed(1)}% of those games (the Standout count). Up to {FEATURED_RULE.maxCards}, by Game Score, then the rarer line. Open slots then go to lines whose rebounds, assists, steals plus blocks, or points over par (points minus the season&rsquo;s league points per shooting attempt times his attempts) were reached by no more than {(FEATURED_RULE.skillShare * 100).toFixed(1)}% of those games, rarest first (owner-approved Dec 30, 2026). When nobody qualifies, or before the season has {FEATURED_RULE.minPool.toLocaleString("en-US")} player games, the night&rsquo;s highest Game Score alone. Points above his own average (at least {MIN_BASELINE_GAMES} earlier games of the same type) are shown for context only. Featured performances are left out of Standout performances, so no line is shown twice.</li>
          <li>Standout performances: lines with 10+ points, rebounds or assists or 5+ steals or blocks, ranked by how few player games this season (through that date) reached all of those numbers at once; ties by more qualifying categories, then their total, then player id.</li>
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
          Players who didn&rsquo;t play have no line, and nothing is inferred about why. Player Evolution opens on his latest
          game (or the game in the link) with the longest of Last 10 / Last 5 that can be compared with the games before it,
          else the season; a window chosen by the visitor is kept, and when it can&rsquo;t be compared the averages are set
          against his season average instead. The shot chart uses the same games (or the selected game alone), only from
          this season&rsquo;s recorded shot locations; when those aren&rsquo;t available no court is drawn. On phones the shot chart shows the two or three zones with the most attempts (FG% only with at least 5 attempts) and
          a &ldquo;View all shot zones&rdquo; button for the full six. &ldquo;What changed&rdquo; compares the same games with
          the games before (or his season so far): a stat counts as changed when it moves at least 10% and a set amount
          (1.5 points, 1 rebound, 0.8 assists, 2.5 minutes; 4 points of true shooting; 6 points of three-point share).
        </p>
        <div id="current-style-match" className="scroll-mt-24 space-y-4">
          <h3 className="text-lg font-semibold text-ink">Historical Style Matches for current players</h3>
          <p>
            <strong>Same model, same inputs.</strong> A current player is compared with the {seasonLabel(SEASON_MIN)} to {seasonBefore} archive
            using the same Style Match as the completed seasons: the same 12 features, equal feature weights, 1st/99th-percentile clipping,
            season-relative z-scores within the qualified cohort, weighted distance and 0&ndash;100 conversion. The 12
            inputs are rebuilt from game logs and play-by-play with Basketball-Reference&rsquo;s formulas (team-relative
            rates against the team&rsquo;s own totals; shot distance from the shot coordinates), rounded to the precision
            Basketball-Reference publishes, as the historical inputs were. Traded players get one combined profile:
            each team stint is measured against that team, and the stints are averaged by minutes.
          </p>
          <p>
            <strong>Checked against the archive.</strong> Rebuilt this way for 2025-26, 2015-16 and 2002-03, the inputs
            match Basketball-Reference within its rounding for nearly every qualified player. For 2025-26, all 377
            qualified players are identified the same way, and the median standardized difference from the stored
            profiles is between 0.0009 and 0.008 per feature. 372 of 377 players keep the same closest match, and on
            average 9.9 of their 10 closest matches are the same.
          </p>
          <p>
            <strong>Eligibility and the opening date.</strong> A current player needs 20 games and 500 minutes, the
            historical rule. Profiles are standardized against this season&rsquo;s qualified players only, so early in a
            season that group is small and made up of heavy-minute players, which shifts everyone&rsquo;s profile.
            Style Match therefore opens only when at least {STYLE_MIN_COHORT} players have qualified: the smallest
            qualified group of any historical season (1998-99). In backtests on the two previous seasons, that size
            arrived in mid-January.
          </p>
          <p>
            <strong>Provisional, dated and versioned.</strong> Every profile is labeled provisional and shows its games,
            minutes and data date. Snapshots are kept for the opening night, every Monday after it and the latest
            complete night. Each is rebuilt from the games up to its date, with the players qualified by then, never
            from today&rsquo;s totals, so earlier matches can be compared with current ones. If the NBA later corrects a
            box score, rebuilt snapshots include the correction.
          </p>
          <p>
            <strong>Refresh.</strong> Results are recomputed whenever the source publishes, from the latest complete game night.
            A night is used only when every game on it has both box scores, player points that add up to the team
            score, and play-by-play shots. If an update fails, the last verified results stay in place.
          </p>
          <p>
            <strong>Limits.</strong> Matches change as games are played and as more players qualify. A high score means
            similar statistical tendencies relative to each player&rsquo;s own season. It doesn&rsquo;t mean an identical
            player, and it doesn&rsquo;t capture defense beyond steals and blocks, off-ball value or quality of
            competition. Current players aren&rsquo;t on the Player Map yet (see the documentation for why).
          </p>
        </div>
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
