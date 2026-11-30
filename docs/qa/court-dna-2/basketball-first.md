# Basketball-first redesign: QA (2026-11-29)

Screenshots: `docs/screenshots/court-dna-2/basketball-first/`. Desktop shots are 1440 px wide and phone shots 390 px. All were
taken on the protected preview with real data and real headshots.
- `vs-mockup-*.jpg` puts each approved mockup panel next to the built page.
- `before-after-*.jpg` compares with the version from earlier today.
- `motion-compare-swap-frames.jpg` shows the Swap transition, frame by frame (from a local build's video).

## Feature preservation

| Feature | Status | How it was checked |
|---|---|---|
| Historical player profiles, honors, shot charts, deep threes | unchanged | shot UI 111/111, reliability 83/83 |
| Historical Style Match model and comparisons | unchanged; only the presentation changed | Vitest 476/476 (similarity, explain, style parity fixtures) |
| Compare: season picker, swap, deep links, radar ("Style shapes"), both shot courts, phone A/B court selector, basic stats | kept | reliability suite (swap, retry, one-side failure), screenshots |
| Current-season Compare, Compare history | unchanged | |
| DNA Daily: scoreboard, My teams, date navigation, story rule, standouts, trends, matchups, freshness | kept; trends became cards and the scoreboard cards became links | screenshots; a11y suite |
| Game DNA: score, edge headline, performers, team comparison, periods, box score, pregame | kept; team comparison is now bars plus numbers and is still a table for screen readers | screenshots |
| Player Evolution: metric, window, scrubbing, keyboard, URL state, readouts, shots, game log | kept; the chart is drawn at its shown width | screenshots |
| Historical Style Match: 265 threshold, 20 games and 500 minutes, Provisional label, freshness, weekly snapshots | kept; the timeline names only weeks that change | QA replay screenshot, unit tests |
| Player Map: coordinates and projection, season, windows, filters, search, zoom, reset, keyboard, touch, list view | kept; side panel adds team, PTS/AST/3P% and Compare | reliability, a11y |
| Career Explorer: seasons, keyboard timeline, callouts, table | kept; new `/career` index | screenshots |
| Build a Five: add, replace, move, swap, remove, clear, restore, all simulation modes | kept | lineup 155/155, simulation 114/114 |
| Routes, query parameters, feature flags, production safeguards | unchanged (`/career` added) | |
| Historical data and formulas | unchanged: `public/data`, `analysis/` and `raw/` match `main` | `git diff origin/main`; `npm run verify:data` OK |

## Checks

| Check | Result |
|---|---|
| ESLint, `tsc --noEmit`, `next build` | pass |
| Vitest | 476 / 476 |
| Python | 13 failed and 18 errors, the same 31 as `main` (gitignored data files are missing in this checkout) |
| Lineup / reliability / shot UI / simulation / axe + perf / photos | 155/155, 83/83, 111/111, 114/114, 24/24, 57/57 |
| Horizontal overflow: 13 pages × 320/360/390/768/1024/1280/1440/1920 | 0 of 104 |
| Text at 200 %: Build a Five results and the header | no sideways scroll |

New issues this round that were found and fixed:
- Trending cards made a 953 px phone overflow. Their screen-reader labels escaped the scroller.
- The fifth nav link overflowed at 200 % text.
- Name accents touched the line above.
- Black-primary teams gave the Game DNA panel a grey glare.

Expected test updates:
- The nav now has five links.
- The Compare one-side failure check now waits for the kept side to finish loading before it checks it. This was a timing flake.

## Performance (local production build, images blocked, warm cache)

| Page | LCP desktop / phone | CLS desktop / phone | JS transferred desktop / phone |
|---|---|---|---|
| Daily | 3,232 ms (first request, cold data cache) / 132 ms | 0.011 / 0.027 | 301 / 163 KB |
| Game DNA | 160 / 116 ms | 0.022 / 0.038 | 295 / 157 KB |
| Evolution | 196 / 108 ms | 0.037 / 0.031 | 316 / 218 KB |
| Compare | 260 / 228 ms | 0 / 0.001 | 290 / 214 KB |
| Player Map | 144 / 104 ms | 0.001 / 0.008 | 303 / 195 KB |
| Career | 224 / 188 ms | 0 / 0.001 | 299 / 173 KB |
| Build a Five | 116 / 56 ms | 0.005 / 0.008 | 290 / 189 KB |

Headshots load lazily into reserved boxes (no layout shift). The large frames use the 1040×760 image, about 150–250 KB
each, and only on matchup and feature portraits.

## Motion

| Transition | Duration and easing |
|---|---|
| Photo fade-in | 200 ms |
| Lineup card add/swap/remove | 200 ms, scale 0.86 → 1 |
| Matchup and panel arrival | 220 ms, ease-out |
| Comparison bars | 220 ms (Framer, interruptible) |
| Career bar height | 200 ms |
| Evolution line | 200 ms tween |

All of these are off under `prefers-reduced-motion`.

## Not verified

- Safari/WebKit, real phones and a screen reader.
- Lighthouse on the protected preview.
- The live-off historical homepage was restyled but checked only on a local build, because the preview runs with live
  data on.
