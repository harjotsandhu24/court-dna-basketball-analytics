# Historical homepage (live data off): QA (2026-11-29)

This is the homepage visitors get when current-season data is off, which is the Production default. Screenshots are in
`docs/screenshots/court-dna-2/historical-home/` (`sheet-historical-home.jpg` shows before and after).

## What it shows

- **Masthead and search.** The search is first on the page at every width, beside the headline at 1,280 px and wider,
  below it otherwise.
- **Featured matchup** (the main visual): two color headshots on their teams' color fields, with the real Style Match
  score between them (the same `similarityIndex` the Compare page uses). Below that are "Where they match / differ"
  (the existing explanation templates) and both players' seven trait bars on the 0–100 within-season scale. A switcher
  covers four real comparisons: LeBron James vs Dwyane Wade (2008-09), Curry 2015-16 vs Durant 2013-14,
  Duncan 2002-03 vs Garnett 2003-04, and Nash 2004-05 vs Paul 2007-08. The bars animate between them, and
  "Open the full comparison" links to `/compare`. Every number is loaded from the season files at view time.
- **Tool tiles** for Compare, Player Map, Career Explorer and Build a Five (shared with DNA Daily).

No new metric or decorative chart was added, and nothing in the data or calculations changed.

## Verified on a real Vercel preview with live data off

Production and the Vercel project settings were not touched. A throwaway branch, `court-dna-2-live-off-check`, is
`court-dna-2` plus one test-only commit: a `.env` file with `LIVE_DATA_PROVIDER=off`. Vercel built it as an ordinary
Preview deployment. This branch must never be merged; delete it once you've reviewed it.

| Check | Result |
|---|---|
| `/` | historical homepage (no DNA Daily) |
| `/daily/…`, `/game/…`, `/players/…/current`, `/compare/current`, `/qa/style/…` | 404 |
| `/compare`, `/career`, `/galaxy`, `/build-a-five` | 200 |
| Headshots | all eight featured players loaded from the NBA CDN (`data-photo-source="nba"`) |
| Matchup switcher | scores 91, 82, 85, 75; photos and bars update |
| Search | typing "duncan" lists Duncan Robinson and Tim Duncan |
| Horizontal overflow at 1440 / 1024 / 390 px | 0 |

`/api/qa/headshots` answers 200 on this preview, as expected. It is blocked only when `VERCEL_ENV=production`, which a
Preview deployment never has.

## Bug found and fixed

On the Vercel-built, prerendered homepage the "Home" nav link wasn't marked as the current page. The server render
didn't match `/`, and React keeps server attributes during hydration. The nav now normalizes `/index` to `/` and checks
the browser's real path once mounted. Verified on the preview: Home is current on the live-off homepage, and Daily is
still current on the regular live preview.

## Safari / iPhone

Not possible here. Playwright's WebKit build is blocked by the network allowlist, no WebKit browser is installed, and
there is no access to a Mac or iPhone. The static feature review from the polish pass still applies: nothing here needs
more than Safari 16.4, which Tailwind 4 already requires. Before merging, open the live-off preview link in Safari on a
Mac or iPhone.

## Regression results (local production build, live data on)

| Check | Result |
|---|---|
| ESLint, tsc, `next build` | pass |
| Vitest | 476 / 476 |
| Lineup / reliability / simulation / shot UI / axe + perf / photos / motion | 156/156, 83/83, 114/114, 111/111, 24/24, 57/57, 19/19 |

The lineup suite once failed "top link 'Player Map' navigates to /galaxy". I clicked the link 30 times with the old
nav and 30 times with the new one: 1 failure with the old, 0 with the new. So this was an existing test timing gap,
not the nav change: the URL was read before Next's client-side navigation committed. The test now waits for the URL,
and it passed twice in a row afterwards.
