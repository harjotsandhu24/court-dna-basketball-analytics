# Season Shooting DNA (Phase C)

Owner-approved Dec 15, 2026 (preview only; PR #1 open, production unchanged). Shot Patterns, Shooting Identity,
Shooting Evolution and Game Shooting DNA. Across Eras, current-season historical matching (Phase D) and historical names
for single games are **not** built.

## Shot Patterns (frozen Phase B method)

`scripts/build_shot_patterns.py` reproduces the method validated in Phase B; its constants must not change without a new
validation round.

- **Pool:** qualified seasons (500+ minutes, 20+ games) with 200+ located shots, 1996-97 to 2025-26: 8,990 seasons.
- **Features:** where he shot (3 ft cells, left and right merged, every shot under 4 ft in one rim cell, shares smoothed by
  0.2 and square-rooted) plus attempts per 36 minutes in seven model zones (square-rooted, weight 0.35). Euclidean distance.
- **Shooting percentile:** 100 x (1 - F(d)); F = distances of tuning players (crc32("phaseB" + id) % 10 < 6) to their own
  adjacent season, 8,052 pairs, as 101 quantiles. Rebuilt quantiles match the Phase B scratch values within 0.0003.
- **Who gets a match:** qualified seasons with 300+ located shots (the approved Shooting DNA comparison minimum): 7,499.
  Matches are other players; the list names the closest season, then the closest seasons of two other players.
- **Bands (provisional, unchanged):** 90+ very similar, 75-89 similar, 50-74 loosely similar, under 50 "No close
  shooting-pattern match among qualified seasons in COURT DNA" with the nearest season for reference only.
- **Reproduced Phase B results** (`tests/shotPatterns.test.ts`): Thompson 2015-16 -> Hield 2018-19 (71st), Harden 2018-19
  -> Maxey 2024-25 (44th), Curry 2015-16 -> Porter Jr. 2025-26 (54th), Lillard 2019-20 -> Wembanyama 2024-25 (26th),
  Antetokounmpo 2019-20 -> Collins 2019-20 (18th), O'Neal 1999-00 -> Bogut 2009-10 (65th), Jokic 2023-24 -> Sengun
  2023-24 (85th), Bryant 2005-06 -> McGrady 2005-06 (71st), Durant 2013-14 -> Irving 2012-13 (80th).
- **Explanations** (`explainMatch`, display only): shared tendencies (both 1.3x+ their own league's share and 5%+ of their
  shots), the two biggest zone gaps (3+ points), shot volume (similar within 10%). Accuracy is a separate table (zones
  where both took 75+ shots). Assisted shares are **not** in the match or its explanation.

Zones shown to fans are the site's court zones everywhere: rim 0-3 ft, short 3-10 ft, mid 10-16 ft, long two, corner three
(at most 9.2 ft above the hoop, as in Shooting DNA V1), above-the-break three, deep three (30+ ft). The model's internal
zones (corner at 8.7 ft) and its 0-4 ft rim cell are part of the frozen method only.

## Shooting Identity

Measures against the season's players with 300+ located shots (the V1 group): shots per 36, each zone share, three-point
share, mid-range share (10 ft to the line), deep share of threes (only with 200+ threes; heaves included and said),
corner share of threes (50+ threes), and the share of made twos that were unassisted (Basketball-Reference season totals;
wording says exactly that and never implies isolation or catch-and-shoot). Facts at or beyond the 90th / 10th percentile,
at most one per kind of shot and four in all; otherwise the clearest tendencies (75th+); otherwise none. The V1 summary
stays in full under "His shot mix". The season in progress keeps V1 only (its own cohort rule).

## Shooting Evolution

Every season with a shot file plus seasons COURT DNA holds only as a box score (named, no shot data); nothing skipped.
Nine measures. Each bar has a 95% sampling range and the league share. Seasons under 100 located shots or not qualified are
drawn faint and named, and never used to call a change. A change is named when it is 5+ points of his shots (2+ shots per
36) and 3+ standard errors. The proposal's Brook Lopez chart skipped 2011-12 (5 games, box score only), 2013-14 (17 games)
and 2021-22 (13 games) because it used only the matching pool; all three are now shown and labelled. 2026-27 is added,
dashed, from the season-in-progress payload (live flag only).

## Game Shooting DNA (own season only)

`lib/gameShooting.ts`. Seven-zone counts tonight against his located shots in his games **before** this one (default) or,
labelled "Whole season", every other game. Statistic: G-squared from his usual mix (smoothed with 5 shots of the league
mix). Reference: 2,000 seeded simulations of an ordinary night with tonight's shot count, drawing his usual mix from its
Dirichlet posterior and the night's mix around it with kappa = 40 (normal night-to-night variation). Unusual: p < 0.05.
No verdict under 8 located shots or under 50 baseline shots in 3+ games.

Validation (2026-27 regular season through Dec 13; players split by name hash; kappa chosen on one half from 30/40/45/60/
100, checked on the other):

| Baseline | Half | Nights | Flagged | 8-11 shots | 12-15 | 16-19 | 20+ | Base 50-149 | 150-299 | 300+ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Before the game | tuning | 1,614 | 5.5% | 5.2% | 5.6% | 4.5% | 7.4% | 6.2% | 4.6% | 4.2% |
| Before the game | check | 1,114 | 5.5% | 5.3% | 6.8% | 5.1% | 3.2% | 5.6% | 5.8% | 2.6% |
| Whole season | tuning | 2,132 | 5.3% | 5.4% | 4.6% | 6.0% | 5.9% | 5.6% | 5.6% | 4.7% |
| Whole season | check | 1,551 | 4.8% | 5.0% | 4.3% | 6.0% | 4.0% | 5.7% | 4.6% | 4.5% |

A plain test without night-to-night variation flagged 12.1% (24% of 20+ shot nights), which is why kappa is needed.
`tests/gameShooting.test.ts` re-checks the TypeScript implementation on the held-out half (1,114 nights). Small bands
(20+ shots, 300+ baseline shots) hold 21-100 nights each, so their rates are noisy. The overall Game DNA match is unchanged.

## Data rights

Every output is derived from the historical shot locations already served from `public/data/shots/` (rights unresolved,
`docs/data.md`) and, for 2026-27, from current-season data behind the live flag (off in production). Nothing here is
cleared for public release.
