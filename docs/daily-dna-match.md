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

## Explanations (`gsr-4`)

`gsr-3` and `gsr-4` change only the explanation rules and wording (and the cache key); matches and resemblance are the
same as `gsr-2`. `gsr-4` words each difference as this game against that season ("Collins scored more per possession in
this game than Rice did that season"), never as one player being better; the UI shows both values, labelled game vs season.

`explain()` in `lib/gameMatch/model.ts`: similarities are features with |Δz| at most 0.75 of this game's standard error
**and** at most 0.75 era SD **and** plain values within 15% (z is winsorized, so a 113% vs 65% true shooting game, or 54 vs
34 pts/100, is never called "similar"); standout traits first, up to 3. Differences need (at least 1 standard error and 1 era SD)
or a plain gap of at least 35% (and 0.75 era SD), with the raw values pointing the same way as z
(up to 2), phrased in basketball terms ("Rice took more of his shots from three"). Values are the game's rate stats
(per 100 possessions or % of plays) beside the season's.

### Archetype check (evaluation half; does the closest match share the defining trait at ≥ 0.75 SD?)

| case | games | closest match shares the trait |
|---|---|---|
| High-volume three-point shooting (≥15 FGA, ≥55% threes) | 60 | 67% |
| Interior scoring (≥12 FGA, ≤5% threes) | 59 | 100% |
| Playmaking (≥11 AST) | 54 | 100% |
| Rebounding (≥15 REB) | 50 | 94% |
| Defensive activity (STL+BLK ≥6) | 38 | 63% |
| Efficient low volume | 3 | 67% |
| High volume, inefficient (≥22 FGA, TS ≤46%) | 29 | 62% |
| Triple-double | 57 | 98% |

### Real examples (2025-26 games, evaluation half)

| game | line | three closest seasons, one per player (distance) |
|---|---|---|
| Derrick White, 2025-10-22 | 25 PTS, 7-20 FG, 4-13 3P, 7-7 FT, 35 MIN | Nick Young 2014-15 (2.52); Jamal Crawford 2014-15 (2.82); Immanuel Quickley 2020-21 (3.25) |
| Davion Mitchell, 2025-10-22 | 16 PTS 6 REB 12 AST, 7-15 FG, 0 FTA | Tyus Jones 2023-24 (4.03); Terrell Brandon 1998-99 (4.04); Chris Paul 2022-23 (5.09) |
| Pascal Siakam, 2025-10-23 | 32 PTS 15 REB, 12-25 FG, 5-12 FT, 44 MIN | Blake Griffin 2010-11 (3.18); Gary Trent 1998-99 (3.53); Marcus Fizer 2003-04 (3.83) |
| Jaren Jackson Jr., 2025-10-22 | 18 PTS 8 REB 6 BLK, 0-4 3P, 27 MIN | Zydrunas Ilgauskas 2000-01 (3.45); Jerome James 2002-03 (3.65); Patrick Ewing 1998-99 (4.06) |
| Nikola Jović, 2025-10-24 | 20 PTS, 6-9 FG, 3-6 3P, 5-5 FT, 27 MIN | Brian Cardinal 2003-04 (3.31); Danilo Gallinari 2010-11 (3.34); Fred Hoiberg 1996-97 (3.79) |
| Trae Young, 2025-10-27 | 21 PTS 17 AST, 7-22 FG, 1-10 3P | Nick Van Exel 2001-02 (5.69); Sam Cassell 2006-07 (6.03, at the bound); Damian Lillard 2021-22 (6.39, now outside the bound, so not shown) |
| Zion Williamson, 2025-10-22 | 27 PTS 9 REB 5 STL, 10-21 FG, 0 3PA | closest is Alperen Şengün 2024-25 at 6.06: **no match shown** under the 6.025 bound |

(Distances above are from the backtest run that fitted the calibration; ranks include every season, so an
alternative can be #3 or #4 when a closer season belongs to a player already listed.)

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

## Limitations

* One game is a small sample: the closest season is one of several near-equal seasons (see stability).
* Box-score rates only; no tracking or shot-location data in the game profile.
* Game values are standardized against 2025-26 until 2026-27 is in the historical database.
