# COURT DNA 2.0 — verification record

Branch `court-dna-2`, based on `281cdfa` (identical to the research snapshot; `origin/main` hadn't moved).
Runs were on 2026-11-28 (Pacific).

## Automated checks

| Check | Baseline (`281cdfa`) | Branch |
|---|---|---|
| `npm ci` | pass | pass (adds `hyparquet@1.33.0`, `hyparquet-compressors@1.1.3`, `server-only@0.0.1`) |
| `npm run lint` | pass | pass |
| `npx tsc --noEmit` | pass | pass |
| `npm test` (Vitest) | 386 / 386 | 425 / 425 (39 new: dates and DST, metrics and zero denominators, schema drift, duplicates, reconciliation, postponed / pending / OT, delays, team form excluding the previewed game, standouts and featured-story rules and fallback, trend non-overlap and thresholds, windows, quarter-score reconciliation, deep-three boundary, shot packing round trip, identity bridge, 429 / 403 / 5xx retry handling, route params, favorites parsing, search highlighting, status labels) |
| `npm run verify:data` | 11,635 files, 5,850,735 shots, OK | same |
| `python3 -m pytest tests` | 189 passed, 13 failed, 18 errors, 24 skipped | identical. Every failure and error needs git-ignored raw data (`raw/*.csv`, `data/*.csv`, the shot parquet) that isn't in the repository; none is related to this branch |
| `npm run build` | pass | pass |

## Historical data is unchanged

SHA-256 of every file under `public/data/` (13,857 files) and of `analysis/`, `raw/` and the test
fixtures (59 files) were recorded before and after: **byte-identical**. Tree hashes and
representative files (similarity pool, shot manifest, baselines, players index, season files) are
in `historical-hashes.json`. The similarity, shot-zone, simulation and parity tests pass unchanged.

## Browser QA (Chromium, existing suites, local production builds)

| Suite | Baseline | Branch |
|---|---|---|
| `reliability_qa.py` | 83 / 83 | 83 / 83 |
| `lineup_ui_qa.py` | 155 / 155 | 155 / 155 |
| `shot_ui_qa.py` (desktop + mobile court behavior) | 111 / 111 | 111 / 111 |
| `sim_ui_qa.py` | 114 / 114 | 114 / 114 |
| `a11y_perf_qa.py` (axe, desktop + phone) | 24 / 24 | 24 / 24 after fixes (removing the fixed background gradient let axe evaluate three pre-existing low-contrast inline links, now underlined) |

Changes made to the suites, all for intended changes: the nav labels (Daily, Compare, Player Map,
Build a Five), and home search now opens from the header's Search button. One lineup check
("refresh keeps the lineup") is timing-sensitive. It failed once on the baseline and once on the
branch when suites ran in parallel, and passed on both when run alone.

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

WebKit / Safari and real iOS/Android devices, a screen reader (NVDA / VoiceOver), Windows
high-contrast mode, 200% zoom on the live pages, and Lighthouse on the preview itself.
Reduced-motion behavior is implemented through the existing global CSS rule, Framer Motion's
`reducedMotion="user"`, and the tween hook's `useReducedMotion` check. It was code-reviewed but
not toggled at OS level in a browser here.
