# Current-season Style Match

Current NBA players compared with COURT DNA's 1996-97 to 2025-26 player-seasons, using the original Style
Match model unchanged. Code: `lib/style/` (pure), `lib/live/style.ts` (I/O and caching),
`components/live/StyleMatches.tsx` (Player Evolution), `app/compare/history` (This season vs history).
Validation: `docs/qa/court-dna-2/style-match/` (harness, results JSON, fallback scenario).

Like every current-season feature, this is **off in production** until the data-rights question in
`docs/live-data.md#rights` is resolved.

## 1. The original method (verified in the code, unchanged)

| Item | Where | Value |
|---|---|---|
| Features | `analysis/config.py`, `lib/config.ts` | The 12 listed below, in a fixed order |
| Group weights | same | Scoring load 0.20 (PTS/100, USG%), Efficiency 0.10 (TS%), Shot profile 0.25 (FTr, avg FGA distance, 0-3 ft share, 3PA share), Playmaking 0.20 (AST%, TOV%), Rebounding 0.10 (TRB%), Defensive activity 0.15 (STL%, BLK%); split evenly within a group |
| Qualification | `analysis/step3` | `mp >= 500 and g >= 20` on the published (whole-minute) season totals |
| Winsorization | `analysis/step3` | 1st/99th percentile of the season's qualified players (pandas `quantile`, linear interpolation) |
| Normalization | `analysis/step3` | z = (clip(x) − mean) / std over that season's qualified players; std with ddof = 0 |
| Distance | `lib/similarity.ts` | weighted RMS over the 12 z-differences |
| Score | `lib/similarity.ts` | max(0, 100 − 20 × distance) |
| Traded players | `analysis/step2` | Basketball-Reference's combined (2TM/3TM) row is the canonical profile |
| Candidates | `lib/similarity.ts` | 10,121 qualified player-seasons; the player's other seasons excluded by default |

The brief's feature list matches the code. The one naming detail: "three-point attempt share" is
`percent_fga_from_x3p_range` from Basketball-Reference's shooting table, which equals 3PA / FGA from the box
score (all 377 qualified 2025-26 players match to the third decimal).

No historical file, score, weight or rule changed: `public/data`, `analysis/` and `raw/` are identical to
`main` (281cdfa), and the Player Map's shared-basis coordinates hash identically before and after the change
in `lib/embedding.ts` (test in `tests/style.test.ts`).

## 2. The 12 inputs from the current source

Source: llimllib/nba_data, regular-season games only (game id prefix `002`; preseason, All-Star, playoffs,
play-in and the NBA Cup final excluded, as on Basketball-Reference). Team stats are the team's totals over
its games to date; Opp is its opponents' totals in those games. MP is minutes with seconds;
Tm MP = 5 × game minutes.

| Feature | Fields | Calculation (Basketball-Reference's) |
|---|---|---|
| PTS per 100 poss | player pts, min; team and opp FGA, FTA, FG, ORB, DRB, TOV | 100 × PTS × (Tm MP / 5) / (MP × Poss); Poss = ½ × [(Tm FGA + 0.4 FTA − 1.07 × ORB/(ORB + Opp DRB) × (FGA − FG) + TOV) + same for Opp] |
| USG% | fga, fta, tov; team FGA, FTA, TOV | 100 × (FGA + 0.44 FTA + TOV) × (Tm MP/5) / (MP × (Tm FGA + 0.44 Tm FTA + Tm TOV)) |
| TS% | pts, fga, fta | PTS / (2 × (FGA + 0.44 FTA)) |
| FTr | fta, fga | FTA / FGA |
| Avg FGA distance | play-by-play x, y | mean of √(x² + y²) / 10 ft over located attempts |
| 0-3 ft share | play-by-play x, y | share of located attempts under 3.0 ft |
| 3PA share | fg3a, fga | 3PA / FGA |
| AST% | ast, fg; team FG | 100 × AST / ((MP / (Tm MP/5)) × Tm FG − FG) |
| TOV% | tov, fga, fta | 100 × TOV / (FGA + 0.44 FTA + TOV) |
| TRB% | reb; team and opp REB | 100 × REB × (Tm MP/5) / (MP × (Tm REB + Opp REB)) |
| STL% | stl; Poss | 100 × STL × (Tm MP/5) / (MP × Opp Poss) |
| BLK% | blk; opp FGA, 3PA | 100 × BLK × (Tm MP/5) / (MP × (Opp FGA − Opp 3PA)) |

Conventions that had to match the historical inputs:

- **Shot distance comes from the coordinates, not the NBA's `shot_distance` column.** The column is off from
  Basketball-Reference by a median 1.6 ft per qualified 2025-26 player. The coordinate distance matches within
  display rounding for 336 of 377, and the basket origin was confirmed by a ±1 ft offset search.
- **Team minutes.** The NBA's team game log records game minutes (48, 53, …), so Tm MP is five times that. The
  player logs sum to exactly 5× in every game checked.
- **Traded players.** Each stint is computed against that team's totals and the stints are averaged by minutes.
  Against Basketball-Reference's combined rows, this was clearly better than pooling the teams' totals or
  restricting team totals to the stint's dates (p95 deviation 0.05–0.08 vs 0.25–0.70).
- **Published precision.** The historical inputs are Basketball-Reference's published values: rates to 0.1,
  fractions to 0.001, distance to 0.1 ft, minutes as whole numbers. Current values are rounded the same way.
  This took the 2025-26 steal-rate median z-gap from 0.043 to 0.0009, and it is why Asa Newell (499.9 minutes
  in the NBA logs, 500 on Basketball-Reference) qualifies in both.
- **Zero denominators and missing data** give a missing value, never zero. A qualified player with any missing
  input stops the snapshot (step3's hard stop); nothing is imputed.

## 3. Historical parity

Run in a Basketball-Reference browser tab with the same TypeScript code that runs in the app (bundle built
from `scripts/style/validate.browser.ts`). Results are in `docs/qa/court-dna-2/style-match/validation-results.json`.
Seasons: 2025-26 (same data generation as 2026-27), 2015-16 and 2002-03, covering every qualified player.
That includes high- and low-usage guards, wings, centers, high- and low-minute players, traded players
(single, two- and three-team), high-volume shooters, interior scorers and unusual profiles.
`tests/fixtures/style_parity_2026.json` keeps 16 of them as a regression test: Dončić, Gilgeous-Alexander,
Curry, Jokić, Gobert, Wembanyama, Antetokounmpo, Coby White (2TM), Kyle Anderson (3TM), Caruso, Derrick White,
Bridges, Newell (500 MP boundary), Steven Adams, Dick and Jaylen Brown.

**Raw inputs vs Basketball-Reference, qualified players, 2025-26** (tolerance: half the display unit plus 0.01):

| Feature | Within tolerance | p95 abs. diff | Max | Median abs. z-diff vs stored | p95 z-diff |
|---|---|---|---|---|---|
| PTS/100 | 373/377 | 0.049 | 0.14 (Coby White, 2TM) | 0.0003 | 0.0013 |
| USG% | 377/377 | 0.049 | 0.058 | 0.0002 | 0.0007 |
| TS% | 376/377 | 0.0005 | 0.0006 | 0.00005 | 0.0001 |
| FTr | 376/377 | 0.0005 | 0.0006 | 0.00003 | 0.00007 |
| Avg distance | 336/377 | 0.14 ft | 0.56 ft (Anderson 3TM, see below) | 0.0025 | 0.025 |
| 0-3 ft share | 160/377 | 0.0056 | 0.015 | 0.0078 | 0.038 |
| 3PA share | 377/377 | 0.0005 | 0.0005 | 0.00003 | 0.00005 |
| AST% | 375/377 | 0.050 | 0.077 | 0.0002 | 0.0054 |
| TOV% | 376/377 | 0.048 | 0.16 | 0.0002 | 0.0004 |
| TRB% | 376/377 | 0.048 | 0.064 | 0.0001 | 0.0004 |
| STL% | 377/377 | 0.047 | 0.050 | 0.00002 | 0.00005 |
| BLK% | 377/377 | 0.048 | 0.050 | 0.0005 | 0.0008 |

Why the remaining differences exist:
- **0-3 ft share.** Differences are one or two shots per player, landing on either side of the 3 ft line, with no
  bias (mean signed difference +0.00025). Basketball-Reference's shot locations differ slightly from the NBA
  feed for a few shots. The effect on the standardized value is at most 0.1.
- **Kyle Anderson 3TM.** Basketball-Reference's combined row (7.7 ft) isn't consistent with its own team rows
  (6.5, 9.1, 7.5 ft, which give 7.1 ft weighted by attempts); COURT DNA's pooled value is 7.14 ft.
- **2015-16 average distance** is offset from today's Basketball-Reference page by about 0.5 ft, but it matches
  the stored historical profiles (median z-diff 0.009). A constant offset cancels in season-relative
  standardization.
- **2002-03.** The NBA logs have only whole minutes that season, so team-relative rates differ by up to about
  0.25 and two players near 500 minutes qualify differently (John Salmons, Kenny Satterfield). Seasons with
  minute-and-second box scores (including 2025-26 and 2026-27) don't have this issue.

**End to end** (recomputed cohort, normalization and matches against the stored pool; the player's own
seasons excluded):

| Season | Qualified (stored / recomputed) | Same closest match | Mean overlap of top 10 | Score difference, p95 / max |
|---|---|---|---|---|
| 2025-26 | 377 / 377 | 372 / 377 | 9.90 | 0.07 / 0.37 points |
| 2015-16 | 350 / 350 | 340 / 350 | 9.84 | 0.07 / 0.78 |
| 2002-03 | 313 / 311 | 296 / 310 | 9.72 | 0.14 / 0.64 |

The normalization code was also run against the original Python step 3 on a synthetic season, by running
`analysis/step3_features_traits.py` itself (`tests/fixtures/style_step3_synthetic.json`). The z-scores agree
to nine decimal places and the qualified sets are identical.

## 4. The 2026-27 cohort and when matches open

Through November 28, 2026: 286 complete games, 484 players, **20 qualified** (most players have 17–21
games). Basketball-Reference, a day behind, showed 11.

Matches don't open as soon as one player qualifies. Profiles are standardized against the season's qualified
players, and early in a season those are only the heaviest-minute players, which distorts everyone's
standing. The backtest (`backtest()` in the harness) measures that distortion alone. It standardizes the same
season-to-date statistics twice, against the cohort qualified on that date and against the full-season
cohort, and compares the resulting matches:

| Date (2025-26) | Qualified | Median z-gap | Same closest match | Top-10 overlap |
|---|---|---|---|---|
| Nov 28 | 21 | 0.30 | 43% | 3.5 |
| Dec 15 | 160 | 0.11 | 46% | 6.2 |
| Jan 5 | 237 | 0.068 | 65% | 7.6 |
| **Jan 15** | **267** | **0.053** | **71%** | **8.2** |
| Feb 5 | 309 | 0.032 | 77% | 8.8 |
| Mar 10 | 351 | 0.021 | 90% | 9.3 |

2024-25 gives the same relationship (263 qualified on Jan 15: z-gap 0.051, 72%, 8.2). A pro-rated reference
cohort (scaling the 20/500 rule to the share of the season played) was tested and helped little: a z-gap of
0.079 in mid-December. The original rule was kept.

**Gate: Style Match opens when at least 265 players have qualified** (`STYLE_MIN_COHORT`), the smallest
qualified cohort of any historical season (1998-99), so no current profile is measured against a smaller
group than any historical one was. Until then the page shows the cohort's progress and the player's own
games and minutes. **The owner kept 265** (Nov 29, 2026). There's no manual switch: matches appear on the first refresh at
which 265 players qualify and every check passes. Each comparison then shows Provisional, games, minutes, the
data-through date and the last update time. The match timeline has one stop per snapshot from that night on.

## 5. Snapshots

- One snapshot for the night the gate opens, one for every Monday after it, and one for the latest complete
  night. Each has an id like `2027-2027-01-18-sm1`, which names the season, date and model version.
- Each snapshot is **rebuilt** from the games up to its date, with the cohort qualified by that date. A test
  checks that a snapshot built from only the games up to a date is byte-identical to that date's snapshot in
  the full build. NBA stat corrections are picked up when snapshots are rebuilt.
- Nothing is stored outside the cache, so recomputation is idempotent: the same games give byte-identical
  snapshots (tested). Duplicate rows are dropped before anything is summed (tested).
- In the 2025-26 replay, the gate opened on Jan 14, 2026 (268 qualified), giving 14 snapshots through Apr 12.

## 6. Refresh and failure behavior

- `loadStyle()` caches the whole season result in Next.js's shared Data Cache (`unstable_cache`) for six hours.
  After that, the next request triggers one recomputation and keeps getting the cached result in the meantime.
- **A failed recomputation never replaces the last result.** That's Next.js's documented stale-on-error
  behavior, read in `next/dist/.../unstable-cache.js`.
- **No partial nights.** A night is used only when every game on it is final, has both team box scores, has
  player points summing to the team score, and has play-by-play attempts for at least 98% of box-score FGA.
  A recent night that fails the check stops the data at the night before. An older game that still fails is
  left out and listed in `checks.excludedGames`.
- **Fallback test** (`style-match/fallback_scenario.sh`, synthetic source, cache shortened to 20 s):

| Step | Situation | Style Match shows |
|---|---|---|
| 1 | Source OK (v1, through Nov 26) | 7 qualified, through Nov 26 |
| 2 | New data published (v2, through Nov 28) | through Nov 28 on the next request |
| 3 | Source down, warm instance | through Nov 28 (kept) |
| 4 | New instance, source still down, same page and a never-rendered page | through Nov 28 (shared cache) |
| 5 | New instance, no cache at all, source down | page shows the existing "temporarily unavailable" state; no error |
| 6 | Source recovers | through Nov 28 again |

  An earlier run also showed the rule against partial nights working. When one synthetic game on Nov 27
  lacked play-by-play, the data stopped at Nov 26.

## 7. Galaxy (Player Map)

**Method validated; display deferred.** The Player Map's multi-season views place points on one fixed basis,
a principal-component fit on the historical pool. A current player's vector can be projected onto that basis
without refitting it. `sharedBasis()` and `projectVector()` in `lib/embedding.ts` do this, and a test confirms
historical coordinates are byte-identical (hash recorded before the change). The per-season maps fit each
season separately, so a 2026-27 map would be its own fit and needs no change to historical maps.

The current-season layer wasn't added to the map in this change. Its points would be empty until the cohort
gate opens (mid-January), and the Player Map page is the largest client component, so it's a separate change
best done once real points can be checked. Current profiles link to their historical matches and comparisons
instead.

## 8. Limitations

- Provisional: matches change with every game and as the cohort grows. Snapshots exist only once the gate has
  opened.
- The closest-match list is sensitive to small input differences, as the historical model always was: identical
  inputs reproduce identical results, but a 0.1 change in a rate can swap two close candidates.
- Statistical similarity is not an identical playing style. Defense beyond steals and blocks, off-ball value
  and quality of competition aren't measured.
- The QA replay route (`/qa/style/[season]/[player]`) and `?season=` on `/compare/history` work only outside
  production. They exist to check the feature end to end on a finished season.
