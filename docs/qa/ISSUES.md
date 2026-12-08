# COURT DNA 2.0 — issue tracker

The record of every reported issue: cause, affected components, change, regression tests, verification, limits.
**Read this before changing anything** so a fixed issue isn't reintroduced. After an environment restart, resume from
the last row marked *verified* here, not from memory of earlier runs. Only record test results from runs that
completed against the commit named in the row.

Status values: **Fixed and verified** · **Fixed, not fully verified** · **Partial** · **Blocked** · **Needs owner verification**.
"Verified" means reproduced, fixed and tested in a real browser at the stated sizes. Placeholders or fixtures alone never
count as visual verification of photos or real data.

**Every bug the owner finds (iPhone or otherwise) becomes a permanent regression test wherever technically possible**,
named in its row, and shown to fail on the code before the fix. Where a test isn't possible (for example the real iOS
keyboard), the row says so and why, and the item stays "Needs owner verification".

Suites: `docs/qa/*_qa.py` (Playwright/Chromium, touch emulation), `docs/qa/webkit_qa.py` (WebKitGTK), Vitest `tests/`.
Details and screenshots: `docs/qa/mobile-desktop-qa-report.md`, `docs/screenshots/court-dna-2/mobile-qa/`.

## Fixed issues (do not regress)

| # | Issue (reported) | Root cause | Components | Change | Regression tests | Verification | Limits |
|---|---|---|---|---|---|---|---|
| A | Featured comparison: portraits overlap the Style Match ring on phones (Dec 3) | Desktop 3-column grid kept at every width | `FeaturedMatchup.tsx`, `globals.css` | Phone layout: ring row on top, players side by side, fluid portraits, 2×2 presets | mobile_qa `[A *]` geometry, all 4 presets, 320–1440 | Fixed and verified (Chromium, WebKitGTK, preview real photos) | — |
| B | Upcoming games can't be opened on iPhone (Dec 3) | WebKit: `<tr class=relative>` isn't a containing block, so a standout row's stretched link covered the page | `DailyEdition.tsx`, `Scoreboard.tsx` | `transform` on the row; cards are real links; "awaiting result" after tip-off | webkit_qa hit-tests; mobile_qa `[B *]` finger taps | Fixed and verified (WebKitGTK, Chromium touch). iPhone check by owner | No physical iPhone here |
| C | Pages open partway down (Dec 3) | Next 16 animates scroll-to-top under CSS smooth scroll unless `data-scroll-behavior` is set | `app/layout.tsx` | `<html data-scroll-behavior="smooth">` | mobile_qa `[C *]`, webkit_qa nav | Fixed and verified | — |
| 4 | Opening menu/search moved the page | Panels in page flow | `Nav.tsx` | Overlays under the header | mobile_qa | Fixed and verified | — |
| 5 | Player Evolution "+8.8" collided at 320 | Forced single line | `PlayerEvolution.tsx` | Change wraps | mobile_qa layout audit | Fixed and verified | — |
| 6 | Larger text broke layouts (150/200%) | rem boxes beside non-wrapping text | several | caps, wraps, stacks | mobile_qa `[text …]` | Fixed and verified (Chromium text setting) | WebKitGTK can't set font size |
| 7 | Touch targets < 44px | — | ShotDna, ClosestMatches, Game DNA | 44px targets | mobile_qa audit | Fixed and verified | — |
| 8 | 200% text / Safari page zoom lost content on phones | rem spacing doubled with text | `globals.css` (`max-width:17.5em` mode), several grids | spacing in px, wrapping, stacking | mobile_qa 195/260 px, 200% 320/390 + taps | Fixed and verified (Chromium) | Needs owner check with Safari aA |
| 9 | Compare blank while loading | faint placeholders, no text | `compare/page.tsx` | title + status + visible placeholders | mobile_qa `[slow net]` | Fixed and verified | — |
| 10 | Tablet Game DNA header cut team names | name beside score from 640px | `game/[gameId]/page.tsx` | name above score below 1100px | mobile_qa `[game header *]` | Fixed and verified (preview real names) | — |
| 11 | Synthetic data could reach a deployment | `LIVE_DATA_BASE_URL` honoured everywhere | `lib/live/sources/llimllib.ts` | ignored in Production / non-https on Preview | `tests/liveSourceUrl.test.ts` | Fixed and verified | Vercel env not readable here |
| 12 | Search hid Damian Lillard; input slid under header (Dec 7) | list was a dropdown inside a scrolling, clipping panel | `Nav.tsx`, `PlayerAutocomplete.tsx` | inline list is the only scroller; panel sized to visual viewport | mobile_qa `[search *]`, webkit_qa | Fixed and verified (header search) | Real iPhone keyboard: owner |
| 13 | A swipe could open a player (Dec 7) | pick on `pointerdown` | `PlayerAutocomplete.tsx` | pick on `click` | mobile_qa swipe (fails on 63c5a26) | Fixed and verified (Chromium touch events) | Owner check on iPhone |
| 14 | Closing search lost scroll/focus | no restore | `Nav.tsx` | restore unless navigated | mobile_qa, webkit_qa | Fixed and verified | — |
| 15 | Shot tooltip showed Rim while Deep threes selected (Dec 7) | `hover ?? focus` precedence | `ShotDna.tsx` | most recent input wins | mobile_qa `[shots *]`, webkit_qa (fails on 63c5a26) | Fixed and verified | — |
| 16 | Live shots: 102 season shots under Dec 6 label (Dec 7) | old data kept while loading | `PlayerEvolution.tsx`, `LiveShotCourt.tsx` | per-key loading state, stale responses ignored, timeout | mobile_qa `[live shots]` (13 mismatches on 63c5a26) | Fixed and verified (fixture + preview Ingram) | — |
| 17 | Story portrait hard edge on phones (Dec 7) | headshot cut at chest above headline | `globals.css` `.story-photo` | bottom fade < 640px | mobile_qa/webkit_qa mask check | Fixed and verified for Ingram on preview | Other portraits: see #22 |

## Current pass (Dec 7, evening): priorities from the owner

| # | Issue | Status | Notes |
|---|---|---|---|
| 18 | Mobile team-logo badges beside team/season; no logo behind portraits on phones | In progress | Owner decisions: badge only on phones; all portraits with team context |
| 19 | Desktop watermark in open space beside the head | In progress | Owner decision: beside the head, away from the text |
| 20 | Search with the real mobile keyboard | In progress | |
| 21 | Search scrolling without accidental selection, every search box | In progress | |
| 22 | Shot-chart tooltips and game-specific data, every chart | In progress | |
| 23 | Natural portrait framing and fading, every portrait | In progress | |
| 24 | Preserve all earlier fixes | In progress | full suites + preview review |
