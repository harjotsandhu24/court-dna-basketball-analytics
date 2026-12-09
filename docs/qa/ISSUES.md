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

## Pass 4 (Dec 7, evening): owner's priorities

Acceptance criteria were written before implementation:
- **Logos on phones:** under 640px, no logo is drawn behind any portrait. Every portrait with team context has an era-correct team badge beside the team/season line it already shows, or in its team section's heading or roster list (pregame trends, home lineup court). Traded-mid-season "2TM" lines have no single logo.
- **Logos on wider screens:** the faint logo sits in the open strip beside the head, on the side away from the text (the right-hand player of a pair uses the right side). It's sized from the frame's proportions so it never overlaps the head. Portraits drawn under 96px get no logo, only the badge.
- **Search:** every search box (header, Compare ×2, Player Map, Shot Profiles, Career, Build a Five slots, Compare history, opponents) uses the shared component.
  - Its list must be fully reachable and tappable at the visible screen position, and fit the space above a keyboard.
  - A swipe never selects; a tap does.
- **Shot charts:** for every zone, filter and input method, the highlight, tooltip, details and accessible description agree. A switched season or game never shows the previous data.
- **Portraits:** no portrait ends on a hard line in the middle of a card. Checked with real photos at phone and desktop sizes.

| # | Issue | Root cause | Components | Change | Regression tests | Verification | Status |
|---|---|---|---|---|---|---|---|
| 18 | Phones: logo behind portraits mostly hidden by the head; no badge beside most team lines | One treatment (big faint logo centred behind the head) at every size | `PlayerPhoto.tsx`, `globals.css`, ~17 call sites, new `SeasonTeamBadge.tsx` | Hidden under 640px. `TeamLogo` badge beside the team/season line everywhere (list in commit d8b9438) | mobile_qa `[logos 320/390]` across 9 routes; webkit_qa `[webkit 470]` logos | Fixture (local) + preview with real photos at 390 (home, Compare, profile, Player Map, Player Evolution, Career, Game DNA) | see section *Status* |
| 19 | Desktop: logo should sit in open space, not behind the head | Same | `lib/portraitLogo.ts` (`logoBesideHead`), `PlayerPhoto.tsx`, `TeamWatermark` placement | Logo square in the strip beside the head; side prop; none under 96px drawn width (container query) | `tests/portraitLogoBeside.test.ts` (head clearance, 4 frames × 2 sides); mobile_qa `[logos 1280]`; webkit_qa `[webkit 1280]` | Preview 1280 real photos: featured pair, story, profile | see *Status* |
| 20 | Search with the real phone keyboard | Floating dropdowns were up to 288px tall regardless of the visible space | `PlayerAutocomplete.tsx` | Dropdown height is the visual-viewport space below the input, refitted on keyboard and scroll changes | mobile_qa `[search boxes 420]` (keyboard-height viewport) | Chromium with a shorter viewport only | **Needs owner verification** (a real iOS keyboard can't be simulated here) |
| 21 | Swipe/scroll without accidental selection, every search box | Same root cause as #13 (shared component) | all search boxes | covered by #13 | mobile_qa `[search boxes 844/420]` Compare ×2, Player Map, Shots, Career, Build a Five | Chromium touch events | see *Status* |
| 22 | Shot tooltips and game-specific data, every chart | Shot Profile fixed in #15; the current-season chart already shared one state for hover and focus | `ShotDna.tsx`, `LiveShotCourt.tsx` | none needed beyond #15/#16 | mobile_qa: tooltip-vs-details for every zone × All/Made/Missed (2 players); current-season precedence; out-of-order responses | Chromium: 90 zone checks over 5 players, rapid season switching on /shots equals a direct load. Preview: Ingram Dec 6 = 21 of 21 FGA | see *Status* |
| 23 | Natural portrait framing and fading | Only the phone story portrait ended mid-card (#17); the rest stand on a card edge or in their own tile | — | none beyond #17 | mobile_qa/webkit_qa mask check | Preview real photos at 390: home, Compare, profile, Player Map, Game DNA, Player Evolution, Career, story at 320/375/390/430 | see *Status* |
| 24 | Preserve earlier fixes | — | — | — | all suites | see *Status* | see *Status* |

### Status (commit 97e328a; app code identical to 6514783)
Runs that completed against this code (local build of 6514783, live data on, synthetic fixture; live data off for `_off`):
- **mobile_qa:** 458/458 (complete rerun after an environment restart interrupted the first run).
- **webkit_qa:** 78/78.
- **Feature suites:** release 168/168, final 98/98, polish 53/53, photo 85/85, showcase 25/25 (off 25/25).
- **Interaction and data suites:** lineup_ui 156/156, reliability 83/83, sim_ui 114/114, shot_ui 111/111, pregame 35/35, evolution 72/72.
- **Motion and accessibility:** motion 19/19, a11y_perf 24/24 (off 24/24).
- **Unit and lint:** Vitest 604/604; lint clean.

Preview with real data and photos (https://court-dna-basketball-analytics-mt52zucq5-harjot-sandhu.vercel.app): an in-page check of 11 pages at 320, 375, 390, 430, 768, 1024 and 1440. It covered:
- sideways scroll, controls off screen, broken images, synthetic names;
- the badge and logo rules;
- the featured comparisons' overlap.
Results are in the final report.

| # | Status | Why not more |
|---|---|---|
| 18 | Fixed and verified | Checked with real photos on the preview at phone sizes; automated in Chromium and WebKitGTK |
| 19 | Fixed and verified | Real photos at 1280 inspected: featured pair, story, profile. Head clearance is computed from the measured NBA face geometry; a photo whose head sits off-centre could come closer, which the strip check would catch |
| 20 | **Needs owner verification** | The list fits a shorter visual viewport in Chromium. A real iOS keyboard (and Safari's scroll-into-view when focusing) can't be simulated here |
| 21 | Fixed and verified (Chromium touch events) · **Needs owner verification** on iPhone | WebKitGTK can't dispatch touch swipes |
| 22 | Fixed and verified | — |
| 23 | Fixed and verified for the portraits that exist today | Current-season Style Matches unlock at 265 qualified players (124 today), so those portraits can't be seen yet |
| 24 | Fixed and verified | — |

Lessons kept:
- **The fixture hides real-data problems** (team names in #10, missing logos for synthetic teams). Final visual checks always use the preview with real data.
- **One shared component means one fix,** but every place that uses it gets its own test (#21).
- **An old test can encode an old design** ("logo large and behind the player"). When the owner changes a decision, the test is rewritten to the new rule, not deleted.
- **Lazily loaded sections** (home Career showcase) need the audit to scroll them into view and wait before judging.

## Pass 5 (Dec 8): final refinements

Acceptance criteria were written before any change:
- **Desktop logos (owner's new direction; replaces #19):** on screens 640px and wider, a larger, recognizable logo sits behind the portrait. It is anchored to the side away from the text (the right-hand player of a pair uses the right side).
  - The logo is 30–62% of the frame's width, with at least half of it beside the head.
  - It sits above the waist, at 25–50% opacity. The player stays in front.
  - Phones keep the badge only (#18). Portraits under 96px keep the full-color badge.
  - The team is always the season's own team, even with a modern photo.
- **Portraits:** the DNA Daily story shows Scottie Barnes's full shoulders and upper chest at every width, with no side crop. Every story frame keeps the headshot's own 1040×760 shape.
- **Shot charts:** a finger tap inside any drawn zone, including Deep Threes at the corners and bottom, selects that zone. Lines, dots and the tooltip are never what is hit.
- **Copy:**
  - No visible page uses unexplained analytics jargon (bare percentiles, "qualified", "player-season pairs", "Similarity Index", "provisional", "fitted model" and so on). The Methodology page and "How it works" panels keep the detail.
  - The game match leads with the insight ("Barnes played most like 2021-22 DeMar DeRozan."). Its number is explained in words.
  - The ranking ("closest of 10,116 seasons") and the strength ("closer than 89% of games…") stay distinct.

| # | Issue | Root cause | Components | Change | Regression tests | Status |
|---|---|---|---|---|---|---|
| 25 | Barnes's shoulders cropped on DNA Daily (desktop) | The story frame was taller than the headshot (26:25 vs the photo's 1040:760), so `object-fit: cover` trimmed both sides; at 1280 that cut through the shoulders | `DailyEdition.tsx` story photo; `PlayerPhoto` `fill` frame aspect | Frame uses the photo's own 1040:760 shape; masked/ESPN placement uses the same aspect | `tests/portraitLogoBeside.test.ts` (fails on the old code); photo_qa/mobile_qa portrait checks | see Status |
| 26 | Desktop logo: larger, behind the portrait on the side away from the text | New owner direction (Dec 8) | `lib/portraitLogo.ts` `logoBehindSide`, `PlayerPhoto.tsx`, story `TeamWatermark`, `globals.css` opacity | Square logo anchored 2% from its side, up to 62% of frame width / 60% of height, opacity ×2.2 (max 0.5) | `tests/portraitLogoBeside.test.ts`; final_qa, mobile_qa `[logos *]`, webkit_qa rewritten to the new rule | see Status |
| 27 | Deep Threes tap area on iPhone | Not reproduced: in Chromium touch emulation and WebKitGTK every point of every zone hits the drawn zone (only points on a boundary line differ). Possibly iOS-specific | `ShotDna.tsx`, `LiveShotCourt.tsx` | none (no cause found) | new `docs/qa/shot_touch_qa.py`: grid hit test + real finger taps at 17 interior points, 320/375/390/430/1280, Shot Profiles, profile, Compare, Player Evolution; WebKit grid | see Status |
| 28 | Analytics copy not understandable for everyday fans | Copy described the method ("percentile of our reference games", "qualified seasons") instead of the insight | `PlayedLike.tsx`, `GamePlayedLike.tsx`, `lib/gameMatch/strength.ts`, `lib/styleMatchScale.ts`, `lib/explain.ts`, `lib/careerCallouts.ts`, Compare/Galaxy/game pages, `StyleMatches`, `CompareHistory`, `SimResults`, `LimitationsNote`, home | Insight-first rewrites; numbers explained in words; same calculations | new `docs/qa/copy_qa.py` (fails on old code: 10 of 10 pages flagged at 390px); vitest copy tests; evolution/polish/reliability updated | see Status |

### Status (pass 5)
Runs that completed against this code. The local build used live data on with the synthetic fixture; the `_off` runs used live data off.
- **Full set on 651ba23:**
  - mobile 458/458, webkit 78/78;
  - release 168/168, final 98/98, polish 53/53, photo 85/85, showcase 25/25 (off 25/25);
  - lineup_ui 156/156, reliability 83/83, sim_ui 114/114, shot_ui 111/111, pregame 35/35, evolution 72/72;
  - motion 19/19, a11y_perf 24/24 (off 24/24);
  - new: copy 38/38, shot_touch 43/43 (Chromium touch at 320/375/390/430, mouse at 1280, and WebKitGTK at 470/1024).
- **Final commit:** one display-only change on top of 651ba23 (season labels in the match headline no longer split across lines). Reran on it: copy 38/38, polish 53/53, evolution 72/72, Vitest 606/606, typecheck and lint clean.
- **Regression tests checked against the old code:**
  - copy_qa flagged 10 of 10 pages at 390px.
  - tests/portraitLogoBeside.test.ts: 8 of 8 failed on the old code.
- **Preview with real data and photos:**
  - DNA Daily, Dec 7 (Barnes) at 320/375/390/430/1280;
  - the Compare hero (James/Durant) at 1280;
  - Career header;
  - Game DNA detail;
  - the played-like card at 320/390/1280.

| # | Status | Why not more |
|---|---|---|
| 25 | Fixed and verified | Real photo checked at every width: full shoulders, smooth fade on phones |
| 26 | Fixed and verified · **Needs owner verification** for taste (size/opacity) | Opacity 0.4–0.5 and size are judgment calls; checked on Barnes, James/Durant, career header |
| 27 | **Needs owner verification** (not reproduced) | Every zone hits correctly in Chromium touch emulation and WebKitGTK; iOS Safari can't be run here. Exact steps or a screen recording would help |
| 28 | Fixed and verified (accuracy checked against `lib/gameMatch/model.ts`, `lib/styleMatchScale.ts`, `lib/careerCallouts.ts`) | Readability for real fans is the owner's call |

## Pass 6 (Dec 8, night): final visual and content polish

Acceptance criteria were written before any change:
- **DNA Daily story:**
  - No label above "BARNES SCORES 54" at any width.
  - The game's date sits quietly in the matchup line.
  - Desktop: the portrait is slightly smaller, keeps the photo's own 1040:760 frame (no side crop) and stands on the card's edge. The empty space above it is under 45% of the photo column.
  - Phones: framing and fade unchanged.
- **Logos:**
  - Desktop logos behind portraits draw at about 65% (0.58–0.70 after each logo's weighting), with the same size and position.
  - Phone badges beside a team/season line are 20–25% larger (1.22×). None runs off the screen, and wider screens are unchanged.
  - The team is still the era-correct one.
- **Game DNA comparison:**
  - It leads with the takeaway and the ranking.
  - Heading "How their numbers compare", a legend naming the orange dot and the blue ring, and one sentence scoped to each stat.
  - Era, band, weighting and method sit behind "How to read this chart". The match strength is not repeated below the card.
- **Deep Threes:** stays open until confirmed on a real iPhone. Nothing changes without a cause.

| # | Issue | Root cause | Components | Change | Regression tests | Status |
|---|---|---|---|---|---|---|
| 29 | Story: empty space above Barnes on desktop; redundant label | At 1280 the 25rem photo column left the text 276px wide, so the headline took 3 lines and the card grew to 584px; the 292px portrait stood at the bottom with 291px empty above. The label added another line | `DailyEdition.tsx` | Label removed; date in the matchup line; xl photo column 22rem (portrait 352px wide instead of 400), headline 6xl at xl. 1280: 179px above in a 437px column (was 291 of 584); 1440: 156 of 413 (was 150 of 443) | mobile_qa `[story *]` at 320–1440; vitest | see Status |
| 30 | Desktop logo opacity ~65% | Owner direction | `lib/portraitLogo.ts` `desktopLogoOpacity`, `PlayerPhoto.tsx`, `.story-watermark` | 0.65 at the base weight, kept within 0.58–0.70 | vitest (11 teams and eras); mobile_qa `[logos 1280]`; final_qa range 0.55–0.72 | see Status |
| 31 | Phone badges 20–25% larger | Owner direction | `TeamLogo.tsx` (`team-badge`, `--logo-size`, `phoneGrow`), `globals.css`; lineup court opts out (fixed spots, see #18 history) | 1.22× under 640px | mobile_qa `[logos 320/390]` size and on-screen checks; vitest CSS rule | see Status |
| 32 | Game DNA comparison text too long | Chart instructions and the closeness explanation were repeated above the chart | `GamePlayedLike.tsx` | Heading, ranking line, legend, one sentence, and a closed "How to read this chart" | copy_qa (heading, ranking, legend, short note, closed help, no repeated strength) | see Status |
| 27 | Deep Threes on iPhone | Still not reproduced | — | none | shot_touch_qa | **Needs owner verification** |

Harness lesson (pass 6): requesting the fixture server's root (`/nba/`) crashes it (it reads a directory), and the app then quietly serves its cached copy. Health checks must request a real file (`/nba/stats/games/season=2027/data.parquet`). A run interrupted this way was discarded and redone from the start.

### Status (pass 6)
**Test runs:** all completed against 3b7065c. The app code is the same as 7c92c11; 3b7065c only refines one QA check.
- **mobile 527/527:** includes `[story *]` at 320–1440 and `[logos *]`: phone badges at 1.22×, none off-screen or cut off; desktop opacity in range.
- **webkit 78/78**
- **release 168, final 98, polish 53, photo 85, showcase 25 (live data off: 25)**
- **lineup_ui 156, reliability 83, sim_ui 114, shot_ui 111, pregame 35, evolution 72**
- **motion 19, a11y_perf 24 (live data off: 24)**
- **copy 54/54, shot_touch 43/43** (Chromium touch and WebKitGTK)
- **Vitest 610/610**, typecheck and lint clean

A first full run (18) failed 4 mobile checks. Those were badges in the sideways-scrolling Trending row, off-screen by design. The check now ignores scrolling rows but also catches any badge cut off by its card. The rerun (19) was interrupted by an environment restart and discarded.

**Preview checks with real photos and data** (https://court-dna-basketball-analytics-kgm298hnl-harjot-sandhu.vercel.app):
- **Story card:**
  - 1280: 180px above the portrait in a 437px column, portrait 352px wide.
  - 1440: 156px above in a 413px column.
  - 320/375/390/430: framing and fade unchanged (photo 288–304px wide); badge 24.4px; no overflow.
- **Logos behind portraits:** Heat, Thunder, Spurs and the 2002-03 New Jersey Nets on Compare heroes at 1280; Raptors on the story; all at 0.58–0.70 opacity.
- **Game DNA (Haliburton):** checked at 1280 and 390.
- **Deep Threes:** grid hit test on the preview at 390 and 320. 0 mismatches in 7,714 interior points, 1,692 of them in Deep Threes.

| # | Status |
|---|---|
| 29 | Fixed and verified (real photo, 320–1440) |
| 30 | Fixed and verified · **Needs owner verification** for taste |
| 31 | Fixed and verified · **Needs owner verification** on iPhone |
| 32 | Fixed and verified |
| 27 | **Needs owner verification** on a physical iPhone (not reproduced in Chromium touch or WebKitGTK) |

Noted, not changed (it predates this pass and is outside the requested edits): at 390px the Game DNA row label "True shooting" wraps as "True / shooting DIFFER".

## Pass 7 (Dec 8, afternoon): four finishing touches
The owner confirmed Deep Threes (#27) on a physical iPhone, so it is **resolved**. Mobile story framing (#29) and the desktop logo treatment (#30) are approved and unchanged.

Acceptance criteria were written before any change:
- **Desktop story portrait (ESPN header as the composition reference):**
  - On 640px and wider, the headshot keeps its 1040:760 shape, stands on the card's edge, and is drawn 1.32× the column's width. The head moves up, and only the outer shoulder tips (about 12% a side) pass the column.
  - It is never taller than the column, and the Raptors logo keeps its on-screen size, place and 65% opacity.
  - Phones stay identical to the pixel.
- **Match card:** the takeaway is said once ("His game played most like"). The "Closest match" eyebrow and the "X played most like …" sentence are gone. "In common" and "Biggest difference" stay, and so does "How the match works".
  - The ranking shows as "#1 of 10,116 seasons" and stays separate from the percentile.
- **Percentiles:** every historical match (featured, #2, #3, Game DNA's picker, the DNA Daily standouts) shows its computed match-strength percentile, using the model's own value with nothing filled in.
  - A match without a value says "No percentile".
  - The featured percentile is explained once in words.
- **Phone badges:** 1.44× the desktop size (+18% on top of the 1.22×). None off-screen, clipped or wrapping.

| # | Issue | Root cause | Components | Change | Regression tests | Status |
|---|---|---|---|---|---|---|
| 33 | Empty space above Barnes on desktop; head too low | The headshot was drawn at the column's width (352px → 257px tall) in a 437px column, standing on the bottom edge: 41% of the column empty above his head | `DailyEdition.tsx` story photo (sm+ classes only), `TeamWatermark` placement | `sm:w-[min(132%, column height × 1040/760)]` via container units; logo re-expressed in the larger box (same px). Head top: 1280 41%→26%, 1440 38%→22%, 1024 →13%; phones unchanged (288×210 at 320, 304×222 at 375–430) | `tests/portraitLogoBeside.test.ts` (scale, cap, logo position); mobile_qa `[story *]` | see Status |
| 34 | Match card repeats its takeaway | Three ways of saying "played most like" (section label, "Closest match" eyebrow, headline sentence) | `PlayedLike.tsx` | Eyebrow → "#1 of N seasons" (hidden in Game DNA's compact view, where the picker shows the rank); headline sentence removed; "In common" label | copy_qa (said once, no "Closest match"); vitest | see Status |
| 35 | #2/#3 show only "Fair match" | The small badge showed the strength word only (pass 5 rule) | `PlayedLike.tsx` `Resemblance` (lg/sm/inline), `DailyEdition.tsx` standouts, `lib/gameMatch/strength.ts` `ordinal` | Every badge: "83rd percentile · Fair match"; standouts: "· 98th percentile"; no value → "No percentile" | copy_qa (each badge shows its own value), polish_qa (order, labels fit values), evolution_qa, vitest | see Status |
| 36 | Phone badges still hard to recognize | — | `globals.css` `.team-badge` | 1.22× → 1.44× | mobile_qa `[logos *]` (1.41–1.47×, none off-screen or clipped); vitest CSS rule | see Status |

### Status (pass 7)
- **App code:** f3b4f5b. **Full run:**
  - release 168, final 98, pregame 35, evolution 72, polish 53, photo 85;
  - showcase 25 (live data off: 25), motion 19, a11y_perf 24 (live data off: 24);
  - lineup_ui 156, reliability 83, sim_ui 114, shot_ui 111;
  - shot_touch 43 (including WebKitGTK), webkit 78; Vitest 609; typecheck and lint clean.
- **Two checks still encoded the earlier rules and were corrected; both suites were rerun in full on the same build:**
  - mobile: the "≤22rem wide" story rule became the 1.32× rule. Rerun: 527/527.
  - copy: a percentile match was case-sensitive, but the display font draws "94TH" in caps. Rerun: 58/58.
- **Preview with real data and photos** (https://court-dna-basketball-analytics-pn0l1bwrw-harjot-sandhu.vercel.app):
  - **Barnes:** at 1280 the head starts at 26% of the column (was 41%); at 1440, 22% (was 38%). The Raptors logo keeps its size and 0.65 opacity.
  - **Other featured players, same framing:** Ingram, Walsh and Henderson at 1440/1280; Gafford at 1024 (13%).
  - **Phones:** unchanged.
  - **Percentiles:** DeRozan 89th · Close, Parker 83rd · Fair, Griffin 81st · Fair. Game DNA: James 99th, McGrady 99th, Bryant 97th. Standouts: Thomas 98th, James 99th, Malone 99th / 97th.
  - **Phone badges:** 1.44× everywhere checked (320–430), none off-screen or clipped. Era teams are correct (2001-02 NJN for Kidd).

| # | Status |
|---|---|
| 27 | **Resolved** (owner's iPhone) |
| 33 | Fixed and verified · **owner's visual approval requested** (portrait balance) |
| 34 | Fixed and verified |
| 35 | Fixed and verified · **owner's visual approval requested** |
| 36 | Fixed and verified (iPhone look is the owner's call) |

## Pass 8 (Dec 8, evening): release fixes, typography, approved portrait design
Two bugs came from ChatGPT Work's independent testing. The owner raised the typography issue, and the portrait design follows the owner's approved mockups (Cunningham, White, Hendricks).

Acceptance criteria were written before any change:
- **Scoreboard:** no two pieces of text in a game card overlap. Event labels (NBA Cup, international games) show in full on their own row, and the card grows.
  - Teams and scores keep their width beside any status ("Final/2OT", "awaiting result").
  - The follow stars line up with their team rows.
- **Compare:** picking B right after A (0–150 ms) keeps both, on screen and in the URL, on current-season and historical Compare.
  - Replacing one side keeps the other; swap, Back/Forward and reload show the URL's pair.
- **Typography:** every name set in the display face is drawn entirely in Anton (checked through the browser's own record of which font drew each letter), whatever its accents.
  - Names are never clipped, covered, broken inside a word or overflowing.
  - Marks above and below the letters have room, at 320–1440 and at 200% text.
- **Portraits (desktop, frames 200px+):**
  - A large, clear logo (about 85%) sits in the upper corner on the side away from the text, with a team-colour wash and stripe behind it.
  - The player is shifted 14% toward the text (16% on the DNA Daily story), keeping his whole head and hair.
  - Big hair leaves at least 70% of the logo clear (by the composition rule); the shifted shoulder fades at the frame edge.
  - Phones, and frames under 200px, keep their badges only. The team is always the season's own team; a two-team season shows none.

| # | Issue | Root cause | Components | Change | Regression tests | Status |
|---|---|---|---|---|---|---|
| 37 | NBA Cup / event label overlapped the second team's score and was cut off (Nov 6 WAS–ATL, PHI–CLE; Nov 7 DEN–IND Mexico City) | The label shared the status column (max 6.5rem). A long label widened that column; the team column had no minimum, so the score slid under the label, which was also truncated | `components/live/Scoreboard.tsx` | Label on its own full-width row (wraps, no ellipsis); the teams/scores grid keeps its full width and the status wraps in its own column; stars anchored to the team rows | new `docs/qa/scoreboard_qa.py` (8 widths × 7 days; fails 96 checks on the old code); fixture v5 adds Cup, international and overtime games (schedule only, everything else byte-identical) | see Status |
| 38 | Same overlap with long statuses ("Final/OT", "6:30 PM ET · awaiting result") | Same missing minimum width (found by #37's test) | same | same | same | see Status |
| 39 | Compare dropped Player A when B was picked right after (Coby White then Taylor Hendricks, 3/3 on the preview) | Each pick built the next URL from the pair the page was last rendered with; a pick made before the first navigation landed wrote the stale (empty) side back | `components/live/CurrentCompare.tsx`, `app/compare/page.tsx`, new `lib/usePairSelection.ts` | Picks build on the latest requested pair; the URL is adopted again once it catches up, or on Back/Forward/reload/link; names show instantly | new `docs/qa/compare_race_qa.py` (0/50/150 ms × 3, keyboard, swap, replace, Back/Forward/reload, historical, WebKit; fails 12 on the old code) | see Status |
| 40 | "DONČIĆ" drew Č and Ć from a fallback font | Only Anton's Basic Latin subset was self-hosted: 27 letters across 108 player names fell back | `app/layout.tsx`, `app/fonts/anton-latin-and-ext-400-normal.woff2`, `scripts/build-display-font.py` | Basic Latin + Latin Extended merged into one file (36 KB); accented capitals have their base letter's width, so nothing shifts | new `docs/qa/typography_qa.py` (fails 56 on the old code) | see Status |
| 41 | Long names broke inside words ("KRISTAP / S", "ALEXAN / DER-") | Fixed display sizes in narrow columns, with `overflow-wrap:anywhere` | new `components/FitName.tsx`, `lib/nameFit.ts`, `.name-fit` CSS; Compare hero and slots, featured matchup, Career, Player Evolution, season profile, Shot Profiles, Player Map, Game DNA performers, DNA Daily headline and match card | A name keeps its designed size unless its longest word wouldn't fit, then shrinks just enough (Anton's own widths); breaks only between words or after a hyphen | typography_qa; `tests/nameFit.test.ts` | see Status |
| 42 | Carons hidden under the photo on Compare (WebKit at 1265px, Chromium at 1200px); cedillas of "PORZIŅĢIS" on the line below (Career) | The name sat directly under the photo, which painted over the accents; marks below the line reach 0.31em under the baseline, past a 0.92 line box | `app/compare/page.tsx`, `FeaturedMatchup.tsx`, `FitName` | Name block above the photo with room for accents (taps still reach the card's link); names with marks below get 0.28em under them | typography_qa samples each accent: nothing painted over it (fails 16 on the old code) | see Status |
| 43 | Approved ESPN-style portrait composition | Owner direction (supersedes the faint logo beside the head) | `lib/portraitLogo.ts` (`espnLogoBox`, `espnLogoClear`, `espnLogoOpacity`, `ESPN_SHIFT`), `PlayerPhoto.tsx`, `globals.css`, DNA Daily story | as above | `tests/portraitLogoBeside.test.ts`; mobile_qa/webkit_qa/final_qa logo checks rewritten | see Status |
| 44 | DNA Daily "How this is chosen" read like an algorithm | — | `DailyEdition.tsx` | "The night's biggest scoring breakout … It isn't always the best all-around game; Standout performances below lists the night's top lines." Calculation unchanged | — | see Status |
| 45 | Build a Five range/defense notes method-first | — | `SimResults.tsx` | "Eight seasons in ten land between X and Y wins …" and "No defensive rating: …"; numbers unchanged | sim_ui_qa | see Status |
| 46 | Corey Maggette portrait | Source is Basketball-Reference's own 120×180 headshot, tightly cropped; it is already drawn at 106×160 | — | **No change** (a CSS crop can't add what the source doesn't have) | — | Not a code issue |
| 47 | "Egor Dёmin" | The historical bridge stores a Cyrillic "ё" (U+0451) instead of the Latin "ë"; it renders from the fallback font, and search for "Demin" can't match | `lib/live/data/historical-bridge.json` (source data) | **Not changed** (player data); reported for a decision | — | Needs owner decision |
| 27 | Deep Threes | — | — | none | shot_touch_qa (43 checks) | The owner reported it passed on a physical iPhone (Dec 8, 2:45 PM); the 4:48 PM brief lists it as still open. Not claimed fixed: **Needs owner verification** |

### Status (pass 8)
App code 6a59724. All suites ran in full against it (local build: live data on with fixture v5; live data off for the `_off` runs):
- **New suites:** scoreboard 232/232, compare_race 55/55 (including WebKit), typography 584/584.
- **Existing suites:**
  - mobile 527/527, webkit 78/78, shot_touch 43/43, copy 58/58;
  - release 168, final 98, polish 53, photo 85, showcase 25 (live data off: 25), evolution 72, pregame 35, motion 19, a11y_perf 24 (live data off: 24);
  - lineup_ui 156, reliability 83, sim_ui 114, shot_ui 111;
  - Vitest 616; typecheck and lint clean.
- **Mobile story check:** it encoded the old "centred" rule (2 failures in the first run), was corrected to the approved shift, and mobile was rerun in full (527/527).
- **Old code** (separate builds of f3b4f5b and df60ca6): scoreboard_qa failed 96 checks, compare_race_qa 12, typography_qa 56 (wrong font) and 16 (accents covered).
- **Preview with real data** (https://court-dna-basketball-analytics-j2fondikc-harjot-sandhu.vercel.app):
  - Nov 6 (9 Cup games) and Nov 7 (DEN–IND, Mexico City) cards: no overlap or truncation at 390 and 1280.
  - Coby White then Taylor Hendricks, 6 of 6 kept, at 0/50/150 ms (1280) and 390.
  - "DONČIĆ SCORES 41" fully in Anton; Compare "LUKA DONČIĆ" carons visible at 1200.
  - Portraits: Cunningham (Pistons), White (Bulls 2024-25, Hornets current), Hendricks (Grizzlies), Barnes (Raptors) and Dončić (Lakers), at 1280/1353/1440. Two-team seasons show no logo.
  - WebKit: glyphs verified by eye (local WebKitGTK); its font use can't be read programmatically.

| # | Status |
|---|---|
| 37, 38 | Fixed and verified |
| 39 | Fixed and verified |
| 40, 41, 42 | Fixed and verified |
| 43 | Fixed and verified · **owner's visual approval requested** |
| 44, 45 | Fixed and verified (wording) |
| 46 | Not a code issue (source asset) |
| 47 | **Needs owner decision** |
| 27 | **Needs owner verification** (see row above) |
