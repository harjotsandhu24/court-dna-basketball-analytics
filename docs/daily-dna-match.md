# Daily DNA Match — one game against historical seasons

**Question:** which qualified historical player-season (1996-97 to 2025-26) did one current game resemble?

This is a separate model (`lib/gameMatch/`, version `gsr-1`). It does not read, change or reuse the 12-feature Style
Match (`lib/similarity.ts`, `public/data/similarity_pool.json`): inputs, weights, normalization, eligibility and results
of the Style Match are untouched (checked by `tests/gameMatch.test.ts` and the historical-file hashes).

## Data

* **Historical pool** (`lib/gameMatch/pool.json`, built by `scripts/game_match/build_pool.py`): the 10,121 qualified
  player-seasons of the historical database, with the raw Basketball-Reference rates and each season's own transform
  (winsorized 1st/99th percentile, mean, standard deviation), rebuilt from the historical pipeline and verified against
  the stored z-scores (99th percentile |Δz| ≤ 0.02).
* **Games**: the same free source as the live pages (`llimllib/nba_data` player and team game logs). A game is used only
  when the player's line and both team lines are complete and reconcile; a missing count is never treated as zero.

## Features (same definitions for the game and the season)

Points per 100 possessions, usage %, true shooting %, free-throw rate (FTA/FGA), three-point share of FGA, assist %,
turnover %, rebound %, steal %, block %. The game values use Basketball-Reference's formulas with the player's share of
team minutes, the two-team possession estimate, team field goals, available rebounds and opponent two-point attempts,
so minutes and pace are inside every rate. Shot-location shares beyond three-point share aren't used: the free game
logs have no shot locations for every game.

**Era**: every season is standardized against its own season; the game against 2025-26 (the newest season).

## Small samples

Each feature's game value gets a variance: an analytic sampling variance from the game's own opportunities (binomial or
Poisson on attempts, possessions, available rebounds..., smoothed toward the era average so 0-for-4 doesn't claim zero
uncertainty), times a fitted scale, plus a fitted game-to-game variance τ²:

    variance_f = scale_f × sampling_f + τ²_f        (z units)

The match score for a season is the noise-weighted squared distance

    D = Σ_f (z_game,f − z_season,f)² / variance_f

i.e. the Gaussian negative log-likelihood (up to a constant) that a player with that season's profile produces this
game. Lower is closer. A precisely measured feature counts more; points are one feature of ten.

## Eligibility

At least **20 minutes, 8 field-goal attempts and 12 plays** (FGA + 0.44·FTA + TOV), plus complete team context. In the
calibration half, this keeps 36% of all player-games (the featured Daily performances are almost always eligible).
Grid (minutes / plays → eligible share, own-previous-season in top 5%):

| min | plays | eligible | top 5% |
|---|---|---|---|
| 10 | 5 | 70% | 34% |
| 15 | 8 | 50% | 35% |
| **20** | **12** | **36%** | **40%** |
| 20 | 16 | 22% | 44% |
| 25 | 12 | 31% | 39% |

Stricter rules help only a little, and cost many games, so 20/12/8 was kept.

## Calibration and backtest (2025-26 regular season, run 2026-11-30)

`lib/gameMatch/backtest.ts`, served read-only at `/api/qa/game-match-backtest` (404 in production). 25,892 player-games;
split by game id into a calibration half and an evaluation half.

* **Fit (calibration half only)**: 4,549 eligible games against the player's own 2025-26 season; per feature, least
  squares of residual² on sampling variance gives `scale` and `τ²` (`lib/gameMatch/calibration.json`).
* **Leak-free target**: on the evaluation half, the target is the player's **previous** season (2024-25), which
  cannot contain the game. The game's own player is excluded from matches shown to visitors.

### Discrimination — where does the player's own previous season rank among 10,121 seasons? (338 eligible games)

| method | median rank (share of seasons above it) | in top 1% | in top 5% | style features agreeing with closest match |
|---|---|---|---|---|
| **this model** | **9.0%** | **16.9%** | **39.3%** | 7 of 10 |
| same features, no noise weighting | 11.5% | 13.6% | 32.5% | 7 |
| box score only (points, rebounds, assists) | 14.0% | 7.4% | 24.3% | 6 |
| points only | 29.2% | 2.1% | 15.7% | 4 |

The model adds real information beyond points and the basic box score, and the noise weighting helps.

### Points and minutes aren't driving it

Median points gap (z) between a game and its closest match: 0.39 for the model vs 0 for points-only, while the model's
matches agree on 7 of 10 style features against 4 for points-only.

### Missing features

Dropping one feature at a time (median rank of the own previous season, 9.0% with all): three-point share 12.0%,
rebounding 10.9%, assists 10.5%, usage 9.1%, all others 8.0-8.9%. No feature dominates; three-point share carries
the most.

### Stability (parametric bootstrap, 738 re-sampled games)

Re-sampling a game's counts, the closest season stays closest **4.7%** of the time and stays in the top three 9.8%.
One game cannot single out one season among 10,000: many seasons are almost equally close. That's why the story
calls it the *closest* match and shows alternatives. The 0-100 number shown is a calibrated percentile (Style
Resemblance, below), never a probability.

### Rules for what is shown

* **Primary**: the closest season (one season per historical player, never the game's own player), only if its distance
  is at most **6.025**, the 95th percentile of the closest-season distance in the evaluation half (median 2.86).
  Farther than that, the game is an unusual line with no convincing analogue, and the story shows no match.
* **Alternatives (0-2)**, ranked rule (`gsr-2`): the next closest *other* players' seasons, each only if inside the
  same 6.025 bound and inside the **top 5%** of all seasons. The count is whatever qualifies (one, two or three), never
  padded; the UI says when no more qualified. On 900 evaluation games: three matches 782, two 34, one 35, none 49.
  The earlier near-tie rule (within 0.5 SE of the primary) is still available with `matchGame(..., { nearTie: true })`.

## Discovery alternatives (`gsr-7`, the site's default)

The closest match still has to pass the quality bound (D <= 6.025, about the 77th percentile) or nothing is shown. #2
and #3 are then simply the next closest **distinct** historical players by the same distance (one season per player,
the highest-ranked one; never the game's own player; never the primary again). They no longer have to be near-ties or
inside the bound: each shows its own calibrated percentile and a strength label, so a 90th / 86th / 82nd set reads
honestly instead of hiding #2 and #3. Strength bands (`lib/gameMatch/strength.ts`): 95+ "Very close match", 85-94
"Close match", 77-84 "Fair match", below 77 "Looser match". The older rules stay available in `matchGame` options
(`alternatives: "ranked"`, `nearTie: true`) for the backtest. With a pool of ~10,000 seasons, every game with a primary
match gets three players.

**Explainable vs overall-profile matches.** When at least one measure is similar (rules below), the card says
"Closest match" and lists the two best similarities and the biggest difference. When none is, the card says "Closest
overall profile" and: "His overall statistical profile was relatively close to X's season, although no single part of
their games matched especially closely", followed by up to two "Nearest" measures (plain values within 25%, one per
aspect, never one named as a difference), each with both numbers.

## Style Resemblance (0-100 percentile, `gsr-2`)

**Shown as** "99th percentile match" (badge: ordinal number + "percentile match"). Never with a % sign, never as
"% similar". It is not the rank among seasons (Game DNA shows that separately: "#1 of 10,112").


**Definition.** `Resemblance = 100 x (1 - F(D))`, where `D` is the noise-weighted distance between the game and the
season (unchanged), and `F` is the empirical distribution of `D(game, the same player's own 2025-26 season)` over eligible
2025-26 games. It answers: *what share of real games were farther from their own player's season than this game is from
the matched season?* A 90 means closer than 90% of games were to their own season. It is a **percentile**, not a probability
that anything is true, and is not the 12-feature Style Match (season vs season), which is unchanged.

**Fit.** 101 quantiles of F from the fit quarter (2,269 games in the evaluation half, split by game-id hash), stored in
`lib/gameMatch/calibration.json` (`resemblance`), produced by `calibrateResemblance` in `lib/gameMatch/backtest.ts` and run
on the preview (`/api/qa/game-match-backtest?part=resemblance`, QA only, 404 in production). Linear interpolation between
quantiles, rounded, clamped to 0-99 (99 is the top so no match reads as "100% identical"). Monotone in D, so ranking is
unchanged.

**Validation (check quarter, 2,316 held-out games).** If calibrated, the resemblance of a game to its own season should be
uniform. Deciles held 11.3, 10.2, 10.1, 9.6, 10.1, 10.0, 10.7, 9.6, 9.9, 8.6% (KS max deviation 0.021 < 0.028 critical at 95%),
mean 48.9. Uniform within minutes terciles (< 29.7, 29.7-34.3, > 34.3 min): every decile 7.2-13.4%.

**What values mean.** Closest match median 97.9 (10th-90th percentile 87.5-99.8); second 96.8; third 96.0; the player's own
previous season 39.4. The quality bound (D = 6.025) corresponds to **76.7**, so every shown match is at least about 77.
High values are normal for the closest of ~10,000 seasons; the number shows how close, not that the match is unique (see
Stability).

## Explanations (`gsr-6`)

`gsr-3` to `gsr-6` change only the explanation rules and wording (and the cache key); matches, ranking and resemblance are
the same as `gsr-2`. `explain()` in `lib/gameMatch/model.ts`:

* **Why they match** (up to 3): within 0.75 of this game's standard error **and** 0.75 era SD **and** plain values within
  15% of each other. z is winsorized, so a 113% vs 65% true-shooting game, or 54 vs 34 pts/100, can look close on the era
  scale; it is never called similar. Ranked by how informative they are: style relevance (shot diet and role first;
  steals and blocks are noisy in one game), a shared standout trait, how well one game measures the feature (its
  weight) and closeness; one per aspect (scoring, role, shot diet, playmaking, ball security, rebounding, defense)
  before any repeat. The DNA Daily card shows the top two and the single biggest difference, one short statement
  each; the values sit in a tooltip / screen-reader text and in the full comparison (all ten measures).
* **Where they differ** (up to 2): either clearly apart on the era scale (1 SE and 1 SD, plain values pointing the same
  way), or plainly apart: at least 25% and at least a basketball-meaningful amount (`EXPLAIN_MEANINGFUL`: 5 pts/100,
  4 usage points, 5 TS points, 0.10 FT/FGA, 10 points of three-point share, 5 assist-rate points, 4 turnover-rate points,
  3 rebound-rate points, 1 steal or block point). Ordered by plain gap in those units. Example: Collins 85.9% vs Rice
  60.5% true shooting.
* Worded as this game against that season's averages ("Collins shot more efficiently in this game than Rice did that
  season"), never "better". The UI labels both values (game vs season); the Game DNA detail says, per measure, what it
  measures, who is higher and by how much, and whether higher is better (turnovers: lower is better; usage and
  three-point share: style, not quality).

## Caching and freshness (`lib/gameMatch/live.ts`)

The match is computed on the server and cached in Next's Data Cache under
`(model version, game id, player id, data revision)`; the revision is a hash of the exact player, team and opponent
counts used. A corrected box score is a new revision; an unchanged one is never recomputed; a result can't be served
for a different game or player because both are in the key. If the source fails, the pages keep their last
regenerated version (ISR) with its last verified match. Incomplete or unreconciled box scores produce no match.

## Where it appears

* DNA Daily featured story: "His game played most like" (primary + up to two alternatives; picking an alternative
  swaps the featured match and its reasons; the primary opens that exact historical season).
* Game DNA: "Who did they play like?" for every eligible player in the game, with the side-by-side detail
  (each feature in this game vs the season, on the same era-relative scale, with the game's uncertainty band).
* Player Evolution: "Who did this game play like?" on the selected game, when it meets the sample rule.

## Shot-location research (Dec 2026): deferred, current model kept

**Decision (owner, Dec 11, 2026):** shot locations are not added to the match. The current box-score model, cutoff
(6.025), match-strength calibration and rankings stay as they are. The safeguarded half-weight model below is kept as a
possible future improvement, not an approved replacement. Research code was temporary and is not in the repository;
the specification here is enough to rebuild it. Don't repeat these experiments without a new reason.

### Models compared
* **Current:** the production model above (10 box-score rates).
* **Half-weight:** current distance + 0.5 x a shot-zone term. Zones: rim (0-3 ft), short (3-10 ft) and mid (10-16 ft)
  shares of the game's *two-point* attempts (long two is the remainder), so the existing three-point share isn't
  counted twice. Each share is era-relative (that season's league two-point mix and between-player SD, from seasons
  with 50+ located two-point attempts). Term variance per zone = L(1-L)/n2/SD^2 + tau^2 (sampling plus game-to-game
  variation, fit on calibration players only).
* **Safeguarded half-weight:** half-weight with the game's zone z shrunk toward the league mix by
  w = (1 + tau^2) / (1 + tau^2 + sampling variance); denominator unchanged. Shrinking toward the player's own season
  was ruled out by the owner: an unusual night is what the match should capture.
* Also tested and rejected: full weight (1 x zone term; 76 fivefold regressions in 2025-26) and a 6-attempt gate (same
  trade-off as half-weight).

### Backtests (held-out players: 40/60 split by player; references end the season before; target = own prior season)
| Games | Model | Median rank | Rank factor vs current (95% range) | Fivefold regressions | Lost / gained top 100 |
|---|---|---|---|---|---|
| 2025-26 (diagnosis set) | current / half / safeguarded | 741 / 623 / 673 | — / 0.81 / 0.88 | — / 15 / 2 | — / 61-202 / 39-141 |
| 2024-25 (untouched) | current / half / safeguarded | 678 / 562 / 604 | — / 0.82 (0.79-0.85) / 0.87 (0.85-0.89) | — / 7 / 1 | — / 55-211 / 31-143 |
| 2023-24 (final, frozen) | current / half / safeguarded | 585 / 496 / 525 | — / 0.83 (0.80-0.85) / 0.89 (0.87-0.91) | — / 18 (9-29) / 4 (1-8) | — / 71-224 / 39-139 |

Ranges come from resampling players (2,000 resamples). The 2024-25 run scored games against 2025-26 league norms (the
model's reference season), a look-ahead the 2023-24 run removed by scoring games against their own season. The
box-score noise settings were fit on 2025-26 games in every run.

**2023-24 by game type (categories frozen before the run):**
* Typical (8+ two-point attempts, no zone 2+ SD from his prior season; 1,445 games): half 0.71, safeguarded 0.82;
  1 fivefold regression each; top-100 losses 7% / 6% of gains.
* Unusual (8+ attempts, a zone 2+ SD away; 1,398): the #1 season is closer to that night's shot mix than his own season
  in 79% (half), 65% (safeguarded), 42% (current); #1 within the box-score bound 88% / 91% / 93%.
* Limited (under 8 two-point attempts; 1,701): shot zones outweigh the box score for the #1 match in 5.5% of games with
  half (up to 88% of the distance) and 0.2% with the safeguard (up to 58%).

**Original acceptance criteria, 2023-24 (unchanged; both experimental models):** rank-factor range below 1, passed;
zero fivefold regressions, **failed** (18 and 4); top-100 losses at most 15% of gains, **failed** (32% and 28%);
about 5% unmatched at a recalibrated cutoff, passed (4.5% and 4.6%); held-out match strength evenly spread, passed.

**Calibration that implementation would need:** a new cutoff (safeguarded about 7.2: 7.03 / 7.18 / 7.36 across the
three seasons; half 8.4-8.7). It sits at about the 69th-72nd match-strength percentile, against the 77th where "Fair
match" starts today, so the label bands would need a decision.

### Independent 24-game review (Dec 11)
24 frozen 2023-24 games (8 typical, 10 unusual, 6 limited; chosen by hash order among games where the two
experimental models disagreed), sent blinded to ChatGPT. The reviewer saw box scores, rates, shot distributions and
candidate seasons, with no model identities.
* Best overall: current 10, half 9, safeguarded 9 (models often shared a candidate, so counts overlap); 3 ties, 1 none.
* Shooting resemblance: half 19, safeguarded 5, current 4. Overall resemblance: current 15, safeguarded 12, half 8.
* By type (best overall): typical, half 6 of 8; unusual, current 6, safeguarded 5, half 1; limited, 2 each.
* Sample reliability: 4 reliable, 14 questionable, 6 unreliable.
* Limitations: one AI reviewer's qualitative judgment, not ground truth or a human expert panel; 24 games; only games
  where the experimental models disagreed; the reviewer saw raw rates while the models compare era-relative values.
  An earlier 10-game review page was never completed by the owner and is not evidence.

### What shot locations add, and what's unresolved
* **Benefits:** consistently better prior-season retrieval in three seasons; the #1 season reflects how the player
  actually shot that night far more often (79% / 65% vs 42% on unusual nights).
* **Weaknesses:** better shot-selection matches didn't consistently give better overall comparisons; both models fail
  two original safety criteria; without the safeguard, a few attempts can dominate the match; the safeguard gives up
  part of the gain and softens unusual nights; the cutoff and label bands would need recalibration.
* **Future ideas (not authorized):** the safeguarded half-weight model as a candidate replacement; explaining a match
  with the game's actual shot locations beside the season's, without changing the rankings.

## Limitations

* One game is a small sample: the closest season is one of several near-equal seasons (see stability).
* Box-score rates only; no tracking or shot-location data in the game profile.
* Game values are standardized against 2025-26 until 2026-27 is in the historical database.
