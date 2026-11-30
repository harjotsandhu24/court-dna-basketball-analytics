# Final polish pass: QA (2026-11-29)

Screenshots: `docs/screenshots/court-dna-2/final-polish/`. The 390, 1024 and 1440 px shots come from the protected
preview, with real data and real headshots. The `production-off-home-*` shots come from a local build set up like
production (see below).

## What changed

| # | Page | Change (no statistic, scale, data file or URL changed) |
|---|---|---|
| 1 | DNA Daily | Larger portrait standing on a team-color field, a larger headline, and the story text centered beside it. The chart moves below the story under 1,280 px so neither is cramped. |
| 2 | Compare | Portraits no longer sit in frames of their own: the cut-outs stand on one continuous team-color field per side. Below 1,280 px each side stacks (portrait, then name). |
| 3 | Player Map | Dots are larger and brighter. With a player selected, other dots step back to 72%, his matches get bigger dots with a light rim, and he gets an orange ring. Coordinates, links and filters are unchanged. |
| 4 | Build a Five | The card leads with "What this group does most": the three highest of its six existing scores, plus the first observation. All six bars, the method link and all observations sit under "All six scores and observations". |
| 5 | Game DNA | The team comparison now leads with shooting (larger bars and numbers); the counts follow, smaller. Bars still start at zero. |
| 5 | Player Evolution | Single games are quiet dots and the rolling window is a bold line with a soft fill. The selected window value is tagged above both points. Gridlines are lighter. The scale is unchanged. |
| 6 | Career Explorer | A ‹ › stepper shows the selected season and "Season n of N". Both ends of the strip fade while there is more to scroll. Keyboard arrows still work, and the selected season stays in view. |
| 7 | Style Match | One line of match stretches ("James Harden 2015-16, Jan 14–Jan 26 → LeBron James 2010-11, Feb 2 → …"); choosing one jumps to it. Below it, a row of dots with dates only where something happens, and a sentence for the selected week. Every snapshot is still a button. |

## Motion (`docs/qa/motion_qa.py`, 19/19)

These checks run twice, once with normal motion and once with reduced motion:
- Compare bars settle on the new player's values.
- Two quick swaps in a row (an interrupted transition) end in the original order, with the bars matching the data.
- A new Build a Five card uses its 200 ms pop, or no animation when reduced.
- The Career stepper and the arrow keys move the same selection; focus stays on the control used, and the selected season scrolls into view.

With reduced motion, the matchup arrival and the photo fades compute to no animation. The Swap transition is also shown
frame by frame in `basketball-first/motion-compare-swap-frames.jpg`.

## Intermittent tests: root causes and fixes

Each fix below makes the test wait for the right thing instead of relying on a rerun. All three suites passed three
runs in a row after the fixes.

| Test | Cause | Fix |
|---|---|---|
| Simulation: "explanation attached to its number … sits directly below it" | The results card was still in its entrance transition, so three bounding-box reads came from different frames. | Wait until no animation is running, then measure once. |
| Lineup: "refresh keeps the lineup" | After a reload the saved lineup is restored asynchronously (validated, then season files fetched), so the spots were sometimes read while still empty. | Wait until the PG spot is filled and the restoring note is gone. |
| Reliability: "a failed download on one side … keeps the other player" | The injected failure is instant, so Player 2's error could appear while Player 1's file was still downloading. | Wait for Player 1 to finish before checking it. |

The product behaved correctly in all three cases; each was a timing assumption in the test.

## Safari

WebKit could not be installed in this environment: Playwright's browser download host is blocked by the network
allowlist. Instead I compared the features the redesign uses with Safari support:
- `color-mix()` needs Safari 16.2.
- Container units (`cqw`) and `overflow-x: clip` need Safari 16.
- Masks ship with `-webkit-` prefixes.
- `ResizeObserver` and `aspect-ratio` are supported.

Tailwind 4 already requires Safari 16.4 or later, so the redesign adds no new requirement. This is a static review, not
a test in a real Safari.

## Production-off homepage

I built and started the app locally with `VERCEL_ENV=production` and no `LIVE_DATA_PROVIDER`, which is how Production
is configured. Results:
- `/` is the historical homepage.
- `/daily/…`, `/game/…`, `/players/…/current`, `/compare/current`, the QA replay route and `/api/qa/headshots` all return 404.
- `/compare`, `/career`, `/galaxy` and `/build-a-five` return 200.
- No horizontal overflow at 390, 1024 or 1440 px.

Headshots can't load from this sandbox, so those screenshots show the team tiles. A Vercel preview with live data off
would need a Preview environment variable changed, which I left alone.

## Results

| Check | Result |
|---|---|
| ESLint, tsc, `next build` | pass |
| Vitest | 476 / 476 |
| Lineup, reliability, simulation, shot UI, axe + perf, photos, motion | 156/156, 83/83, 114/114, 111/111, 24/24, 57/57, 19/19 |
| Horizontal overflow, local build, 13 pages × 8 widths (320–1920 px) | 0 of 104 |
| Preview overflow at 390/1024/1440 for every captured page | 0 |
| Historical data vs `main` | unchanged |
