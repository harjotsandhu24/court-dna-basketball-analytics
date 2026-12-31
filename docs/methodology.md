# COURT DNA — Methodology

The technical reference behind COURT DNA's player comparisons, traits, and
visualizations. The in-app [How It Works](/methodology) page is the
plain-language version of this document.

## Data source

Player-season statistics from Basketball-Reference.com (via the Kaggle "NBA
Stats" dataset), covering NBA regular seasons **1996-97 through 2025-26**. COURT DNA
begins with 1996-97, the starting point for the historical advanced-stat
coverage used by this model (see `docs/data.md`); it is not all-time NBA
history.
Six primary tables are combined: `Advanced.csv`, `Per 100 Poss.csv`,
`Player Shooting.csv`, `Player Per Game.csv`, `Player Season Info.csv`,
`Player Career Info.csv`. Six supplementary tables are available in `raw/`
but not used in the core model. ABA/BAA-era rows are excluded by
construction.

## Canonical player-season rule

A player traded mid-season appears in the raw data as an aggregate row
(`2TM`, `3TM`, `4TM`, or `5TM`) plus one row per individual team. **The
aggregate row is the canonical full-season profile whenever one exists.**
Individual team rows are kept only in `data/team_stints.csv` for
team-history display, never used in any calculation — verified with James
Harden's 2025-26 season (`2TM`, 2,438 minutes) as a regression test.

18,254 raw in-range NBA rows − 3,685 individual-team rows absorbed into
1,782 aggregate rows = **14,569 canonical player-seasons**, with zero
duplicate `(player_id, season)` pairs.

## Qualification thresholds

Centralized in `analysis/config.py` / `lib/config.ts`.

| Tier | Threshold | Used for |
|---|---|---|
| Comparison pool | ≥ 500 minutes and ≥ 20 games | Candidate pool for similar players, Player Map |
| Profile page | ≥ 250 minutes | Gets a profile page; flagged "small sample" below the comparison bar |

A season under 250 minutes gets no profile page; between 250-499 minutes
(or under 20 games), it gets a page but is flagged and never used as a
comparison candidate.

## Features (12 total)

| Feature | Column |
|---|---|
| Scoring rate | `pts_per_100_poss` |
| Usage rate | `usg_percent` |
| True shooting % | `ts_percent` |
| Free-throw rate | `f_tr` |
| Avg. shot distance | `avg_dist_fga` |
| Rim attempt share | `percent_fga_from_x0_3_range` |
| Three-point attempt share | `percent_fga_from_x3p_range` |
| Assist rate | `ast_percent` |
| Turnover rate | `tov_percent` |
| Rebound rate | `trb_percent` |
| Steal rate | `stl_percent` |
| Block rate | `blk_percent` |

## Normalization

Within each season, restricted to that season's qualified pool: each
feature is winsorized at the 1st/99th percentile, then standardized
(z-scored) against that season only — never the full multi-season history,
since league environments shifted substantially over this window (e.g.
the three-point share of shots roughly doubled, 21% in 1996-97 to 42% in 2025-26). Small-sample rows are standardized
against the qualified pool's mean/std but never contribute to it.

## Similarity formula

Every feature counts the same (1/12) since Dec 30, 2026; a group's weight is its number of features out of 12. The former
group weights (20 / 10 / 25 / 20 / 10 / 15%) found a player's own next season in the top 5% less often on held-out seasons
(86.0% vs 87.4%, in every era, position and minutes band; `research/player_dna_v2/compare.py`).

| Group | Weight | Features |
|---|---|---|
| Scoring load | 17% (2/12) | `pts_per_100_poss`, `usg_percent` |
| Efficiency | 8% (1/12) | `ts_percent` |
| Shot profile | 33% (4/12) | `f_tr`, `avg_dist_fga`, `percent_fga_from_x0_3_range`, `percent_fga_from_x3p_range` |
| Playmaking / turnover style | 17% (2/12) | `ast_percent`, `tov_percent` |
| Rebounding | 8% (1/12) | `trb_percent` |
| Defensive activity | 17% (2/12) | `stl_percent`, `blk_percent` |

**Known limitations (documented Dec 30, 2026).** Each feature is winsorized at its season's 1st/99th percentile, which
flattens the most extreme seasons (Harden 2018-19 scoring: 48.2 standardized becomes 37.9); removing the cap (86.0% vs
86.0% top-5% retrieval) or soft compression (+0.2 points) made no measurable difference, so the cap stays. Features are
correlated: points per 100 possessions and usage r = .95; average shot distance r = -.90 with rim share and .90 with
three-point share, so scoring volume and shot location carry more weight than their nominal 1/12 each. Dropping usage
and average distance was worse (-0.9 points); a Mahalanobis (correlation-aware) distance raised top-1% retrieval but
lowered top-5% for exceptional, Big and short seasons and has no per-stat explanation, so neither was adopted
(`research/player_dna_v2/compare.py`).

```
weighted_RMS_distance = sqrt( Σ weight_i × (a_i − b_i)² / Σ weight_i )
Similarity Index = max(0, 100 − 20 × weighted_RMS_distance)
```

A score of 91 is 91/100 on this project's similarity index — not a 91%
probability two players are alike. Identical vectors score exactly 100;
the formula is symmetric. Awards, popularity, Hall of Fame status, draft
position, names, teams, and reputation never factor in.

Implemented in both `analysis/similarity.py` and `lib/similarity.ts`,
checked against each other for exact agreement on 32 real player-season
pairs in `tests/similarity.parity.test.ts`.

**Candidate filters**: self-match exclusion; other-seasons toggle (off by
default); season scope (all / same season / same era ±5 seasons); position
filter (Guard/Wing/Big).

**Explain the match**: "where they match / separate" text is template-based
(`lib/explain.ts`), chosen by each feature's weighted gap — no LLM, no
invented causal explanation.

## Percentile traits

Seven dimensions, each a weighted average of standardized features
converted to a season-relative percentile:

| Dimension | Components |
|---|---|
| Scoring | `pts_per_100_poss`, `usg_percent` |
| Efficiency | `ts_percent` |
| Playmaking | `ast_percent` (75%), `tov_percent` inverted (25%) |
| Rebounding | `trb_percent` |
| Defensive Activity | `stl_percent`, `blk_percent` |
| Rim Pressure | `percent_fga_from_x0_3_range`, `f_tr` |
| Perimeter Profile | `percent_fga_from_x3p_range`, `avg_dist_fga` |

## Archetypes

Assigned by an ordered set of deterministic rules against the seven
percentiles plus a position group (Guard/Wing/Big); first match wins,
`"Balanced {pos_group}"` is the fallback. No text generation. Two to three
trait tags per player-season are that season's highest-percentile
dimensions, worded `"<Level> <Dimension>"` from a fixed lookup.

## Court Print

A direct visualization of the seven trait percentiles: seven evenly spaced
spokes around 360°, each spoke's length equal to that dimension's
percentile, connected by a smoothed closed curve. Position-group hue
(Guard/Wing/Big) varies the color. Every element traces to a real number.

## Shooting Profile

Built from Basketball-Reference's shot-range breakdown (0-3 ft, 3-10 ft,
10-16 ft, 16 ft-3PT, 3-point). Not a location-based shot chart — the source
has no x/y shot coordinates, only attempt-share and FG% per range. Segment
width = share of attempts; color intensity = FG%.

## Cross-era comparison (Player Map "Compare across")

Every player-season is its own observation, keyed `playerId_season`. The
Player Map can compare the selected player-season against: the same season,
±5 seasons, ±10 seasons, or All seasons (1996-97 through the latest season). Relative
windows are centred on the selected season and clamped to the dataset.

**Cross-era normalization is the existing season-relative standardization
above** (Normalization): every feature is already a z-score against that
season's qualified players, so matching across seasons compares how far
each player sat from *their own* league environment, not raw production. No
further adjustment is applied. Limitation: this controls for league-wide shifts in
the 12 similarity features, but not for rule changes or role definitions
that change what a given z-score means; the dataset has no extra signal to
correct for those and none is invented.

Rules for the match list: one season per matched player; the selected
player's other seasons are excluded; observations missing any feature are
skipped; ties break by player id then season. The candidate pool is
qualified player-seasons only (>=500 MP, >=20 G).

The latest season (2025-26) is treated as complete: no in-progress flag
exists in the source, and its games-played distribution matches the previous
season (guarded by a test in `tests/crossEra.test.ts`).

## Player Map and PCA

Deterministic 2D PCA (`sklearn.decomposition.PCA`, fixed `random_state=42`)
on the same 12 standardized features, computed per season against that
season's qualified pool. For multi-season windows, the map instead
projects all qualified player-seasons onto one shared 2-component basis
(`lib/embedding.ts`) so points keep their positions as the window changes.
PCA is for visualization only — "most similar
player" highlighting uses the full similarity formula, never 2D distance.
Average variance explained by the 2 plotted components across all 30
seasons: **58.3%** (range 55.0%-61.1%).

## Build a Lineup

Lineup dimensions map onto the trait system (Passing & Creation =
Playmaking, Three-Point Shooting = Perimeter Profile, Attacking the Basket
= Rim Pressure, Rebounding, Defensive box-score signals = Defensive Activity, which
uses steal % and block % only), averaged across
the selected players (one to five) for the season chosen for each. "How Much
They Handle the Ball" is derived from a usage-rate z-score via a normal CDF
approximation (`lib/stats.ts`), not the same computation used elsewhere.
Positions (PG/SG/SF/PF/C) are user-assigned labels only and never enter the
calculation; the scores are summed in sorted order so any arrangement of the
same player-seasons gives identical results. If a selected player-season has
no value for a stat, that score is shown as "Unavailable" (never zero, never
averaged around). Small-sample seasons (at least 250 minutes but below the
500-minute / 20-game comparison cutoff) are averaged like any other season but
labeled, since their percentiles are measured against that season's qualified
pool, which they did not help set. Observations come from fixed threshold
rules on these averages -- never a win/loss prediction. The in-app
explanation is at `/methodology#lineup-scores`.

## Limitations

- Box-score statistics cannot capture every part of basketball —
  screening, spacing gravity, communication, and other off-ball value are
  not measured here.
- Steals and blocks are the only available defensive signals — an
  incomplete measure of defensive activity.
- A high Similarity Index reflects these 12 features only, not a claim
  that two players play alike in every respect.
- Style similarity is not a claim of equal player quality, and raw values
  from different eras are not necessarily directly comparable; Court DNA
  compares season-relative standardized traits.
- 1998-99 (lockout-shortened, at most 50 games) uses the same thresholds as
  every other season (≥500 minutes, ≥20 games). No proration is applied, so
  its qualified pool (265) is smaller than neighbouring seasons (about 310).
- Raw `avg_dist_fga` (and, less strongly, the 0-3 ft shot share) shows a
  level shift between 1999-00 and 2000-01 that is not explained by a change
  in three-point share. Whether it is a source/measurement difference or a
  league-environment change is not established. Within-season ordering is
  continuous across the boundary, and season-relative standardization
  neutralizes the level difference; no adjustment is applied and raw
  cross-season shot distance is not interpreted directly.

See `docs/limitations.md` for the complete list.

## Scoring version (Oct 2026)
No change. The Similarity Index still uses the same 12 features, weights, normalization, thresholds and candidate pool (`public/data/similarity_pool.json`, SHA-256 `b1d16cfaf9feb60974adb4f28dabd8d3b927c29d4c52a066f15ca92ca26c3b2e`, identical before and after the Oct 2026 shooting-profile work). The Shooting Profile and its zone selection are display-only. No supplementary or tracking data feeds any score, and there is no detailed comparison mode.


## Simulate and season honors (Oct 2026, Phase 10 revision)

Build a Lineup has a **Simulate** panel (82-game season, seven-game series, playoff bracket 1996–97 to 2025–26) driven by a model separate from the six lineup scores. It uses completed-season performance and is not a preseason forecast. A support check compares the lineup with the real teams the model was fitted on; unsupported lineups keep their assessment but win, series and title numbers are withheld (a session-only button can show them, marked not reliable). Bracket replays keep the real host for series that happened; for new matchups the better regular-season record hosts, then an uneven season series between two real teams, then a labelled assumption you can change (default: better point differential; not an official rule). Seeds are published seeds, shown for display only. Season honors appear on player-season pages and never feed similarity, scores or simulation. Method, sources, validation (RMSE and MAE separately, baselines, calibration, support-check results) and limits: `docs/model/validation_report.md`, `docs/model/source_log.json`, `docs/limitations.md`. Software tests: `docs/sim_software_tests.md`.

## Style Match scale: exhaustive check (Dec 3 2026)

The plain-language label and "more alike than N% of player-season pairs" come from `lib/styleMatchScale.ts`, a
percentile table drawn from 1,000,000 random pairs.

**Exhaustive check.** For the release audit, every unordered pair of different players among the 10,121 qualified
player-seasons was scored with the shipped model: 51,172,627 pairs.

| Percentile | Exhaustive | Table |
|---|---|---|
| p25 | 67.40 | 67.4 |
| p50 | 73.99 | 74.0 |
| p75 | 79.67 | 79.7 |
| p90 | 83.95 | 83.9 |

**Worked example.** Jason Kidd 2001-02 vs Kevin Durant 2007-08 scores 69.45.
- Exactly 31.84% of all pairs score lower.
- The site shows "More alike than 31%": the percentile is computed from the unrounded score and rounded down.
- A score of exactly 69 is above 30.22% of pairs.

The score itself and the 12-feature model are unchanged; the label only describes where a score falls.

**Three different scales.**
- Compare's Style Match (two whole seasons).
- DNA Daily's percentile match (one game against past seasons).
- The 0–100 stat bars (each player's percentile within his own season).

The Compare explainer and the Daily match's help text each say which one they are.
