"use client";

import { PAIR_SCORE_PERCENTILES, VERY_SIMILAR_MIN } from "@/lib/styleMatchScale";
import { ARCHETYPE_RULES } from "@/lib/archetypeRules";
import { DIMENSION_DISPLAY_LABEL } from "@/lib/courtPrint";
import { useEffect, useState } from "react";
import Link from "@/components/AppLink";
import { loadMeta } from "@/lib/dataLoader";
import LimitationsNote from "@/components/LimitationsNote";
import CurrentSeasonSection from "@/components/live/CurrentSeasonMethod";
import type { DatasetMeta } from "@/lib/types";

// Current-season methodology is shown only when current-season data is on (same flag as the rest of the app).
const LIVE = process.env.NEXT_PUBLIC_LIVE_ENABLED === "1";
import { FEATURE_GROUPS, GALAXY_MIN_MINUTES, GALAXY_MIN_GAMES, CAREER_DISPLAY_MIN_MINUTES, SIMILARITY_SCALE, SEASON_MAX, SEASON_MIN, seasonLabel } from "@/lib/config";
import { SEASON_RANGE as SIM_SEASONS } from "@/lib/simStorage";

export default function MethodologyPage() {
  const [meta, setMeta] = useState<DatasetMeta | null>(null);
  useEffect(() => { loadMeta().then(setMeta); }, []);

  // The page above a #section link can grow once the dataset numbers arrive; scroll to the section again after that.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (meta && id) document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "auto" });
  }, [meta]);

  return (
    <div className="mx-auto max-w-3xl px-5 py-14 md:px-8">
      <p className="text-eyebrow mb-2">How It Works</p>
      <h1 className="font-display text-5xl text-ink mb-6">How COURT DNA works</h1>
      <p className="-mt-3 mb-8 text-sm text-stone-light">How each feature was tested, and its limits: <Link href="/methodology/validation" className="text-court-orange-bright underline underline-offset-2">Methodology &amp; Validation</Link>.</p>
      <section aria-labelledby="short-h" className="mb-10">
        <h2 id="short-h" className="text-lg font-semibold text-ink">The short version</h2>
        <ol className="mt-3 space-y-3 text-ink-light">
          <li><strong className="text-ink">Twelve stats describe a playing style.</strong> How much a player scores, how efficiently, where his shots come from, how often he passes, rebounds, steals and blocks.</li>
          <li><strong className="text-ink">Each stat is compared with his own season.</strong> The NBA changed a lot since 1996-97 (threes went from about a fifth of all shots to about two-fifths by 2025-26), so a player is measured against the players from his season, not against every era at once.</li>
          <li><strong className="text-ink">Style Match turns the 12 comparisons into one score out of 100.</strong> 100 means identical numbers. The closer two players are on all 12 stats, the higher it goes. A typical pair of players scores about {PAIR_SCORE_PERCENTILES[50]}, so each score is also shown with how it ranks among all pairs.</li>
          <li><strong className="text-ink">Only regular players count.</strong> A season qualifies with at least 20 games and 500 minutes, so a few hot games can&rsquo;t create a fake match.</li>
          <li><strong className="text-ink">Similar numbers aren&rsquo;t identical players.</strong> Defense beyond steals and blocks, and off-ball movement, aren&rsquo;t in the stats.</li>
        </ol>
        <p className="mt-3 text-sm text-stone">Everything below is the full detail behind those five points.</p>
      </section>
      <nav aria-label="On this page" className="mb-12 border-y border-line py-4">
        <p className="mb-2 text-sm font-medium text-ink-light">On this page</p>
        <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {LIVE && <li><a href="#current-season" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Current season: DNA Daily, Game DNA, Player Evolution</a></li>}
          <li><a href="#data-source" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Data source</a></li>
          <li><a href="#canonical" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Canonical player-season rule</a></li>
          <li><a href="#thresholds" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Qualification thresholds</a></li>
          <li><a href="#features" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Features and season-relative normalization</a></li>
          <li><a href="#similarity" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Similarity formula</a></li>
          <li><a href="#explain" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Explain the match</a></li>
          <li><a href="#traits" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Traits and archetypes</a></li>
          <li><a href="#playing-style" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Playing Style bars</a></li>
          <li><a href="#career-baseline" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Career scoring baseline</a></li>
          <li><a href="#shooting-profile" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Shooting Profile</a></li>
          <li><a href="#player-map" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Player Map and PCA</a></li>
          <li><a href="#simulate" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Simulate and season honors</a></li>
          <li><a href="#lineup-scores" className="inline-flex min-h-9 items-center text-stone hover:text-ink">How lineup scores are calculated</a></li>
          <li><a href="#limitations" className="inline-flex min-h-9 items-center text-stone hover:text-ink">Limitations</a></li>
        </ol>
      </nav>

      {LIVE && <CurrentSeasonSection />}

      <Section id="data-source" title="Data source">
        <p>
          Player-season statistics from Basketball-Reference.com, NBA regular seasons {meta?.season_range_label[0] ?? seasonLabel(SEASON_MIN)}
          {" "}through {meta?.season_range_label[1] ?? seasonLabel(SEASON_MAX)}. COURT DNA begins with the {seasonLabel(SEASON_MIN)} season, the
          starting point for the historical advanced-stat coverage used by this model; it is not an all-time NBA
          history. ABA/BAA-era leagues are excluded — they ceased to
          exist decades before this window, so no non-NBA rows appear in the dataset at all. Six primary tables are
          combined: Advanced, Per 100 Possessions, Player Shooting, Player Per Game, Player Season Info, and Player
          Career Info.
        </p>
      </Section>

      <Section id="canonical" title="Canonical player-season rule">
        <p>
          A player traded mid-season appears in the raw data as an aggregate row (team code &ldquo;2TM&rdquo;,
          &ldquo;3TM&rdquo;, etc.) plus one row per individual team. COURT DNA uses the aggregate row as that
          player&rsquo;s single canonical full-season statistical profile whenever one exists; the individual team
          rows are kept separately only to show which teams a player suited up for that season, never re-used in the
          statistical calculation. This produces exactly one profile per (player, season) — verified automatically
          for every one of {meta?.canonical_player_seasons_all_samples.toLocaleString() ?? "…"} canonical player-seasons.
        </p>
      </Section>

      <Section id="thresholds" title="Qualification thresholds">
        <ul className="list-disc pl-5 space-y-1">
          <li>Comparison / Player Map pool: at least {GALAXY_MIN_MINUTES} minutes and {GALAXY_MIN_GAMES} games in the season.</li>
          <li>Player detail / career display: at least {CAREER_DISPLAY_MIN_MINUTES} minutes — below the comparison bar, a season still gets
            a detail page but is visibly flagged &ldquo;small sample&rdquo; and is never used as a candidate in someone
            else&rsquo;s closest matches.</li>
          <li>The same thresholds apply to every season, including the lockout-shortened 1998-99 season, which
            therefore has a smaller qualified pool.</li>
        </ul>
        {meta && (
          <p className="mt-3 text-sm text-stone-light">
            Currently: {meta.unique_players.toLocaleString()} players with a detail page,{" "}
            {meta.canonical_player_seasons.toLocaleString()} display-eligible player-seasons,{" "}
            {meta.qualified_comparison_player_seasons.toLocaleString()} qualified for the comparison/Player Map pool.
          </p>
        )}
      </Section>

      <Section id="features" title="Features and season-relative normalization">
        <p>
          League environments changed substantially over the archive — the share of shots taken from three alone roughly
          doubled, from 21% in 1996-97 to 42% in 2025-26. Every similarity feature is therefore winsorized at the 1st/99th percentile and standardized
          (z-scored) <em>within its own season</em>, against that season&rsquo;s qualified pool only — never against
          the full multi-season history. A player is only ever compared to how unusual their number was in their own
          league environment. This measures playing-style similarity, not equal quality, and raw values from different
          eras are not necessarily directly comparable — shot-distance levels in particular shift around 1999-00 /
          2000-01, which season-relative standardization is designed to absorb.
        </p>
      </Section>

      <Section id="similarity" title="Similarity formula">
        <p>Six feature groups, each divided evenly across its listed features:</p>
        <div className="relative mt-3 overflow-x-auto" role="region" aria-label="Similarity feature groups table, scrolls sideways on narrow screens" tabIndex={0}>
          <table className="w-full min-w-[480px] text-sm">
            <caption className="sr-only">Feature groups, their weights and the features in each</caption>
            <thead><tr className="border-b border-line text-left text-stone-light"><th scope="col" className="py-1.5">Group</th><th scope="col" className="py-1.5">Weight</th><th scope="col" className="py-1.5">Features</th></tr></thead>
            <tbody>
              {FEATURE_GROUPS.map((g) => (
                <tr key={g.name} className="border-b border-line/50">
                  <td className="py-1.5 pr-3 text-ink-light">{g.name}</td>
                  <td className="py-1.5 pr-3 tabular text-ink-light">{Math.round(g.weight * 100)}%</td>
                  <td className="py-1.5 text-stone">{g.features.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3">
          A weighted RMS distance is calculated between two players&rsquo; standardized vectors, then converted to a
          0–100 Style Match score: <code className="rounded bg-arena-panel px-1.5 py-0.5">Style Match = max(0, 100 − {SIMILARITY_SCALE} × weighted_RMS_distance)</code>.
          A score of 91 means 91/100 on this project&rsquo;s Style Match scale — <strong>not</strong> a
          91% probability that two players are alike. Awards, popularity, Hall of Fame status, draft position, names,
          and team reputation never factor into this calculation.
        </p>
        <p className="mt-3" id="style-match-scale">
          <strong className="text-ink">Reading a Style Match score.</strong> The scale doesn&rsquo;t start at zero in practice: across 1,000,000 random
          pairs of different players&rsquo; qualified seasons, the middle score is {PAIR_SCORE_PERCENTILES[50]}, the middle half of pairs falls between{" "}
          {PAIR_SCORE_PERCENTILES[25]} and {PAIR_SCORE_PERCENTILES[75]}, and only 10% score above {PAIR_SCORE_PERCENTILES[90]}. So next to the score, Compare
          says how it ranks among all pairs (&ldquo;more alike than 30% of player-season pairs&rdquo;) and uses those landmarks for a short description:
          &ldquo;Very similar styles&rdquo; from {VERY_SIMILAR_MIN}, as alike as the 10% most consistent back-to-back seasons of the same player
          (so about half of all closest matches reach it); &ldquo;Similar styles&rdquo; for the rest of the top 10% of pairs; &ldquo;Some
          similarities, some differences&rdquo; down to the bottom quarter; and &ldquo;Different playing styles&rdquo; below that. The score
          itself is unchanged.
          {LIVE && " It is a different measure from DNA Daily’s game match (below), which ranks a single game against past seasons."}
        </p>
        <p className="mt-3" id="style-match-limits">
          <strong className="text-ink">Known limitations.</strong> Each stat is capped at its season&rsquo;s 1st and 99th percentile before
          comparing, so the most extreme seasons (James Harden&rsquo;s 2018-19 scoring, for example) look a little less extreme than they were;
          removing the cap or compressing extremes instead made no measurable difference to how well matches are found, so the cap stays. Some
          stats move together: scoring rate and usage almost always rise and fall together, and average shot distance mirrors the shares of shots
          at the rim and from three, so scoring volume and shot location count somewhat more than their share of the twelve suggests. Removing
          the overlapping stats made matches worse, and a correlation-aware distance can&rsquo;t be explained stat by stat, so both stay
          (tested on held-out seasons; <a href="/methodology/validation#player-dna" className="underline underline-offset-2">validation</a>).
        </p>
      </Section>

      <Section id="explain" title="Explain the match">
        <p>
          Every comparison&rsquo;s &ldquo;where they match&rdquo; and &ldquo;where they separate&rdquo; language comes
          from fixed templates selected by which features have the smallest or largest weighted gap between two
          players&rsquo; vectors — never from a language model or invented narrative. No causal explanation (coaching,
          injury, role change, effort) is ever generated; only what the numbers show.
        </p>
      </Section>

      <Section id="traits" title="Traits and archetypes">
        <p>
          Seven percentile trait dimensions (Scoring, Efficiency, Playmaking, Rebounding, Defensive Activity, Rim
          Pressure, Perimeter Profile) are each a weighted average of standardized features, converted to a
          season-relative percentile. Archetypes are assigned by an ordered set of deterministic rules against those
          percentiles plus a coarse position group (Guard/Wing/Big) — never by text generation. A &ldquo;Balanced
          [Position]&rdquo; fallback applies when no specific rule matches.
        </p>
        <h3 id="archetypes" className="mt-5 text-base font-semibold text-ink">The archetype rules, in order</h3>
        <p className="mt-1 text-sm">The first rule a season meets is its archetype (high = 75th percentile or higher, middle = 55th). Career Explorer shows, for each season, the rule that applied and the values that met it.</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
          {ARCHETYPE_RULES.map((r, i) => (
            <li key={i}>
              <span className="font-semibold text-ink">{r.display ?? r.archetype}</span>{r.groups ? ` (${r.groups.join(" or ")} only)` : ""}: {r.conds.map((c) => `${DIMENSION_DISPLAY_LABEL[c.dim]} ${c.op === ">=" ? `${c.at}th or higher` : `below the ${c.at}th`}`).join(", ")}.
            </li>
          ))}
          <li><span className="font-semibold text-ink">Balanced Guard / Wing / Big</span>: none of the above.</li>
        </ol>
        <h3 id="archetype-evidence" className="mt-5 text-base font-semibold text-ink">The numbers on each archetype card</h3>
        <p className="mt-1 text-sm">
          Each condition of the rule is shown with the measured inputs of that rating, as three separate numbers: his
          value; the <span className="font-semibold text-ink">eligible-player average</span>, the arithmetic mean of that
          measurement over the same season&rsquo;s eligible players (500+ minutes and 20+ games, each player counted once,
          not weighted by minutes, so it is not a league-wide total); and his <span className="font-semibold text-ink">rank</span> among
          those players, highest first (turnover rate: fewest first), with shared values shown as ties (&ldquo;T-26th&rdquo;).
          Players outside the group are shown unranked. Per-game numbers are labelled &ldquo;Per game&rdquo; and are context
          only: they are not what the rating measures.
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm" data-methodology-evidence>
          <li><span className="font-semibold text-ink">Scoring</span>: usage rate (the share of his team&rsquo;s plays he finishes with a shot, free throws or a turnover while on the floor) and points per 100 possessions, equally weighted. Not points per game.</li>
          <li><span className="font-semibold text-ink">Scoring Efficiency</span>: true shooting, which counts threes and free throws.</li>
          <li><span className="font-semibold text-ink">Passing &amp; Playmaking</span>: assist rate (the share of teammates&rsquo; baskets he assisted while on the floor), 75% of the rating, and turnover rate (fewer is better), 25%.</li>
          <li><span className="font-semibold text-ink">Rebounding</span>: rebound rate, the share of available rebounds he grabbed while on the floor.</li>
          <li><span className="font-semibold text-ink">Steals &amp; Blocks</span>: steal rate (per opponent possession) and block rate (per opponent two-point attempt), equally weighted.</li>
          <li><span className="font-semibold text-ink">Attacking the Basket</span>: the share of his shots within 3 feet and his free-throw attempts per shot, equally weighted.</li>
          <li><span className="font-semibold text-ink">Three-Point Style</span>: the share of his shots that are threes and his average shot distance, equally weighted.</li>
        </ul>
        <p className="mt-2 text-sm">
          Each rating combines its inputs after standardizing them within the season, with extreme values capped at the
          1st and 99th percentiles of eligible players. Because of that cap, a few players can share the top rating (100th):
          it means no eligible player was higher, not that he led every input. A rating&rsquo;s inputs can rank differently from
          each other and from the rating itself, so a high rating can include an ordinary input.
        </p>
        <p className="mt-2 text-sm" data-methodology-standout>
          The card itself shows at most two supporting statistics, and only genuinely exceptional ones: a measured input of a
          rating the season met that ranks 15th or better among that season&rsquo;s eligible players (by absolute rank, not
          percentage). If none of a rating&rsquo;s own inputs qualifies, the per-game number for the same activity (rebounds,
          blocks, steals, assists or points per game) can qualify under the same top-15 test, and is labelled &ldquo;per
          game&rdquo;. If nothing qualifies, the card shows no statistic rather than a weaker one. Everything else (each input,
          the eligible-player average, his rank, the rule) is under &ldquo;How this was decided&rdquo;.
          The sentence at the top of each card names only inputs that rank in the top quarter of that season&rsquo;s eligible
          players (for example &ldquo;protects the rim&rdquo; needs a top-quarter block rate). An input outside the top
          quarter is never called a strength, even when the combined rating is high; if no input stands out, the sentence
          restates the rating without praise. &ldquo;Without being a primary scoring option&rdquo; is used only when his
          usage rate isn&rsquo;t top-quarter. When a player&rsquo;s archetype changes, the card names the rating that crossed
          the rule&rsquo;s line and shows its inputs last season and this season as measured; a rating can rise because
          other players changed, so it never says a statistic rose unless the numbers show it.
        </p>
      </Section>

      <Section id="career-baseline" title="Career Explorer's scoring baseline">
        <p>
          The short marker on each season&rsquo;s bar in the scoring timeline is the average PPG of eligible NBA players: the
          arithmetic mean of the points per game of every player with at least 500 minutes and 20 games in that season,
          each player counted once with his full-season line. It is not team scoring or a league-wide rate (total points
          over total games would weight players by games played), and it is not the median (until December 2026 the
          marker showed the median, which is lower because a few high scorers pull the mean up). It&rsquo;s computed for
          each season separately from the site&rsquo;s own player-season records by scripts/build_season_benchmarks.py and
          ranges from 9.6 to 11.6 PPG across 1996-97 to 2025-26. Seasons a
          player appeared in with under 250 minutes are shown striped, with box-score numbers only (no Playing Style or
          archetype), from the same source export (scripts/build_career_basic.py).
        </p>
      </Section>

      <Section id="playing-style" title="Playing Style bars">
        <p>
          Each of the seven trait values is a percentile rank within one season: the share of that season&rsquo;s
          qualified players (500+ minutes and 20+ games) whose score for that trait is at or below the player&rsquo;s. The
          bars show it on a 0&ndash;100 scale with a dashed line at 50 (the 50th percentile, not the average). Under each bar
          are the rating&rsquo;s measured inputs with the eligible-player average and his rank (see the archetype card
          numbers above): those are raw statistics, shown beside the bar rather than drawn on the percentile scale.
          Players under 500 minutes are placed on the same scale but aren&rsquo;t part of the group, so they are not ranked. The
          bands beside the distinctive values (&ldquo;Top 10%&rdquo;, &ldquo;Top 25%&rdquo;, &ldquo;Bottom 25%&rdquo;,
          &ldquo;Bottom 10%&rdquo;) are fixed cut-offs of the same number; values between the 26th and 74th show the number alone. Higher means more of that trait, not better: a low Three-Point Style is a player who rarely shoots
          from deep. These replaced the earlier radar &ldquo;Court Print&rdquo;, which drew the same seven numbers as a
          shape.
        </p>
      </Section>

      <Section id="shooting-profile" title="Shooting Profile">
        <p>
          A half-court of distance zones: 0&ndash;3 ft, 3&ndash;10 ft, 10&ndash;16 ft, 16 ft to the three-point line,
          three-pointers, and (where shot locations exist) deep threes, meaning three-point attempts 30 feet or more from the
          basket. Hover or focus a zone for its makes, attempts and shooting %; click to keep it selected. For every regular
          season from {seasonLabel(SEASON_MIN)} on, counts come from each recorded shot&rsquo;s location (a stats.nba.com shot-chart
          dataset matched to Basketball-Reference players); &ldquo;Show shots&rdquo; plots them. A season without shot
          locations falls back to Basketball-Reference&rsquo;s distance-range shares with estimated counts and no deep-three
          split. Shot locations do not affect any similarity score. Details: the &ldquo;About this data&rdquo; note under the court.
        </p>
      </Section>

      <Section id="player-map" title="Player Map and PCA">
        <p>
          The Player Map plots each season&rsquo;s qualified pool in 2D using deterministic PCA (fixed random state) on
          the same standardized features used everywhere else. This is for visualization only — proximity in the 2D
          projection is approximate, and the app&rsquo;s actual similarity rankings always use the full
          12-dimensional formula above, never 2D distance.
        </p>
      </Section>

      <Section id="lineup-scores" title="How lineup scores are calculated">
        <p>
          In Build a Five, each of the six scores is the plain average, across the selected players, of that stat for
          the season you chose. Five are trait percentiles from 0 to 100, each measured against the other qualified
          players in the same season: Passing &amp; Creation, Three-Point Shooting, Attacking the Basket, Rebounding
          and Defensive box-score signals (built from steals and blocks only, not defensive rebounds or complete defensive impact). &ldquo;How Much They Handle the Ball&rdquo; comes from the usage rate, standardized within its
          season and turned into a 0 to 100 value.
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          <li>
            <strong>Positions don&rsquo;t affect scores.</strong> PG, SG, SF, PF and C only help you arrange the
            lineup. Moving or swapping the same player-seasons gives the same scores.
          </li>
          <li>
            <strong>Missing stats.</strong> If a selected player-season has no value for a stat, that score shows
            &ldquo;Unavailable&rdquo;. It is never counted as zero and never averaged without that player.
          </li>
          <li>
            <strong>Small samples.</strong> A season with fewer than {GALAXY_MIN_MINUTES} minutes or {GALAXY_MIN_GAMES} games
            (but at least {CAREER_DISPLAY_MIN_MINUTES} minutes) is labeled &ldquo;Small sample&rdquo;. It is averaged
            like any other season, but its stats come from limited playing time and may be less reliable. Its
            percentiles are measured against that season&rsquo;s qualified players, which it did not help set.
          </li>
          <li>
            <strong>Not a prediction.</strong> The scores describe combined playing style from past statistics. They
            aren&rsquo;t used to predict wins, and the observations are simple notes triggered by fixed thresholds on these stats.
            The Simulate panel uses a separate model (see below).
          </li>
        </ul>
      </Section>

      <Section id="simulate" title="Simulate and season honors">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>What it does.</strong> Simulate uses what players did over a <em>completed season</em> to estimate how a
            hypothetical team would have done: an 82-game season, a seven-game series, or a historical playoff bracket ({seasonLabel(SIM_SEASONS[0])}{" "}
            to {seasonLabel(SIM_SEASONS[1])}). It is not a preseason forecast. It uses a separate model fitted to real team results, not the six scores above.
            In a bracket replay, series that really happened keep their real host; a new matchup is hosted by the team with the better
            regular-season record, then by the team that won an uneven season series, and otherwise by a labelled assumption you can
            change (default: better point differential, which is not an official NBA rule). Seeds are published seeds, shown for display only.
          </li>
          <li>
            <strong>Assumptions.</strong> Each starter plays standard minutes, the rest go to an average bench, coaching is
            average and everyone is healthy. Five players share one ball, so shot volume is scaled down. The schedule is a balanced
            hypothetical one. Positions never change a result.
          </li>
          <li>
            <strong>Support check.</strong> Before showing numbers, Simulate asks whether the lineup resembles real teams the model
            was fitted on. If it is too different, you see the assessment but no wins, series odds or title odds, with the message
            &ldquo;This lineup is too different from the teams used to test the model.&rdquo; Being inside the range of real teams
            doesn&rsquo;t prove a custom lineup is accurately estimated. Small samples and lineups that mix distant eras are flagged as limited.
          </li>
          <li>
            <strong>How reliable.</strong> On real teams the 82-game estimate beat last season&rsquo;s record. For a custom five plus an
            average bench it did not (RMSE 10.50 against 10.12 on the newest test seasons), so treat it as rough. Series and bracket
            results are always Experimental. Expected defensive rating isn&rsquo;t shown because testing found it too weak; the
            &ldquo;Defensive box-score signals&rdquo; are rebounds, steals and blocks, not measured defense.
          </li>
          <li>
            <strong>Two kinds of uncertainty.</strong> Game luck is what a season or series can swing by chance; more simulated runs
            settle it. Model uncertainty is how far the model can be off; more runs never remove it. No 80% claim is made for custom lineups.
          </li>
          <li>
            <strong>Season honors.</strong> Awards for the selected season only, from published winner lists, plus championship
            membership (&ldquo;appeared in a playoff game for the champion&rdquo;). Voting placements aren&rsquo;t wins. Finals MVP and the 2025&ndash;26
            awards are confirmed by more than one source; awards for earlier seasons come from one source. Full championship rosters
            aren&rsquo;t available, so only Finals MVP winners show &ldquo;On the championship roster&rdquo;. Honors are never used in
            similarity, scores or simulations.
          </li>
        </ul>
      </Section>

      {LIVE && (
      <Section id="daily-dna-match" title="Played like: which season did one game resemble?">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>What it compares.</strong> One current game against qualified historical player-seasons ({seasonLabel(SEASON_MIN)} to{" "}
            {seasonLabel(SEASON_MAX)}). It is not a game-to-game comparison, it doesn&rsquo;t say two players are alike overall, and it is separate
            from the Style Match score above, which it does not use or change.
          </li>
          <li>
            <strong>The ten features.</strong> Points per 100 possessions, usage, true shooting, free throws per shot, three-point share
            of shots, assist, turnover, rebound, steal and block rates. They use the same Basketball-Reference formulas for the game and for
            the seasons, so minutes and pace are already accounted for. Each value is measured against its own era: the game against its
            own season (games after 2025&ndash;26 against 2025&ndash;26), each historical season against that season, using the average and
            spread of that season&rsquo;s qualified players.
          </li>
          <li>
            <strong>Extreme values.</strong> Nothing is cut off. A value more than two and a half spreads (standard deviations) from its
            era&rsquo;s average is compressed smoothly, for the game and every season alike, so an 81-point night still counts as extreme
            but can&rsquo;t drown out the other nine measures. This replaced a hard cap at the 1st/99th percentile on Dec 30, 2026, after
            held-out tests showed the cap hid the biggest gaps and the uncapped version called too many exceptional games &ldquo;not a
            close match&rdquo;.
          </li>
          <li>
            <strong>One game is a small sample.</strong> Each feature counts in proportion to how precisely this game measured it. Four free
            throws say little; twenty shots say more. How much a feature varies from game to game was fitted on 4,795 real 2025&ndash;26
            player-games. Points never decide a match alone: they are one feature of ten.
          </li>
          <li>
            <strong>Who is eligible.</strong> At least 20 minutes, 8 field-goal attempts and 12 plays (shots, free-throw trips and
            turnovers), with complete box scores for both teams. Smaller games get no match.
          </li>
          <li>
            <strong>Which matches are shown.</strong> The closest season, one per historical player, never the game&rsquo;s own player. When
            even the closest season is farther than 95% of closest matches were in testing, it is shown only as the &ldquo;closest
            historical season, not a close match&rdquo;. Other players&rsquo; seasons are shown beside it only when they are genuinely
            tied with it (within a quarter of what one game can measure), each with its own percentile and a plain strength label (very close 95+, close 85&ndash;94, fair 75&ndash;84, loosely similar 52&ndash;74).
          </li>
          <li>
            <strong>Match strength: a percentile, shown in words.</strong> The reference is real 2025&ndash;26 games, each measured against
            that same player&rsquo;s <em>own</em> season. A 90th percentile match means this game sat closer to the matched season than 90%
            of those games sat to their own player&rsquo;s season. It is not a percent similar, not the match&rsquo;s rank among the 10,000
            seasons (shown separately), and not a probability. It was fitted on 4,795 games and checked on 4,985 games of other players:
            each tenth of the scale held 9&ndash;11% of them. A typical game&rsquo;s closest season scores around the 97th percentile; an
            exceptional game&rsquo;s (50 points, a triple-double, 20 rebounds or 15 assists) around the 86th. The bar for a match is the
            52nd. On held-out games the labels track real agreement: of the ten measures, a median of 10 sit within one game&rsquo;s noise
            for very close matches, 9 for close, 8 for fair, 7 for loosely similar and 6 below the bar. Seasons are ranked by the exact
            distance, while the percentile is rounded to a whole number and stops at the 99th, so two seasons can show the same
            percentile; the one listed first is a little closer to the game.
          </li>
          <li>
            <strong>Why this match?</strong> Three lists, each measure in only one. <em>Shared tendencies</em>: both well above (or both
            well below) their era&rsquo;s average, at least one spread, even if the numbers differ. <em>Close numbers</em>: within one
            game&rsquo;s noise and within 15% in plain numbers. <em>Meaningful differences</em>: measures that carry at least 12% of the
            overall distance (10% when not a shared tendency), largest first, with who was higher. Every measure&rsquo;s share of the
            distance is shown, and a value beyond every qualified season since {seasonLabel(SEASON_MIN)} is flagged, because no season can
            be close on it. Differences describe this game against that season&rsquo;s averages, never one player being better.
          </li>
          <li>
            <strong>How it was tested.</strong> Settings were chosen on odd seasons and checked on even seasons 1998&ndash;2024 plus
            separate 2025&ndash;26 games. The player&rsquo;s own previous season ranked in the top 5% of about 10,000 seasons for 44.7% of
            ordinary games (42.6% with the old cap) and 81.3% of exceptional games (72.8% with the old cap). Near-ties are normal: for 86% of
            games the next closest player is within what one game can measure, and when a game&rsquo;s numbers are re-sampled the closest
            season stays first only about 10% of the time (23% for exceptional games). So the explanation names the next closest season and
            says when the two are about equally close. Treat the closest season as one of a family of similar ones.
          </li>
        </ul>
      </Section>
      )}

      {LIVE && (
      <Section id="pregame-trends" title="Pregame: who is producing more or less lately">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>What it compares.</strong> A player&rsquo;s last five regular-season games before the game date against his earlier
            games this season (at least ten). Nothing on or after the game date is used.
          </li>
          <li>
            <strong>Who is listed.</strong> Players who played within the last seven days and averaged at least 15 minutes in both stretches.
            At most two per list, and a player appears in only one list. If fewer players show a clear change, fewer are listed.
          </li>
          <li>
            <strong>Percentages.</strong> Change in points, rebounds and assists per game from the earlier average to the last five. When
            the earlier average is very small (under 3 points, 1 rebound or 1 assist), no percentage is shown, only both averages.
          </li>
          <li>
            <strong>Ranking.</strong> Each change is scaled by how much that stat normally moves at that level (a square-root rule), then
            the three are added. A player needs a combined change of at least 0.75 to be listed. This is a description of recent box scores,
            not a forecast.
          </li>
        </ul>
      </Section>
      )}

      <Section id="limitations" title="Limitations">
        <LimitationsNote className="mb-4" />
        <ul className="list-disc pl-5 space-y-1.5">
          <li>Box-score and rate statistics cannot capture every part of basketball performance — screening, spacing gravity, communication, and other off-ball value are not measured here.</li>
          <li>Steals and blocks are the only defensive box-score signals available; they are an incomplete measure of defensive activity, not a complete one.</li>
          <li>Correlation in a statistical profile is not causation, and a high Style Match score is not a claim that two players play alike in ways beyond what these specific features measure.</li>
          <li>Player photos come from the NBA, ESPN and Basketball-Reference headshot libraries and verified Wikimedia Commons files, matched by player id (never by name). A historical season never shows a photo of the player as a coach or broadcaster. Players without a verified photo get a team-color graphic. Behind each portrait sits that season&rsquo;s team color and, when a logo is confirmed for that season, a faint team logo: stronger behind large portraits, very faint on small cards, none on the smallest. A historical season never gets today&rsquo;s logo unless that logo was already in use then (Glen Rice&rsquo;s 1996-97 Hornets or LeBron James&rsquo;s 2008-09 Cavaliers show the team color only). See <a href="/credits" className="inline-text-link text-court-orange-bright hover:underline">Photo Credits</a>.</li>
        </ul>
      </Section>
    </div>
  );
}

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mb-10 scroll-mt-24">
      <h2 className="font-display text-2xl text-ink mb-3">{title}</h2>
      <div className="text-sm leading-relaxed text-stone-light [&_strong]:text-ink-light [&_em]:text-ink-light [&_code]:text-ink-light">
        {children}
      </div>
    </section>
  );
}
