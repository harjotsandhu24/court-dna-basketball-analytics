# COURT DNA 2.0 — verification record

Branch `court-dna-2`, based on `281cdfa` (identical to the research snapshot; `origin/main` hadn't moved).
Runs were on 2026-11-28 (Pacific).

## Automated checks

| Check | Baseline (`281cdfa`) | Branch |
|---|---|---|
| `npm ci` | pass | pass (adds `hyparquet@1.33.0`, `hyparquet-compressors@1.1.3`, `server-only@0.0.1`) |
| `npm run lint` | pass | pass |
| `npx tsc --noEmit` | pass | pass |
| `npm test` (Vitest) | 386 / 386 | 428 / 428 (42 new, including the production-off switch; dates and DST, metrics and zero denominators, schema drift, duplicates, reconciliation, postponed / pending / OT, delays, team form excluding the previewed game, standouts and featured-story rules and fallback, trend non-overlap and thresholds, windows, quarter-score reconciliation, deep-three boundary, shot packing round trip, identity bridge, 429 / 403 / 5xx retry handling, route params, favorites parsing, search highlighting, status labels) |
| `npm run verify:data` | 11,635 files, 5,850,735 shots, OK | same |
| `python3 -m pytest tests` | 189 passed, 13 failed, 18 errors, 24 skipped | **Identical set of 31 test IDs** (diffed against the baseline log). Each one needs a git-ignored file that isn't in the repository; the table is below |
| `npm run build` | pass | pass |

## The 31 Python failures (present before the branch)

All 31 are `FileNotFoundError`s for git-ignored pipeline inputs or outputs (`.gitignore`:
`raw/*.csv`, `data/*.csv`, `data/*.json`). None is an assertion failure, and none touches code
this branch changed.

| Missing file | Tests | Produced by |
|---|---|---|
| `data/with_archetypes.csv` | 14 | `analysis/step4_archetypes.py` (needs steps 2–3) |
| `data/canonical_player_seasons.csv` | 10 | `analysis/step2_build_canonical.py` from `raw/*.csv` |
| `raw/Advanced.csv` | 2 | Kaggle "NBA Stats (1947-present)" (CC0), `scripts/prepare_raw.py` |
| `data/shot_location_summary.json` | 2 | `analysis/shot_import.py --parquet shotdetail.parquet` |
| `raw/Team Summaries.csv` | 1 | Kaggle dataset, as above |
| `data/source_manifest.json` | 1 | `analysis/step1_validate_source.py` |
| `data/galaxy_coords.json` | 1 | `analysis/step5_galaxy_pca.py` |

Per test:

| File | Test | Kind | Missing |
|---|---|---|---|
| `test_pipeline.py` | `test_one_canonical_row_per_player_season` | ERROR | data/canonical_player_seasons.csv |
| `test_pipeline.py` | `test_traded_player_aggregate_selection_real_example` | ERROR | raw/Advanced.csv |
| `test_pipeline.py` | `test_no_multi_team_double_counting` | ERROR | raw/Advanced.csv |
| `test_pipeline.py` | `test_nba_only_season_range` | ERROR | data/canonical_player_seasons.csv |
| `test_pipeline.py` | `test_qualification_thresholds` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_no_tiny_sample_in_qualified_pool` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_no_nan_or_inf_in_qualified_similarity_features` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_trait_percentiles_in_valid_range` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_deterministic_percentiles_and_archetypes_on_rerun` | FAIL | data/with_archetypes.csv |
| `test_pipeline.py` | `test_deterministic_pca_on_rerun` | FAIL | data/galaxy_coords.json |
| `test_pipeline.py` | `test_known_archetype_spot_checks[curryst01-2016-Primary Creator]` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_known_archetype_spot_checks[goberru01-2018-Defensive Anchor]` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_low_usage_low_turnover_shooter_not_mislabeled_creator` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_every_supported_season_exists` | ERROR | data/canonical_player_seasons.csv |
| `test_pipeline.py` | `test_qualified_similarity_features_are_complete_and_finite` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_qualification_thresholds_unchanged_for_every_season_including_lockout` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_standardized_values_have_unit_variance_per_season` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_percentile_traits_in_range_for_every_season` | ERROR | data/with_archetypes.csv |
| `test_pipeline.py` | `test_player_ids_are_stable_across_the_2000_boundary` | ERROR | data/canonical_player_seasons.csv |
| `test_pipeline.py` | `test_no_name_is_used_as_identity` | ERROR | data/canonical_player_seasons.csv |
| `test_pipeline.py` | `test_shot_band_totals_reconcile` | FAIL | data/with_archetypes.csv |
| `test_shot_bands.py` | `test_baseline_metadata_is_honest` | FAIL | data/with_archetypes.csv |
| `test_shot_bands.py` | `test_validation_passes_on_real_data_and_fails_on_injected_problems` | FAIL | data/canonical_player_seasons.csv |
| `test_shot_bands.py` | `test_changed_reviewed_value_fails` | FAIL | data/canonical_player_seasons.csv |
| `test_shot_bands.py` | `test_stale_reviewed_entry_fails` | FAIL | data/canonical_player_seasons.csv |
| `test_shot_bands.py` | `test_missing_reviewed_entry_means_new_deviation_fails` | FAIL | data/canonical_player_seasons.csv |
| `test_shot_bands.py` | `test_source_checksum_mismatch_fails` | FAIL | data/source_manifest.json |
| `test_shot_bands.py` | `test_validation_does_not_modify_reviewed_file_or_auto_approve` | FAIL | data/canonical_player_seasons.csv |
| `test_shot_locations.py` | `test_shipped_deep_threes_reconcile_with_the_per_shot_files_for_every_player_season` | FAIL | data/shot_location_summary.json |
| `test_shot_locations.py` | `test_season_baselines_include_deep_threes_and_sum` | FAIL | data/shot_location_summary.json |
| `test_sim_model.py` | `test_game_table_covers_every_season_and_reconciles_with_basketball_reference` | FAIL | raw/Team Summaries.csv |

To run them: download the Kaggle dataset into `raw/` (see `docs/data.md`, which has the checksum),
run `analysis/step1` to `step6`, and for the two shot tests run `analysis/shot_import.py` with the
shot-detail parquet.

## Historical data is unchanged

SHA-256 of every file under `public/data/` (13,857 files) and of `analysis/`, `raw/` and the test
fixtures (59 files) were recorded before and after: **byte-identical**. Tree hashes and
representative files (similarity pool, shot manifest, baselines, players index, season files) are
in `historical-hashes.json`. The similarity, shot-zone, simulation and parity tests pass unchanged.

## Browser QA (Chromium, existing suites, local production builds)

| Suite | Baseline | Branch |
|---|---|---|
| `reliability_qa.py` | 83 / 83 | 83 / 83 |
| `lineup_ui_qa.py` | 155 / 155 | 155 / 155 (see note) |
| `shot_ui_qa.py` (desktop + mobile court behavior) | 111 / 111 | 111 / 111 |
| `sim_ui_qa.py` | 114 / 114 | 114 / 114 |
| `a11y_perf_qa.py` (axe, desktop + phone) | 24 / 24 | 24 / 24 after fixes (removing the fixed background gradient let axe evaluate three pre-existing low-contrast inline links, now underlined) |

Changes made to the suites, all for intended changes: the nav labels (Daily, Compare, Player Map,
Build a Five), and home search now opens from the header's Search button. One lineup check
("refresh keeps the lineup") is timing-sensitive. It failed once on the baseline and once on the
branch when suites ran in parallel, and passed on both when run alone.

Final run after the pre-merge fixes: reliability 83/83, shot UI 111/111, sim 114/114, axe 24/24,
lineup 155/155 on re-run. Lineup's "refresh keeps the lineup" check failed once on each of the
baseline and the branch. It reloads right after adding players, which can beat the lineup's
debounced save. That's pre-existing test timing, not a regression.

## Pre-merge verification (Nov 28, evening)

- **Rights:** see `docs/live-data.md#rights-unresolved-blocks-public-release`. The NBA.com terms
  (§§1, 9) reserve a public, regularly updated statistics database and play-by-play depictions for
  express consent. This is unresolved, so it blocks public release.
- **Preview exposure:** unauthenticated requests to the branch preview redirect to
  `vercel.com/login` (checked through Google PageSpeed Insights). The preview isn't public.
- **Production default:** with `VERCEL_ENV=production` and no `LIVE_DATA_PROVIDER`, a production
  build serves the historical home (title "COURT DNA — Basketball Player Style Explorer", nav
  "Home"). `/daily/…`, `/game/…`, `/players/…/current`, `/compare/current`, `/players/from/…` and
  the shots API return 404, and the footer has no live link or attribution. Historical routes
  return 200.
- **Fallback:** `fallback.md`. Outages survive a new server instance using the shared last-good
  files; with no cached files, an explicit unavailable state; recovery on the next regeneration;
  a schema change pauses pages instead of showing wrong numbers.
- **Reduced motion and phones:** `fallback.md`. The timeline tween and compare bars are instant
  with reduced motion; 0 px overflow on every live route at 390 px.
- **Design:** `design-review.md`.

### Performance of the new pages

Lighthouse 12.6.1, mobile, simulated throttling, local production build reading the test-only
fixture source (4,800 player lines vs ~8,300 real). Medians of 3 runs:

| Route | Score | LCP ms | CLS | TBT ms | Script transfer KB |
|---|---|---|---|---|---|
| `/` (DNA Daily) | 99 | 1981 | 0.003 | 88 | 147 |
| `/daily/2026-11-25` | 98 | 1926 | 0.003 | 117 | 147 |
| `/game/…` (Game DNA) | 95 | 1671 | 0.002 | 194 | 149 |
| `/players/…/current` before the fix | 83 | 2649 | **0.246** | 112 | 160 |

The player-page shift (the follow button moving when the display font loaded) was fixed:
re-measured with the same throttled layout-shift probe, it's 0.000.

Real preview, real data, this Chrome (desktop, unthrottled; the preview can't be run through
Lighthouse or PageSpeed because it's behind Vercel login):

| Route | TTFB ms | FCP / LCP ms | CLS | HTML transfer |
|---|---|---|---|---|
| `/` | 31 | 124 | 0 | 14 KB |
| `/game/0022600298` | 30 | 128 | 0 | 10 KB |
| `/players/1628983/current` | 30 | 116 | 0 | 10 KB |

Pages are served from the regenerated (ISR) cache, which is why TTFB is ~30 ms. The shot chart's
first load took 2.06 s, because the API reads the play-by-play on its first request; it plotted
244 of 244 attempts, matching the box scores.

## Live data on the Vercel preview (real data, Chrome)

- `/`: Saturday Nov 28 edition, real scores and statuses (in progress → final, "box score
  pending" for a game that had just ended), a featured story computed by the disclosed rule,
  standouts, trends, and freshness ("Source last published 11:07 PM ET; checked 11:11 PM ET").
- `/game/0022600298`: period scores shown only because they reconcile (BKN 118 = 39+34+23+22),
  team comparison, sortable box scores with "PTS vs avg (n)".
- `/players/1629632/current`: shot chart plotted 136 / 136 attempts for the last 10 games,
  matching box-score FGA. Keyboard on the DNA Timeline: ←, Home and End move the selection, and
  the readout, game log and URL (`?metric=…&window=…&game=…`) follow. A shared URL reopens the
  same metric and window.
- Favorites: starring a team stores `{"teams":["1610612753"]}` under `courtdna:favorites:v1`;
  "My teams" filters to that game; removing it shows the no-favorites explanation.
- No horizontal page scroll at 320, 360 and 390 px on `/`, `/game/…`, `/players/…/current`,
  `/compare/current`, historical `/compare?a=jamesle01_2009&b=wadedw01_2009` and `/galaxy`.
  Wide tables scroll inside labeled regions.
- Source outage (reproduced locally, where the data host is unreachable): every live route
  returns 200 with the explicit "Scores are temporarily unavailable" state and the historical
  links. No error page.

## Performance (Lighthouse 12.6.1, mobile, simulated throttling, local production builds)

Medians:

| Route | Runs (base / new) | Score | LCP ms | CLS | TBT ms | Script transfer KB |
|---|---|---|---|---|---|---|
| `/build-a-five` | 7 / 7 | 95 → 93 | 2816 → 2849 | 0.004 → 0.003 | 156 → 180 | 227 → 183 |
| `/player/jamesle01/2009` | 3 / 3 | 72 → 73 | 3836 → 3747 | 0.001 → 0.001 | 638 → 636 | 234 → 221 |
| `/compare?a=jamesle01_2009&b=wadedw01_2009` | 3 / 3 | 68 → 79 | 3888 → 3862 | 0.256 → 0.001 | 334 → 421 | 211 → 207 |
| `/methodology` | 3 / 3 | 96 → 96 | 2480 → 2620 | 0.017 → 0.006 | 203 → 147 | 196 → 158 |
| `/galaxy` | 3 / 3 | 77 → 92 | 2862 → 2848 | 0.248 → 0.025 | 280 → 196 | 228 → 186 |

- **CLS fix.** The footer used to sit in the first screen while client pages loaded and then jump
  down (0.25 on Compare and the Player Map in the baseline). `main` now reserves the first screen.
- **No LCP or first-load JS regression over 10%** on existing routes. LCP medians are within ±6%,
  and script transfer is lower on every route measured.
- **The new homepage is server-rendered** with no D3, simulation or Galaxy code. Its first-load
  scripts are the shared chunks plus the scoreboard. It couldn't be measured locally with data
  (the data host is unreachable from this environment), and Lighthouse can't be driven on the
  preview from here. Measuring `/`, `/game/…` and `/players/…/current` on the preview is a
  remaining owner check.
- Field INP isn't available: there's no real-user data for a preview.

## Not verified

- WebKit / Safari and real iOS/Android devices.
- A screen reader (NVDA / VoiceOver).
- Windows high-contrast mode.
- 200% zoom on the live pages.
- Lighthouse on the preview itself (it's behind Vercel login).
- Field INP (there's no real-user data for a preview).

Reduced motion was verified in Chromium with emulated `prefers-reduced-motion`, not with an OS
setting on a device.
