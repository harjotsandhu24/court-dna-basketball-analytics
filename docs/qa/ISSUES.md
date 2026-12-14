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

## Phase 1 (Dec 8–9): release fixes and functional reliability
Owner's desktop and iPhone review, with ChatGPT Work's independent findings. Phase 2 (analytics redesign) and Phase 3 (visual enhancements) are not started.

| # | Issue | Reproduction (before) | Root cause | Components | Change | Regression tests | Status |
|---|---|---|---|---|---|---|---|
| 48 | DNA Daily feature previews disappear and reappear with date navigation | Preview n1jhoje4h: `/` showed the 4 previews; Previous → `/daily/2026-12-08` showed 0 (plain link cards instead); Today → 4 again; Previous ×2, Next ×2, Back and reload of a dated URL → 0 | Navigation path, not date: home passed `<HistoricalShowcases>` into DailyEdition, while `/daily/<date>` fell back to `<HistoricalDiscovery>` link cards, including today's own edition reached by Next/Back/reload. The previews are fixed historical examples, with nothing date-specific | `components/live/DailyEdition.tsx`, `app/page.tsx`, `app/daily/[date]/page.tsx`, `components/live/parts.tsx` (link cards removed) | Every edition renders the same previews from one code path | new `docs/qa/daily_nav_qa.py` (real clicks: / → Previous → Today, Previous ×3 → Next, Back/Forward, reload, direct archive / scheduled-only / no-games dates; 390 touch, 1280 mouse) | see Status |
| 49 | Dated pages could leave no way back to Today | Local: `/daily/2026-12-08`, rendered before midnight ET and cached (ISR, 15 min), still marked itself "Today" after midnight, so the Today link was missing | "Today" compared the edition date with a date fixed at render time, on a cached page | `DailyEdition.tsx` | "Today" is the current page only on `/` itself; a link everywhere else | daily_nav_qa | see Status |
| 50 | Mobile Compare: White vs Hendricks unbalanced, Hendricks cut off | Preview n1jhoje4h, 390px: White's portrait at y+38 and Hendricks's at y+16 (his two-line name pushed it up); at 320px the right portrait sat 5px outside its column | The hero sides were bottom-aligned on phones, and the portrait was a fixed 132px in a 115px column. The home page's featured matchup already had the fix (top-aligned, fluid portrait); Compare never got it | `app/compare/page.tsx` (MatchSide), `components/ResponsivePhoto.tsx` (`fluid`) | Phones: both sides top-aligned; the portrait fills its half (up to 132px). Desktop unchanged | new `docs/qa/compare_mobile_qa.py` (4 long/accented pairs × 320/375/390/430 + desktop unchanged at 1280/1440; fails 9 on the old code) | see Status |
| 51 | Player Map keeps an outdated "moved to 2010-11" notice | ChatGPT Work's steps reproduced locally: O'Neal from 2025-26 → 2010-11 with notice; change his season to 1999-00 → panel 1999-00, notice still says 2010-11 | The notice was free text set on a search pick and never cleared | `app/galaxy/page.tsx` | The notice is tied to the player, season and window it describes: shown only while they match, and discarded once they don't (one-shot) | new `docs/qa/map_note_qa.py` (the original steps, the map's Season control, another player, All seasons, Back/Forward; fails on the old code) | see Status |
| 52 | Game DNA heading says "most like" for #2/#3 | Code: the compact heading was fixed text | Static label | `components/live/PlayedLike.tsx` | #1: "His game played most like"; #2/#3: "Selected historical match · #N closest" (rank in the heading, percentile in the badge) | copy_qa: #2 → #3 → #1 with real clicks, heading and percentile checked each time | see Status |
| 53 | Egor Dëmin: font, search and identity | Preview: his current page said "Historical profile link withheld: names didn't match in the identity check" (photo tile, no history links); search "Demin" can't match | Basketball-Reference spells it with a Cyrillic "ё" (U+0451) inside the Latin name, copied into 6 data files. Accent-stripping leaves Cyrillic "е", so normalization never equals Latin "demin" (search), nor the live feed's Latin "Dëmin" (identity), and Anton has no Cyrillic | `lib/latinName.ts` (new), `lib/live/nameKey.ts`, `lib/dataLoader.ts`, `analysis/utils.py` + `step2_build_canonical.py` (pipeline), 6 data files (that one name only; same byte length; ids, stats and joins unchanged) | Official NBA.com spelling "Egor Dëmin" (Latin ë). Mixed-script look-alikes are mapped to Latin in matching and in the pipeline; genuine accents and all-Cyrillic names are kept | `tests/latinName.test.ts` (search: Demin / Dëmin / stray Cyrillic; identity link; no mixed-script name left in the data), `tests/test_latin_homoglyphs.py` | see Status |
| 54 | Live status wraps into fragments | Preview, ChatGPT Work: an in-progress SAS–MEM card's "In progress (9:41 PM ET)" broke across several lines; locally "6:30 PM ET · awaiting result" ran to 5 lines and even "Final/OT" to 2 at 320px | The status and its time/caveat were one string, in a column ~66px wide | `lib/live/view.ts` (`statusParts`), `components/live/Scoreboard.tsx` | Short primary status on one line (nowrap) + a small detail line ("as of 9:41 PM ET", "box score pending", "awaiting result"). Card 15 → 16rem (still capped by the screen); spare width trimmed from the fixed abbreviation and score boxes (widest real code "MEM" is 34px, widest score 32px). The overlap fix and the event-label row are unchanged | scoreboard_qa extended: one-line status, detail ≤ 2 lines, and coverage of in-progress, postponed and pending results (fixture v8; dates relative to today). Fails 16 on the old code | see Status |

### Phase 1 status (final code)
| # | Status | Evidence |
|---|---|---|
| 48 | Verified (desktop and phone widths, Chromium + WebKit); **needs physical-iPhone verification** | Preview: 4 previews on `/`, after Previous, Today, Previous ×3, Next ×2, Back, Forward, reload, direct Oct 22 and Dec 12 (old preview: 0 on every dated page). daily_nav_qa 26/26 |
| 49 | Verified | daily_nav_qa: Today reachable from every dated page, including a cached one |
| 50 | Verified in Chromium and WebKit at 320/375/390/430; **needs physical-iPhone verification** | Old preview: tops +38 vs +16, right portrait −5px outside its column at 320. Now: 12 pairs × 4 widths, equal tops and widths (115px at 320, 132px elsewhere), inside their columns, names inside, no sideways scroll; desktop 320px portraits and 2 logos unchanged. compare_mobile_qa 112/112 |
| 51 | Verified | Preview: notice "2010-11" after the search; none after choosing 1999-00; panel and map agree. map_note_qa 38/38 |
| 52 | Verified | LeBron #1 (99th) "His game played most like"; McGrady #2 (99th) and Bryant #3 (97th) "Selected historical match · #N closest"; back to #1 restores it. copy_qa 70/70 |
| 53 | Verified | Preview: identity link restored (photo, 2 history links), Latin ë (U+00EB) in Anton; "Demin", "Dëmin", "egor demin" all find him; Dončić unchanged. Vitest + pytest |
| 54 | Verified with fixture games; real in-progress game **not yet seen** (no live game on the preview when checked); **needs physical-iPhone verification** | Preview: real Dec 8 SAS–MEM "■ Final" on one line + "box score pending", Cup label row intact at 320. scoreboard_qa 328/328 (final, OT, upcoming, in progress, postponed, awaiting result, Cup, Mexico City; 320–1440) |
| Preserved | Verified | Full regression run on the final code (fixture v8): mobile 527, final 98, pregame 35, evolution 72, release 168, polish 53, photo 85, showcase 25, motion 19, a11y_perf 24 (+ off 24), lineup_ui 156, reliability 83, sim_ui 114, shot_ui 111, copy 70, scoreboard 328, typography 584, daily_nav 26, compare_mobile 112, map_note 38, touch 43 and race 55 (WebKit), webkit 78, showcase_off 25 — all passing. Vitest 623, pytest pass, eslint and tsc clean |

Test-environment notes: the first run on fixture v6 failed final, pregame, evolution and release because the fixture's scheduled days (Dec 6–8) had fallen behind the real date (Dec 9), leaving today's edition with no games; the fixture now runs finals to yesterday (DAYS = 50) and one game tips at midnight ET so an "awaiting result" card exists at any hour (v8). scoreboard_qa takes its live dates relative to today. release_qa now reports a missing detail link as a failure instead of a timeout. No assertion was loosened.

## Phase 2 (Dec 9): analytics clarity, Career Explorer, player-specific seasons
Owner's Phase 2 brief (after Phase 1 passed on desktop and iPhone), with the two approved Curry mockups as the visual reference. Statistics, models and datasets unchanged; Phase 3 not started.

| # | Requirement | Observed problem (before) | Cause / what the numbers are | Change | Tests | Status |
|---|---|---|---|---|---|---|
| 55 | Player-specific season selectors | `/galaxy?player=onealsh01`: the Season list ran 2025-26 → 1996-97 and the map opened on 2025-26 with O'Neal missing; `season=2020` showed an empty panel; `/compare?a=onealsh01_2020` "isn't available"; Shot Profiles and Career kept a bad `season` in the address | The map's Season control was a global list even while following a player; links weren't checked against the player's records. The other per-player lists (profile, Career, Shot Profiles, Compare, Build a Five) already used his records | `lib/playerSeasons.ts`: one helper derives options from the players index (`seasons`; `qualified_seasons` for the map), keeps gaps, resolves a requested season (valid → kept, none → latest, invalid → latest). Map: once a player is followed the list is his seasons, "Clear player" restores every season; bad links open his latest with a one-line note (none for a malformed value); Compare/Shot Profiles/Career correct the address; Career keeps the picked season in the address for Back/Forward | `tests/playerSeasons.test.ts` (real records: O'Neal, Jordan's gap, Curry's missing 2019-20, LeBron, Livingston, Rose, Wembanyama; index = career files); `seasons_qa.py` 135 checks (7 players × 6 controls, search, keyboard, switching, clearing, deep links, Back/Forward, 390/1280). Old code: 17 failures before it stops | see Status |
| 56 | Career Explorer PPG timeline | Bars had values but no scale; tiny radar under every season | — | Title "Scoring timeline · points per game"; Y axis "Points per game (PPG)" from 0 with round, evenly spaced gridlines (`ppgScale`: steps 1/2/5/10, at most five, top ≥ best season), fixed while the strip scrolls; slate bars, selected season orange; values, season and team labels, click/tap/keys kept | `tests/playingStyle.test.ts` (scale on 8 real careers); `style_qa.py`: every bar = career-file PPG and height = PPG/axis max (±1px), ticks at their values, latest season selected | see Status |
| 57 | Selected-season panel | Mini radars and a separate large one | — | One panel: season, team, PPG and RPG/APG/SPG/BPG/minutes, a summary from the archetype and trait tags, "Since <previous season on record>" (PPG change, team change, Playing Style moves of 15+ points; gaps flagged; first season says the data starts in 1996-97), and the Playing Style bars | unit (summary, changes incl. Curry 2020-21 ← 2018-19, Jordan 2001-02 ← 1997-98); style_qa (panel = stored values; keyboard skips 2019-20) | see Status |
| 58 | Playing Style radar → horizontal bars | Radar rings gave no benchmark; profile on phones: radar, a large gap, then the portrait | Each value is a **percentile rank** within the season: the share of that season's qualified players (500+ min, 20+ games) whose composite is at or below his (`analysis/step3_features_traits.py`). 50 = the middle (median) qualified player, not an "NBA average" | `components/PlayingStyleBars.tsx`: seven rows (the site's own labels), ordinal value ("97th"), bar on 0–100, dashed line at 50 labelled "50 · middle", neutral band (Top 10% … Bottom 10%, from the number shown), reference group stated, "higher means more of it, not better", definitions per metric (inline on wide screens, "What each one measures" elsewhere). Profile: portrait + name + season + team header with the bars beside it (desktop) or straight after it (phones). Compare: radar "Style shapes" removed, scale labelled. Methodology updated | style_qa: values = stored traits, fill = value% (±1px), median at 50% on every row, layout at 320–1440 (no sideways scroll, names fit, bars ≤48px after the header on phones); WebKit 470/1024/1440 | see Status |
| 59 | Three kinds of score | Style Match, Playing Style percentiles and Game DNA percentiles all looked like 0–100 numbers | Style Match = 100 − 20 × weighted RMS distance (a similarity score; typical pair ≈74). Playing Style = percentile within the season. Game DNA match strength = percentile of how close one game is vs. how close real games are to their own season | Labels beside the numbers: "Style Match" on every score (similar players, map neighbours) and "a similarity score out of 100 … not a percentage, a probability or the percentiles above"; "Match strength" on Game DNA badges; percentiles as ordinals with their group. Values unchanged | `clarity_qa.py` | see Status |
| 60 | Game DNA chart benchmark | Middle line described as "the league average" | The centre is z = 0: the average of that season's rotation players (500+ min, 20+ games); the game uses the 2025-26 group | Legend "Era average (middle line)", a Lower / Era average / Higher scale, dashed centre line, accurate help text. Markers, rings, "In common", "Biggest difference" unchanged | clarity_qa; copy_qa (help-text assertion updated from "league average" to "era average" + "rotation players", the accurate description) | see Status |
| 61 | Player Evolution benchmark | The benchmark was stated once above five numbers | — | Each change reads "+1.2 vs prev 10" / "vs season"; a window shorter than chosen says "(Last 10 chosen; N played so far)". Calculations unchanged | clarity_qa; mobile_qa caught the first version overflowing at 320 (fixed) | see Status |
| 62 | Shot Profiles filter vs tooltip | "Missed" changed the marks while the tooltip still gave all attempts | Correct counts, unlabelled scope | "Draw" label on the made/missed control (accessible name says zone numbers count every attempt); with a filter on, the tooltip adds "Zone totals: made and missed". Counts, zones, Deep Threes unchanged | clarity_qa (tooltip counts identical with All and Missed); shot_ui 111, touch 43 (WebKit) | see Status |
| 63 | Build a Five identity | Numbers before meaning | Each score = average of the five players' percentiles (ball handling: usage converted to an approximate percentile) | Takeaway sentence first (an existing observation, else the top two scores), "avg pctl" beside the numbers, the scale stated (50 = five middle players, 65+ a clear lean, style not fit or results), 50 marked on the bars. Simulator and disclosures unchanged | clarity_qa; lineup_ui 156 | see Status |

### Phase 2 status (final code)
| # | Status |
|---|---|
| 55 | Verified (Chromium 390/1280, WebKit 470/1024/1440); **needs physical-iPhone verification** of the map's Season list |
| 56–58 | Verified at 320/375/390/430/768/1024/1280/1353/1440 (Chromium) and 470/1024/1440 (WebKit); **needs physical-iPhone verification** of Career Explorer and the profile layout |
| 59–60 | Verified |
| 61 | Verified with fixture games |
| 62 | Verified (desktop hover); **needs physical-iPhone verification** of the tooltip with a filter on |
| 63 | Verified |

Final regression (fixture v8, final code): seasons 135, style 299, clarity 43, mobile 527, final 98, pregame 35, evolution 72, release 168, polish 53, photo 85, showcase 25, motion 19, a11y_perf 24 (+ off 24), lineup_ui 156, reliability, sim_ui, shot_ui 111, copy 70, scoreboard 328, typography 584, daily_nav 26, compare_mobile 112, map_note 38, touch 43 and race 55 (WebKit), webkit 93, showcase_off 25 — all passing (mobile, release, copy, clarity, evolution and final re-run after the fixes below). Vitest 645, pytest, eslint, tsc clean.

Found by the suites during Phase 2 and fixed: Career header at 200% zoom (195px) squeezed the text column to zero width (now one column below 280px); Evolution's "vs prev 10" overflowed at 320px; Game DNA's "Match strength" badge overflowed at 320px; the chart note exceeded the 25-word limit. release_qa's Daily step counted the detail link before a client-side navigation finished (flaky since Phase 1); it now waits for the earlier edition.

Limitations: local screenshots show initials instead of portraits (the photo CDN is blocked here; the preview has real portraits). Coverage vs. career: COURT DNA starts in 1996-97, so earlier careers (O'Neal, Jordan) begin there, and the Career header says so. Curry's 2019-20 (5 games) is under the 250-minute floor, so it isn't offered anywhere.

## Phase 2 corrective review (Dec 9): Career Explorer and Playing Style not approved
Owner's review on desktop and iPhone: Career Explorer's timeline didn't scroll reliably on the iPhone, its PPG lacked a scoring reference, archetypes weren't explained, Playing Style wasn't approved, and Curry's 2019-20 needed an audit.

| # | Requirement | Reproduction / finding | Root cause | Change | Tests | Status |
|---|---|---|---|---|---|---|
| 64 | Timeline swiping (iPhone) | 390px, touch: a swipe on Curry's timeline moved the strip 12px and it snapped back every frame (scroll events 641, 650, 638, 650, 638 …); final position unchanged | The selected bar had an inline callback ref that re-centred the strip; inline refs run on every render. Scrolling changed the edge-fade state (React state), which re-rendered, which re-centred: a tug-of-war on every frame. The edge fade was also a mask on the scrolling element, toggled mid-gesture | `components/career/ScoringTimeline.tsx`: the strip is centred once per player, before first paint (layout effect, no jump), and on a new selection only if that season is out of view; edge fades are overlays toggled by a data attribute (no React state, no mask on the scroller); `overscroll-behavior-x: contain`; the page is keyed by player so changing players or coming back starts clean. Axis outside the scroller, same top and height as the plot | `career_qa.py` (real CDP touch swipes at 320/375/390/430 for Curry, LeBron, O'Neal, Wembanyama: follows the finger with no pull-back, momentum, holds position, reaches first and last seasons fully visible, axis fixed and aligned with gridlines, tap after swipe selects without moving, stepper scrolls into view, ?season centred on the first frame, CLS < 0.1); WebKit wheel scroll holds at 470/1024 | see Status |
| 65 | Season scoring baseline | PPG had a scale but no reference | — | `scripts/build_season_benchmarks.py` → `public/data/season_benchmarks.json`: per season, the **median PPG of players with 500+ minutes and 20+ games** (individual PPG; traded players once, full-season line), from the site's own season records (which hold every 250+ minute player); 265–377 players per season, 8.1–10.1 PPG. Drawn as a dashed warm line across each season on the same zero-based axis, named in the legend; the panel shows PPG, the baseline, the difference ("21.3 PPG above a typical rotation player (8.8)"), a two-bar comparison and the rule with the group size | unit test recomputes all 30 seasons from the season files; career_qa (each line at its value ±1.5px, panel numbers and rule for 7 real seasons); WebKit | see Status |
| 66 | Why each archetype | Archetype shown as a label only | Archetypes come from ordered, deterministic rules on the seven percentiles plus a position group (`analysis/step4_archetypes.py`) | `lib/archetypeRules.ts` replays those rules (same thresholds, 75 / 55, checked against config) and returns the rule that matched, its conditions with the season's values, and near misses for a balanced season. Selected-season panel: **Archetype**, **Why** (the rule in plain words), **evidence** (each condition with the stored percentile and the threshold, plus a real stat: PPG, APG, SPG/BPG, share of shots at the rim or from three), **season context** (same as, or changed from, the previous season, with the rule input that crossed a threshold, or the position-group change, e.g. LeBron 2012-13 listed as a big). Updates with the selected season. Profile gets the "Why" line with a link. Methodology lists every rule | unit: replay reproduces the stored archetype for all 11,635 player-seasons; rounding never puts a value on the wrong side of a threshold; LeBron 2012-13 and Curry 2010-11 contexts; career_qa: 7 real seasons + switching | see Status |
| 67 | Playing Style presentation | Long caption, definitions hidden, thin median line | — | Compact two-line key ("Percentile vs. 2015-16 rotation players · 50 is the middle player" / **"Tendencies, not quality: higher means more of it, not better."**), a short descriptor under each name ("Points per shot", "How often he shoots threes"), thicker bars, a clearer dashed 50 line. Values and benchmark unchanged | style_qa 300 (values, fills, median at 50%, 320–1440 layout), WebKit | see Status |
| 68 | Curry 2019-20 | Career Explorer skipped 2019-20 although he played 5 games | The career files only hold seasons with 250+ minutes (the analytics floor) | `scripts/build_career_basic.py` adds, for every indexed player, the NBA seasons 1996-97–2025-26 present in the source's per-game table but not in his career file (1,761 seasons, 1,106 players): per-game box score only, coverage "basic". Source is the exact export the site was built from (Sumitro Datta dataset commit `76a70b4`, SHA-256 matches `meta.json`; the script refuses any other). Timeline: striped bar with "5 G"; panel: box score + baseline, "No archetype … under the 250 minutes COURT DNA needs"; header counts 17 seasons; table row. Playing Style, archetypes, similarity, the map and profiles keep their stricter rules. Jordan's retirement years and Rose's 2012-13 (no games) stay gaps | unit (17 seasons, no duplicates, range); seasons_qa (timeline = seasons played); career_qa; WebKit | see Status |

### Phase 2 corrective review: status (final code)
| # | Status |
|---|---|
| 64 | Verified with real touch swipes in Chromium at 320/375/390/430 and wheel scrolling in WebKit at 470/1024; **needs physical-iPhone verification** (the original failure was on the owner's iPhone) |
| 65 | Verified (desktop, phone widths, WebKit) |
| 66 | Verified; explanations reproduce the stored archetype for every one of the 11,635 player-seasons |
| 67 | Verified at 320–1440 and in WebKit; **needs the owner's review** (presentation, not a defect fix) |
| 68 | Verified |

Final regression: career 179, seasons 135, style 300, clarity 43, mobile 527, final 98, pregame 35, evolution 72, release 168, polish 53, photo 85, showcase 25, motion 19, a11y_perf 24 (+ off 24), lineup_ui 156, reliability, sim_ui, shot_ui 111, copy 70, scoreboard 328, typography 584, daily_nav 26, compare_mobile 112, map_note 38, touch 43 and race 55 (WebKit), webkit 105, showcase_off 25 — all passing. Vitest 657, eslint and tsc clean.

Found and fixed during this pass: Career Explorer at 200% text pushed the page sideways (the stepper's fixed minimum width and the scoring card's rem-based columns grew with the text); career_qa's 320px swipe started below the fold and its baseline measurement used the line's top edge (test fixes, not app changes); the first career_qa run timed out waiting for "network idle" while blocked external photos were pending (now waits for the page and the chart, like the other suites). WebKitGTK's driver delivers only the first wheel gesture of a session unless its actions are reset; webkit_qa resets them.

## Phase 2 final refinements (Dec 9)
Phase 2 functionally approved on the owner's iPhone (all six checks). Three refinements requested.

| # | Requirement | Finding | Change | Tests | Status |
|---|---|---|---|---|---|
| 69 | Limited-minute bars: clean horizontal stripes | Diagonal hatching blended together on the iPhone | Even horizontal stripes (3px bar colour, 3px gap at 22%), anchored to the bar's base and clipped by the bar itself; orange version when selected; legend swatch uses the same pattern; footnote says "Horizontal stripes". Heights, values, selection and scrolling untouched | career_qa: pixel checks at 320/375/390/1280, selected and not: every row one tone across the bar, runs of 2–4px, luminance gap ≥ 25, nothing outside the bar; legend swatch pattern | see Status |
| 70 | "Median PPG of eligible NBA players" | "Typical rotation player" described the group loosely | Legend: "Median PPG of eligible NBA players", with "Eligible: at least 500 minutes and 20 games in that season." under it; panel: "21.3 above the eligible-player median (8.8 PPG)" (screen readers hear "30.1 PPG, 21.3 above…"), two-bar label "Median", rule line names the group size; season aria-labels; subtitle; methodology. Calculation unchanged (season_benchmarks.json untouched) | career_qa (legend, eligibility line, aria-labels, panel wording for 7 seasons with real values) | see Status |
| 71 | Which season each number is | Hendricks' profile: every statistic is 2025-26 (7.4 PPG, 45.9% FG = his 2025-26 record), the same season as its Playing Style. His 2026-27 numbers (8.7 PPG, 20 games, 362 min) are only on his current-season page, which has no Playing Style. The confusion came from layout: the "2026-27 season so far →" link sat between "2025-26 season" and the stat row. No data bug. Why 2026-27 has no Playing Style: percentiles are built only for completed seasons (1996-97–2025-26); even the current-season Style Match waits for 500 minutes (he has 362) | Profile: averages labelled "2025-26 per game"; the 2026-27 link moved below them in its own box: "2026-27 is in progress and isn't on this page. His 2026-27 season so far →" (only on a player's latest season when live data is on; not for retired players or earlier seasons). Playing Style heading keeps its season; no extra note because the page's seasons match. Current-season page: under the historical-profile link, "The numbers on this page are this season's. Playing Style and archetypes are built from completed seasons (through 2025-26), so this season has none yet." | career_qa: labels and placement for Hendricks, Curry (2025-26 and 2015-16), O'Neal, Jordan at 390/1280; the current-season note on every linked page (fixture players are synthetic, so 0 locally; checked on the preview) | see Status |

## Final corrections before Phase 3 (Dec 9)
| # | Requirement | Change | Tests | Status |
|---|---|---|---|---|
| 72 | Career Explorer: one median marker per season | The dashed line ran across the gaps between seasons. Now each season has a short solid cream marker exactly as wide as its bar, centred on that season's eligible-player median, never joined to its neighbours; a 1px dark outline keeps it visible on slate, orange and striped bars and on the background when he scored below the median. When the median sits just above a short bar, the PPG label moves above the marker so they never overlap. Legend swatch is the same marker. Medians, axis, bar heights, values, scrolling, selection and accessible labels unchanged | career_qa: marker at its value (±1.5px) and within its bar's width for Curry, LeBron, O'Neal, Hendricks (below-median seasons) and Livingston; gaps between markers ≥ 4px; no label/marker overlap; stripe pixel checks still pass with the marker excluded; WebKit marker positions | see Status |
| 73 | Player Evolution hero on phones (shared by every player) | On the iPhone the portrait sat low and looked cut off, with empty space above. Below 640px the hero is now three rows: the season/team line across the top, the portrait (fully framed, 112px) beside the name, and Follow / Compare on one row ("Compare →" visually under 375px; the accessible name stays "Compare this season"). From 640px up, unchanged in layout: the portrait stands on the stats beside the text. The historical link names the player and season ("View Taylor Hendricks' 2025-26 profile", from `lib/live/data/latest-profile-season.json`, built from the players index by `scripts/build_latest_profile_seasons.py`); the note is "2026-27 stats are shown above. Playing Style and archetypes use completed seasons through 2025-26." Stats, periods, rules and navigation unchanged | career_qa at 320/375/390/430/1280 for the longest and shortest names found: season line at the top, portrait under it and beside the name, portrait above the controls, controls on one row, stats within 330px of the hero top, name not clipped, no sideways scroll, CLS < 0.1, link wording; evolution 72, release 168 | see Status |

| # | Status |
|---|---|
| 72 | Verified at 320/375/390/430/1280 (Chromium) and in WebKit; **needs physical-iPhone verification** |
| 73 | Verified at 320/375/390/430/1280 (Chromium) with fixture players and, on the preview, Hendricks, Gilgeous-Alexander and Antetokounmpo at 320/430; **needs physical-iPhone verification** |

Regression on the final code: career 400, style 300, evolution 72, release 168, mobile 527, typography 584, photo 85, a11y_perf 24, reliability, final 98, pregame 35, polish 53, webkit 105; Vitest 657, eslint and tsc clean. (Reruns of evolution and release: the local fixture server stopped several times and the app then served cached failures from .next/server/route-cache until that was cleared; both passed in full once the fixture was kept up. No app change was involved. Compare link: "Compare this season →" from 375px, "Compare →" below (the words are display:none there; the link keeps the accessible name "Compare this season"); fixed a missing space ("Comparethis") caught on the preview.)

## Archetype clarity and accuracy (Dec 9)
Owner's question: could an ordinary NBA fan understand the archetype card in five to ten seconds? Reported card: Giannis Antetokounmpo 2025-26, "Scoring 100th (rule: 55th or higher) · 27.6 PPG".

| # | Requirement | Finding | Change | Tests | Status |
|---|---|---|---|---|---|
| 74 | Verify Giannis' evidence | **No calculation bug.** Recomputed from `public/data/seasons/2026.json` (377 eligible players: 500+ min, 20+ games). Scoring = mean of standardized points per 100 possessions and usage, winsorized at the 1st/99th percentile, then percentile-ranked as (players at or below ÷ 377). His value 2.787 ties Dončić and Leonard at the cap (both his components are at the 99th-percentile ceiling), so 100.0 is correct. Attacking the Basket (rim share + free-throw rate) recomputes to 98.14 = stored, no ties; 61% of his shots within 3 ft is a stored stat. **His 27.6 PPG is 9th of 377**, so "100th · 27.6 PPG" read as "best scorer". Scoring measures scoring rate and usage, not PPG volume, so that reading was a presentation problem | None to the analytics. `season_benchmarks.json` gains each season's eligible PPG list (`ppg_desc`) so the card can rank PPG against the same group; medians and group sizes verified unchanged for every season | tests/archetypeFan.test.ts: PPG rank recomputed from the season files for 1998/2013/2016/2026; Giannis' rule values | Verified |
| 75 | Fan-first archetype card (Career Explorer; profile line). *Wording revised by the site-wide audit, rows 76–82* | The card led with percentiles and thresholds | Takeaway first: a one-sentence description of the role ("A big man who does his scoring close to the basket and at the free-throw line."), then "Why he fits" bullets in basketball words with the real stat under each ("Attacks the basket and gets to the line constantly — 61% of his shots come within 3 feet of the rim; draws free throws far more often than the average eligible player"; "One of the league's biggest scoring roles when he's on the floor — 27.6 points per game, 9th of 377 eligible players"). Wording follows the actual percentile band: "one of the league's…" only at 90th+, "big/often" 75th+, "real/regularly" 55th+; below-middle conditions read "Doesn't need many shots". When the PPG rank lags the scoring role, the minutes are given (Kobe 1997-98: "15.4 points per game, 53rd of 309 eligible players, in 26 minutes a night"); players outside the eligible group aren't ranked ("in 19 games (too few games to rank)"). The free-throw part of Attacking the Basket is described against the eligible-player average from its standardized value (verified mean 0, SD 1 over the 377), because raw free-throw rate isn't stored. Season change in plain words ("New role: … This season his scoring load shrank enough to fit this role."). Exact percentiles, thresholds, what a percentile means ("how much of something he does, not how good he is"), the 100th/cap note and "Scoring is… not points per game" sit in a closed "How this was decided" section (44px, keyboard-operable) with the link to all rules. Profile: the same lead sentence and "Why he fits →". Classifications and rules unchanged | Vitest: every stored season (11,635) checked for no percentile words in the main text and "league's…" words only at 90th+; guards, wings and bigs (Curry, Gilgeous-Alexander, Edwards, Bridges, Kobe, Duncan, Gobert, Lopez, LeBron 2013, Giannis). career_qa: 12 seasons (lead, reasons, PPG rank, details closed then listing his stored percentiles); Giannis card at 320/375/390/430/1280 (fits, no sideways scroll, 44px target, opens and closes from the keyboard). webkit_qa: LeBron 2012-13 card | Verified in Chromium and WebKit; **needs physical-iPhone verification** |

Regression on the final code: career 516, style 300, mobile 527, typography 584, reliability 83 (first run timed out waiting on Compare, a page this change doesn't touch; passed on rerun), release 168, a11y_perf 24, seasons 135, copy 70, clarity 43, final 98, webkit 105; Vitest 679, eslint and tsc clean. Preview checked in Chrome: Giannis 2025-26 card at 320/390 and desktop, profile line, Duncan 2015-16.

Limitations: free-throw rate is described relative to the average rather than as a raw number (not in the stored data); "steals and blocks per game" can look modest for a high Defensive Activity percentile because the percentile uses rates per possession (stated in the methodology, not on the card).

### Fan-first audit: other opportunities (not changed in this task)
Checked at 390px on the local build. For the final UX audit, nothing implemented:
- Profile Playing Style bars lead with percentiles ("100th", "98th") and their accessible text says "top 10% of 2025-26 rotation players". A plain takeaway per bar would match the archetype card, and "rotation players" should become "eligible players", the term used everywhere else since row 70.
- Profile: Giannis' "Scoring 100th" next to "27.6 PPG" in the box score still invites the "best scorer" reading. The bar could carry the same "scoring role, not points per game" note the card's details now give.
- Compare: "Style Match" appears without the "similarity, not a %" explanation that the Player Map already gives.
- Build a Five: the scores are introduced only by a note about positions; a one-line meaning before the breakdown would help.
- DNA Daily, Game DNA and current-season pages had no live content on the local fixture, so they weren't reviewed here. Review them on the preview during the final audit.

## Site-wide factual audit of archetype explanations (Dec 9)
Trigger: Giannis 2025-26's card said he "draws free throws far more often than the average eligible player". The audit covered the shared explanation logic (`lib/archetypeFan.ts`) for all 11,635 player-seasons and every archetype. Nothing was patched per player.

| # | Finding | Fix (shared logic) | Status |
|---|---|---|---|
| 76 | **Free throws:** the claim was true for Giannis (free-throw rate 0.597 FTA per FGA vs an eligible-player mean of 0.256; 5th of 377), but it was worded from a standardized value, not a measured stat. The same inferred wording appeared in 1,853 seasons | Measured free-throw rate from the pipeline's own Advanced.csv (checksum matches `meta.json`), shown as "6.0 free-throw attempts per 10 shots, 5th of 377 eligible players". "Average"-style comparisons removed | Verified |
| 77 | **Attacking the Basket:** "Attacks the basket…" (1,533 seasons) described only half of the metric, which combines shots at the rim with free-throw rate. Jokić 2025-26 got "attacks the basket often" with 22% of his shots at the rim | "Gets to the rim or the free-throw line…", with both measured numbers | Verified |
| 78 | **Efficiency:** shown as FG% (1,378 seasons) although the metric is true shooting | True shooting from Advanced.csv, "(counts threes and free throws)", ranked among eligible players | Verified |
| 79 | **Scoring below the line:** "Doesn't need many shots" (2,677) made a usage claim from a composite of usage and points per 100 | "Not a featured scorer" (below 55th) / "Not a high-volume scorer" (below 75th): exactly what the rule says | Verified |
| 80 | **Ties:** in 4,515 seasons the PPG rank was shared but shown as a plain rank (Kobe 1997-98: tied for 53rd) | Ranks say "tied for" when another eligible player has the same value | Verified |
| 81 | **Balanced seasons:** 1,060 listed a below-middle dimension under "What stands out" (e.g. "Rarely shoots threes") | Only dimensions at the 55th percentile or higher are listed | Verified |
| 82 | **Leads:** several described more than the rule establishes ("does his scoring close to the basket", "plays defense", "the glue") | Every lead restates only the conditions of the rule that season met. Because the archetype comes from that rule, the lead holds for every season with the archetype (10,989 seasons reworded) | Verified |
| 83 | Career Explorer subtitle | "Select a season to explore the numbers and playing style." on every player page; chart title, legend, eligibility line and calculations unchanged | Verified; **needs physical-iPhone verification** |

**Verified, unchanged:**
- Scoring and Attacking the Basket percentiles recompute exactly. Several players can share 100th because extreme values are capped first; the details section explains this.
- PPG ranks, rim and three-point shares, and per-game assists, rebounds, steals and blocks all match the stored records.
- The eligible-player group (500+ minutes, 20+ games) is the same as the Playing Style reference group in every season.

**How the fix applies to everyone:**
- `scripts/build_career_explain.py` writes each player-season's measured stats and eligible-player ranks to `public/data/career_explain/`. Raw free-throw rate and true shooting reproduce the pipeline's stored standardized values for every season (23,270 checks, 0 mismatches), so they are the same data the percentiles were built from.
- `tests/archetypeFan.test.ts` parses every sentence generated for all 11,635 seasons against a whitelist of claim shapes:
  - every takeaway must match its percentile band;
  - every number must equal the stored value;
  - every rank must equal a recount of that season's eligible players, ties included;
  - players outside the eligible group must not be ranked;
  - "average", "far more", "elite", "best", "top N%" and "percentile" are rejected in the main text;
  - an unrecognised sentence fails.
  Missing data yields no number, never an estimate.
- career_qa checks the rendered text for 12 seasons and recounts PPG ranks from the season files. webkit_qa checks the LeBron 2012-13 card.

**Found during regression and fixed:** for an unknown player ID, Career Explorer requested a stats file that doesn't exist and logged a 404 (reliability_qa). The stats file is now requested only after the player's career loads.

**Regression on the final code:**
- Unit tests (Vitest): 680. Browser suites: career 540, webkit 105, style 300, mobile 527, typography 584, reliability 83, release 168, a11y_perf 24, seasons 135, copy 70, clarity 43, final 98. eslint and tsc clean.
- Reliability's Compare checks timed out once after a rebuild; Compare is untouched by this change, and they passed on rerun.
- Preview checked in Chrome at 320 and 1280px for Giannis, Jokić and Gobert: subtitle, reasons with measured stats, no sideways scroll.

**Phase 2 status:** not approved after the owner's iPhone review of Dec 10. See the next section.

**Limitations:**
- Steals and blocks are shown per game, while the percentile uses per-possession rates, so a high Defensive Activity can sit beside modest per-game numbers. The takeaway wording describes the rate, not the per-game total.
- "Outside" shooting combines three-point share with average shot distance; the stat shows the three-point share only.

## Statistical explanation accuracy and unified player navigation (Dec 10)
Owner's iPhone review: explanations still relied on words like "a lot", "almost anyone" and "one of the biggest", and some rows backed a rate-based rating with a per-game number. Separately, searching from a player page always went to Player DNA. Phase 2 is not approved until both are fixed.

| # | Requirement | Finding | Change | Tests | Status |
|---|---|---|---|---|---|
| 84 | Rankings instead of subjective wording | Of 22,677 explanation rows: "a lot" 5,088, "more than most" 3,187, "one of the league's…" 3,035, "as much as almost anyone" 2,551; 3,909 leads also said "a lot". | Every row names what is measured ("Scoring role", "Playmaking", "Steals and blocks"…) and lists the rating's own measured inputs with a rank among that season's eligible players: "Usage rate 37.0% · 2nd of 377". The caption under "Why he fits" states the comparison group once. Leads restate only the rule, with no intensity words | Vitest audit of all 11,635 seasons: a banned-wording list ("a lot", "almost anyone", "one of the", "biggest", "elite", "best", "average"…) checked against all card text | Verified; **needs physical-iPhone verification** |
| 85 | A rank must belong to its metric | Per-game numbers were the only evidence for rate-based ratings in 9,023 rows (assists for assist rate, rebounds for rebound rate, steals/blocks per game for steal/block rate), and Scoring was backed by a PPG rank in 6,205 | Per rating, the measured inputs the pipeline uses (`lib/config.ts`):<br>• Scoring role: usage rate + points per 100 possessions<br>• Shooting efficiency: true shooting<br>• Playmaking: assist rate (turnover rate, 25% of the rating, is explained on the methodology page)<br>• Rebounding: rebound rate<br>• Steals and blocks: steal rate + block rate<br>• Getting to the rim and the line: shots within 3 ft + free-throw attempts per 10 shots, shown separately<br>• Outside shooting: share of shots from three + average shot distance<br><br>Per-game numbers remain only as a labelled "Per game:" line, never ranked | The 12 inputs come from the pipeline's own source CSVs (`scripts/build_career_explain.py`, checksums verified). Re-standardized, they reproduce the stored feature vector for every player-season: 139,620 checks, 0 mismatches. Each row may list only its own rating's inputs | Verified |
| 86 | Verified ranks, ties, eligibility | — | Ranks: highest value first, among that season's 500+ minute / 20+ game players; ties share a rank and say "tied". Ineligible seasons show values with "Not ranked: he played 19 games and 564 minutes…". Missing inputs are omitted | Vitest recounts every rank (30,000+) from all eligible players' values. career_qa recounts the ranks on the rendered card for 12 seasons (guards, wings, bigs; Duncan 2015-16, whose per-game blocks are modest while his block rate ranks high) | Verified |
| 87 | Shorter "How this was decided" | The percentile paragraph was repeated on every card | One sentence ("These ratings compare him with eligible NBA players from the same season. Higher ratings mean more of that measured activity, not necessarily better performance."), compact rule rows ("Scoring · 100th · needs 55th+ ✓") and a link. Capping, shared 100th, ranking method and metric definitions moved to `/methodology#archetype-evidence` | career_qa: details under 600 characters, rule rows match stored percentiles | Verified |
| 88 | Search keeps the section | The header search always opened Player DNA | `lib/playerViews.ts`, used by the header and homepage search:<br>• Career Explorer → Career Explorer; Player DNA → Player DNA; Shot Chart → Shot Chart (same season when he has it, otherwise his latest).<br>• Compare keeps the other player: an empty side is filled, otherwise the second side is replaced. On "this season vs history", the current player stays.<br>• A game page opens the searched player's line in that game when he played in it, otherwise his current-season page.<br>• Other pages default to Player DNA.<br>• "Open in" (native radio group) offers Player DNA, Career Explorer, Shot Chart, Compare and 2026-27 Games, with the current section preselected, so keeping it costs no extra click.<br>• An unavailable view says why ("Michael Jordan has no 2026-27 games: his last season in COURT DNA is 2002-03.") and links the views he has | nav_qa: each section, Compare both ways, "Open in", unavailable view and its alternatives, arrow keys, Back. Vitest (playerViews): every player in the index has working DNA/Career/Shot Chart/Compare links | Verified; **needs physical-iPhone verification** |
| 89 | Persistent player navigation | Each page had its own one-off links | One view strip under every player header (Career Explorer, Player DNA, Shot Chart, current-season page), keeping player and season, current view marked `aria-current="page"`, plain links (Back works). It replaces the header-level one-off links: Career's "2026-27 so far" and "View Player Profile", Player DNA's "Compare this season" / "View career over time", Shot Chart's "Open his season" / "Compare him", and the current-season page's profile link. In-section links ("Why he fits →", "Open his full shot profile") stay. Full names from 640px; short names on phones, wrapping so no tab is hidden; 44px targets. `/players/from/{id}` now sends a player with no current-season games to his Career Explorer with a note, instead of a 404 | nav_qa at 320/375/390/430/1280 (longest name in the index): no sideways scroll, every tab visible and ≥44px, full accessible names, direct switching, Back | Verified; **needs physical-iPhone verification** |

**Limitations:**
- Playmaking's turnover share (25% of the rating) isn't listed on the card; it's explained on the methodology page.
- A rating's inputs can rank differently from the rating itself (inputs are combined after capping); the methodology page says so.
- On the current-season compare page (current players only), the header search opens the historical Compare.
- Whether a player has current-season games is known only on the server: the Games view is offered when his last COURT DNA season is 2025-26, and the redirect handles players with no games yet.

Found during review and fixed: on phones the Player DNA strip sat below Playing Style, where the old cross-links were; it now sits directly under the name and season line, like the other player pages.

**Regression on the final code:**
- Unit tests (Vitest): 703.
- Browser suites: nav 72 (new), career 542, webkit 105, evolution 72, pregame 35, style 300, mobile 527, typography 584, reliability 83, release 168, a11y_perf 24, seasons 135, copy 70, clarity 43, final 98.
- eslint and tsc clean.
- Reliability's Compare check timed out once right after a rebuild, as in earlier passes, and passed on rerun.

| # | Status |
|---|---|
| 84–89 | Verified in Chromium and WebKit at 320/375/390/430/1280; **needs physical-iPhone verification** |

## Averages, rankings and percentiles; Playing Style numbers; navigation (Dec 10, final Phase 2 review)
Owner's standard: for player-vs-league comparisons, show the player's number, the eligible-player average and his verified rank, all measuring the same thing for the same season. Averages, ranks and percentiles are three different calculations, never interchanged.

| # | Requirement | Finding | Change | Tests | Status |
|---|---|---|---|---|---|
| 90 | Eligible-player averages | No per-season averages existed except an unused mean PPG beside the median | `scripts/build_career_explain.py` writes `public/data/season_averages.json`: for each season, the arithmetic mean of every measured statistic over that season's eligible players (500+ min, 20+ games; each player once, traded players by their full-season row; unweighted, so labelled "eligible-player average", not a league aggregate). Turnover rate ranks fewest-first | `docs/qa/verify_stats.py` recomputes everything from the raw source CSVs with separate code (pandas): eligible groups vs. source totals, every mean, every player's value and rank incl. ties, and that the PPG benchmark is the mean, not the median. **172,687/172,687.** Vitest repeats means and ranks from the site data | Verified |
| 91 | Career Explorer: average instead of median | Markers showed the median | Markers, legend, accessible labels, comparison and methodology now use the average PPG of eligible players, per season (9.6–11.6 PPG). The median is no longer written to the data, so it can't appear under the wrong name. Selected season: player PPG and "Eligible avg." bars, then "Difference: 0.7 points per game below average" (difference of the two numbers shown); the definition appears once. Chart design, stripes, swiping and subtitle unchanged | Vitest: mean recomputed for all 30 seasons, differs from the median every season. career_qa: every marker's value recomputed as the mean and placed on the axis (±1.5px), visible above the bar in below-average seasons, confined to its bar; comparison text and numbers | Verified; **needs physical-iPhone verification** |
| 92 | Playing Style: numbers first | Bars showed percentiles with "50 · middle" as the only benchmark | Under each bar, the rating's measured inputs (from the pipeline's feature definitions) with his value, eligible-player average and rank in aligned columns ("His / Avg. / Rank", headed once):<br>• Scoring: usage rate, points per 100 possessions<br>• Scoring Efficiency: true shooting<br>• Passing & Playmaking: assist rate, turnover rate (lower is better)<br>• Rebounding: rebound rate<br>• Steals & Blocks: steal rate, block rate<br>• Attacking the Basket: shots within 3 ft, free-throw attempts per 10 shots<br>• Three-Point Style: shots from three, average shot distance<br><br>Top-quarter ranks are highlighted; others stay neutral. The bar remains the rating, labelled "Bars are ratings (percentile, 0–100)"; "50 · middle" is now a plain "50" scale mark. Raw averages are never drawn on the percentile axis. Ineligible seasons show values and averages, unranked. Player DNA and Career Explorer | style_qa: every input's value, recomputed average and recounted rank on 4 profiles | Verified; **needs physical-iPhone verification** |
| 93 | Archetype cards: averages added, ranks kept | Rows showed value and rank only | Same aligned columns as Playing Style (all of each rating's inputs, including turnover rate); comparison group stated once ("Compared with the 377 eligible players of 2025-26… their average and his rank"). Details: "Ratings compare players from the same season. Higher ratings mean more of the measured activity, not necessarily better overall performance." + compact rule rows | Vitest audit of all 11,635 seasons: inputs, values, recomputed averages, above-average flags, recounted ranks, ineligible unranked | Verified |
| 94 | Composite strengths (Gobert) | Gobert 2025-26's lead said "rebounds and gets steals and blocks" with a steal rate T-283rd (below average) | The lead names only inputs ranked in the top quarter of eligible players. Gobert: "A big man who protects the rim and rebounds at a high rate, without being a primary scoring option." "Without being a primary scoring option" only when usage isn't top-quarter. If no input stands out, the rating is restated without praise | Vitest: every lead parsed into known phrases; every strength phrase backed by a top-quarter input, every "not primary" by non-top-quarter usage (all 11,635) | Verified |
| 95 | Year-over-year claims | "His steals and blocks grew enough" implied both rose; Gobert's steal rate didn't change | Role changes name the rating that crossed which rule line, with its inputs last season → this season as measured: "his Steals & Blocks rating reached the Defensive Anchor line (steal rate 1.2% → 1.2%, block rate 4.1% → 4.5%)". A rating that fell while usage rose is shown with both numbers. No "increased/grew/improved" wording | Vitest: all 3,934 role changes: every crossing re-checked against the stored ratings and rule line, every input pair equal to the measured values | Verified |
| 96 | One-row mobile navigation | Tabs wrapped to two rows on phones | The shared strip never wraps: one row that scrolls sideways, with an edge fade and chevron on the side that has more. The current tab is scrolled into view by moving the row only (no vertical jump). 44px targets; one row on desktop | nav_qa at 320/375/390/430/1280: one row, current tab visible, fade when overflowing, sideways scroll without page movement, accessible names | Verified; **needs physical-iPhone verification** |
| 97 | Compare not a dead end; current-season Compare mode | Compare had no player navigation, and the search on this season's Compare opened the historical one | Historical Compare: a strip per player, labelled by first name ("Giannis:", "Rudy:"), opening that player's DNA/Career/Shots/Games at the compared season. This season's Compare: the same for players with a COURT DNA history. Its search stays in this season's comparison (empty side filled, else the second replaced). A player without 2026-27 games gets "…can't be added to this season's comparison", with Historical Compare offered, never switched to | nav_qa: labels, links, Compare → Gobert's Shot Chart, Back, current-season refusal and alternative. Vitest (playerViews): mode kept, fill rules, refusal text | Verified; **needs physical-iPhone verification** |

**Real edge cases in the tests:**
- Giannis 2025-26: usage 37.0%, 2nd of 377.
- Gobert 2025-26: block rate T-26th, steal rate T-283rd.
- Jokić 2025-26: free-throw attempts per 10 shots, 35th; shots within 3 ft, T-188th; not "attacks the rim".
- Duncan 2015-16: block rate T-33rd of 350 on 1.3 blocks per game.
- Valančiūnas 2025-26: rebound rate 7th, rebounds per game 106th.
- Kolek 2025-26: assist rate 24th, assists per game 135th.
- Jaxson Hayes 2025-26: true shooting 3rd, PPG 259th.
- Embiid 2024-25: 19 games, shown unranked with the reason.
- 3,934 archetype changes; ties.

**Fan-first audit of other features (not changed in this phase):**
- Player Map: Style Match is a similarity score, so an average benchmark doesn't apply. It already says "similarity, not a %".
- Compare's paired bars: still labelled "50 · middle". The measured-input table could be reused there.
- Current-season pages: box-score averages could be compared with current-season eligible-player means once a minutes threshold is set for a season in progress.
- DNA Daily / Game DNA: the match chart already explains its era-average midline. Its percentile badges could add the game's raw numbers.
- Build a Five: lineup-fit scores are composites with no league benchmark, so explain them rather than add averages.

**Limitations:**
- Averages are unweighted means of eligible players. A league-wide rate (e.g. total points / total games) would differ; the methodology says so.
- The "top quarter" line for calling an input a strength is a site convention, documented on the methodology page.
- Seasons outside the eligible group are compared with averages but never ranked, and their leads restate the rule.

**Found during regression and fixed (Dec 10):**
- mobile_qa: at 200% text on 320/390px, the measurement table's fixed columns made Jason Kidd's Career and DNA pages wider than the screen. The table now switches by available width (container query): aligned columns from 15rem, otherwise each line stacks as "12.9% · avg 19.4% · 340th". Rerun: 527/527.
- a11y_perf: Player DNA's desktop layout shift rose to 0.130 (limit 0.10) because the measurement rows and the archetype sentence arrived after first paint. Their space is now reserved while they load. Rerun: 0.011 desktop, 0.000 phone.
- Preview check: on Compare, a pick that changes only the query left the search panel open. It now closes after any pick (nav_qa check added).
- The final suite once failed with "connection refused" because I rebuilt the local server during the run. Rerun: 98/98.
- The cloud environment restarted once mid-run; the affected suites were rerun from the start.

**Regression on the final code:**
- Unit tests (Vitest): 706. `verify_stats.py`: 172,687/172,687.
- Browser suites: career 547, nav 104, style 306, webkit 105, mobile 527, a11y_perf 24, final 98, evolution 72, compare_mobile 112, compare_race 52, pregame 35, typography 584, reliability 83, release 168, seasons 135, copy 70, clarity 43.
- eslint and tsc clean.

## Simplify the latest pass; Compare navigation (Dec 10, owner's iPhone review)
Owner: "Accurate data does not mean all data needs to be visible." Success = Gobert's card makes sense at a glance, Playing Style is easy to scan, Compare lets you move around without Back. Calculations, averages, ranks and classifications are unchanged.

| # | Requirement | Change | Tests | Status |
|---|---|---|---|---|
| 98 | Archetype card: one sentence and at most two standout statistics | Card face: name, the one-sentence description, 0–2 standout lines, a one-line role note ("New role: he was a Glass-Cleaning Big in 2024-25."). Shared selection rule (`cardEvidence`): only conditions the season met (never a below-the-line one); a rating's own measured input counts if it ranks 15th or better by absolute rank among eligible players. Only if none does, the per-game number for the same activity counts under the same test, labelled "per game". Best rank first, one per condition, at most two; nothing qualifying → no statistic. All measurements, averages, ranks, the rule and the full role-change explanation are under "How this was decided" | Vitest: all 11,635 seasons follow the rule (recounted ranks ≤15, ties, best line per condition chosen, per-game only when no own input qualifies, the right count, never for ineligible seasons). career_qa: card face has ≤2 lines, each a recounted top-15 rank; no measurement rows on the face; details hold them | Verified; **needs physical-iPhone verification** |
| 99 | Gobert | His rating inputs don't reach the top 15 (block rate T-26th, rebound rate 19th; steal rate T-283rd). The per-game numbers do: rebounds per game 11.5, tied 4th of 377; blocks per game 1.6, tied 8th of 377. The card shows those two, labelled per game. Steal rate and scoring are not on the card face | Vitest pins the exact two lines | Verified |
| 100 | Playing Style easy to scan | The default view is the bars again, with name, one-line description and a two-line key ("Percentile vs. 2025-26 eligible players (500+ min, 20+ games). Tap a category for his numbers." / "Tendencies, not quality…"). Each category name is a button (`aria-expanded`, 44px) that opens his numbers for that category only (value, eligible-player average, rank; "Not ranked…" for ineligible seasons) and closes again. The key is shown from first paint (no layout shift) | style_qa: no figures before a tap; each category opens its inputs with recomputed average and recounted rank; closes again | Verified; **needs physical-iPhone verification** |
| 101 | Compare in the player navigation | Cause: Player DNA's Compare tab opens Compare with one player, and that state had no strip. Both states now show the strip directly under the title: one per selected player, labelled by surname (full name if both share one), opening his DNA, Career, Shot Chart and Games at the compared season. This season's Compare keeps its own strips and mode | nav_qa at 390 and 1280: Gobert DNA → Compare (one player, strip visible without scrolling) → Gobert Career Explorer with no Back or search; two-player Compare → the other player's DNA; Back returns to the same comparison | Verified; **needs physical-iPhone verification** |

Limitations:
- When neither a rating input nor its per-game number reaches the top 15, the card shows no statistic. That is common for role players, by design.
- Ratings with no per-game equivalent (Attacking the Basket, Three-Point Style, Scoring Efficiency) can only qualify through their own inputs.

| 102 | Compare's season-repair note could vanish (found by reliability_qa) | A link with a season a player never played (e.g. LeBron 1989-90) is corrected to his latest season with a note. Reproduced: in 3 of 20 loads the address was corrected but the note never appeared. Correcting the address about 200ms after load can remount the page component or, before the router is ready, reload the page ("execution context destroyed by a navigation"), dropping the note held in component state. The Compare strip now loads the players index earlier, so the correction happens sooner and the race was hit more often; the bug itself predates this pass. Fix: the note is also kept in the tab's session storage and restored after mount, shown only on the corrected pair. The suite's check now asserts the settled outcome (corrected, explained, Player 1 kept) instead of a transient state | Reproduction: 0 of 25 loads without the note (was 3 of 20). reliability_qa rerun twice | Verified |

| 103 | Archetype explanations for typical and balanced players (evidence hierarchy tiers 2–3; Grimes) | Cause: card statistics required a top-15 rank and every Balanced season got the same generic sentence, so players like Quentin Grimes 2025-26 (no measurement in the top quarter) had no real explanation. Shared logic (`lib/archetypeFan.ts`): tier 1 unchanged (top-15 evidence, Gobert's per-game lines). Tier 2, only when tier 1 is empty: up to two measured inputs beside the eligible-player average, no rank claim. Specialists: the met conditions' inputs the lead names (top quarter), else a tendency. Balanced: the lead names his tendencies ("draws more free throws and takes more of his shots from three than the average eligible player, but his overall mix doesn’t match a specialist role"). A tendency = better than the eligible-player average by at least 10% of it AND ranked in the top half (so a skewed average can't make an ordinary value look high). Tier 3, ranked Balanced with no tendency: "no part of his game is clearly above the eligible-player average, so no specialist role fits." Unranked seasons keep the plain sentence. Classifications, averages, ranks and styling unchanged | `tests/archetypeFan.test.ts`: all 11,635 seasons recompute every observation's value, average, gap and rank, and each Balanced lead; pins for Grimes, Cody Williams (tier 3), Grayson Allen (ordinary specialist), Gilgeous-Alexander and Gobert (tier 1 only). A loosened rule (2% / top 60%) fails 3 tests. Rendered at 390 and 1280 px | Implemented; Grimes passed owner's physical-iPhone review (Dec 11) |
| 104 | Archetype edge cases found on iPhone: ordinary specialists (Tobias Harris) and Balanced players with strong single tendencies (Lonzo Ball) | Cause: a met condition with no top-quarter input and no tendency fell back to restating the rating ("A big man who has a real scoring role.", no line), and every Balanced lead was hard-coded "all-around"; Balanced players could never show ranks, and tier-2 verbs read rates as counts ("gets more steals"). Shared logic (`lib/archetypeFan.ts`): per met condition, the lead and card line use the strongest supported reading: top-quarter strength (unchanged) → tendency ("…more … than the average eligible player") → near average, within 10% either way ("scores about as much per possession as the average eligible player", shown beside the average). Balanced leads never say "all-around": verified top-15 inputs are named and shown with their ranks (one per idea, at most two) with "but his overall mix doesn’t match a specialist role"; else tier 2; else tier 3. Rate wording: "gets steals on more opponent possessions", "draws more free throws per shot", "assists on a larger share of teammate baskets". Specialist strengths, tier-1 evidence, Gobert, classifications and styling unchanged; Grimes keeps both lines (sentence: "all-around" dropped, "per shot" added) | Audit over all 11,635 seasons: each "more than average" claim is a recomputed tendency, each "about as … as" claim is recomputed within 10%, a rating restatement only when nothing is measurable, Balanced ranks recounted, no "all-around", every eligible specialist season has a supporting line. Boundary test for both thresholds. Pins: Harris, Ball, Grimes, Cody Williams, Grayson Allen, Gilgeous-Alexander, Gobert. Rendered at 390 and 1280 px | Implemented; Ball and Gobert passed owner's physical-iPhone review (Dec 11); Harris did not, see 105 |
| 105 | Tobias Harris 2025-26: Interior Scorer explanation doesn't establish interior scoring (owner's physical-iPhone review, Dec 11) | Unresolved user-facing classification/explanation mismatch. The card is mathematically accurate ("A big man who scores about as much per possession as the average eligible player."; points per 100 23.2 vs 22.5) but not why the role is about interior scoring. He meets only the fallback Interior Scorer rule (Big, Scoring 55th+; his 55.4), which has no Rim Pressure condition; shots within 3 feet 16% (average 25%, T-259th of 377), free-throw attempts per 10 shots 2.4 (average 2.6), Rim Pressure rating 37.7. Owner: no change to classifications, calculations, wording or UI for now. Required investigation in the independent pre-release audit (APPROVED_DECISIONS.md): whether the classification is supported by interior-scoring measurements, and similar mismatches across other seasons (at minimum the 646 fallback-rule seasons, 602 eligible) | None yet (documentation only; Harris's current card is pinned in tests/archetypeFan.test.ts) | Open, unresolved: blocks release |
| 106 | Standout performances listed top scorers, not standout games (Phase 3 Task 1, Dec 11) | Cause: `standoutsOn` ranked only by points, so on Dec 10 2026 Keyonte George (26 pts, 13 ast) and Alperen Sengun (21/10/11 triple-double) were left out for 31-34 point games, and rows gave no reason. Change: `standoutPerformancesOn` (derive.ts). Eligible: 10+ PTS, REB or AST, or 5+ STL or BLK (defensive edge case, Dec 11: no player reached 10 steals or blocks in 7,843 player games through Dec 10; 5+ steals 0.43%, 5+ blocks 0.31%, rarer than 10+ assists 1.98%; 4 rejected because 4+ steals is 1.94% and let "20 points and 4 steals" into the top five). "Double-/Triple-double" counts only 10+ categories. Rank: fewest player games this season (final competitive games through that date) that reached all of the line's qualifying numbers; ties by more qualifying categories, larger total, player id. Featured line excluded before ranking. Each row has one reason from its own box score ("Double-double: 26 points and 13 assists. 5 of 7,843 player games this season reached both."). Played-like percentile labelled "match strength" (model unchanged). "Incomplete: X of Y games final" when some games are unfinished. `standoutsOn` kept only as the featured story's early-season fallback | `tests/standoutPerformances.test.ts` (selection incl. triple-double, playmaking, rebounding, 7-steal and 7-block games without hard-coded players; 4-steal/4-block games don't qualify; defensive lines never labelled double-doubles; exact counts; ordering; determinism; featured exclusion; later games don't change an edition; reasons; partial night; postponed games; opening night; no eligible lines). `final_qa.py`: reason on every row and its numbers match the cells, match-strength label, Played-like text inside its column, phone table fits Phone layout (owner's iPhone screenshot, Dec 11: crowded, numbers repeated, blocks/steals not visible): below 640px the table is replaced by stacked entries (name, matchup, stat line with PTS/REB/AST plus STL/BLK when they qualified, "Only N matching player-games this season", Played like with match strength); table unchanged from 640px. Tests: `standoutStatLine`/`standoutRarityShort` unit tests; `final_qa.py` phone entry checks; `webkit_qa.py` taps on every visible part of an entry Played like on every entry (Dec 11): the homepage labelled every no-match "Sample too small" and the phone list hid it; Davis, Young and Kyshawn George (Dec 10, 33-35 min, 14-15 shots) were eligible but the model found no close season (their Game DNA agrees). Now each entry shows the match or its real reason (`playedLikeUnavailable`: "No past season close enough", "Too small a sample (needs 20 min, 8 shots)", "Not available yet"); model unchanged. Tests: `gameMatchLive.test.ts` (each reason), `final_qa.py` phone check | Fixed, not fully verified: preview checked on 8 real slates (Oct 20 to Dec 10) with counts recomputed independently from Game DNA box scores; local fixture build at 1440/1024/768/390/360 px. **Needs physical-iPhone verification** |
| 107 | Game DNA player selector showed Kelly Oubre Jr. as "Jr." (owner's iPhone, Dec 11) | Cause: Game DNA (and a few other places: career bars, Compare shot link and view labels, Compare current labels) took the last word of the name, so a generational suffix became the "surname"; six other copies stripped suffixes but split particle surnames ("Van Exel" -> "Exel"), and photo initials read "KJ". Change: one shared `lib/names.ts` (`surname`, `initials`): drops Jr./Sr./II-V, keeps compound and particle surnames (Gilgeous-Alexander, Van Exel, Mbah a Moute); every copy now uses it | `tests/names.test.ts` (suffixes, compound/particle names, every Dec 10 Game DNA name, model explanations, initials, Compare short names). `final_qa.py`: no selector button starts with a suffix | Fixed, not fully verified: preview checked; **needs physical-iPhone verification** |
| 108 | Eligible games past the quality bound showed no historical season (owner, Dec 11: Davis, Young, Kyshawn George) | Cause: `matchGame` ranked every season but returned nothing when even the closest was past MAX_DISTANCE (6.025), so the pages hid it. Change: `matchGame` also returns `nearest` (rank 1 of the same ordering; matches, ranks, bound unchanged); `computeMatchView` returns status "nearest" with that one season when none qualifies (cache key bumped). Game DNA (`allowNearest`) and Standout performances show it as "Closest historical season — not a close match" with its percentile and no strength word; qualifying matches keep their slots and look; too-small games still get the insufficient-sample note; the featured story is unchanged | `gameMatch.test.ts` (nearest = rank-1, matches unchanged), `gameMatchLive.test.ts` (nearest view is the model's rank-1 season, past the bound, <77; qualifying view unchanged; small sample ineligible). `final_qa.py`: weak entries marked and never given a strength word | Fixed, not fully verified: preview checked; **needs physical-iPhone verification** |
| 109 | Desktop Standout table: "Too small a sample (needs 20 min, 8 shots)" ran into the Game column (Baylor Scheierman, 1440px; found in Task 2 investigation, Dec 11) | Cause: the no-match reason inherited the table's no-wrap; the other Played-like text already wrapped. Change: that span wraps (`block whitespace-normal`, `DailyEdition.tsx`); table and phone entries unchanged | `final_qa.py`: no standout cell's content wider than its cell | Fixed, verified on a local build with live data at 768/1024/1280/1440 (text inside its cell, no page overflow); phone entries unchanged at 320/390/430 |
| 110 | Large background logos too strong (Phase 3 Task 2, owner, Dec 12: about 45%) | Owner direction, replacing ~85% (#43, Dec 8) | `lib/portraitLogo.ts` (`ESPN_LOGO_OPACITY` 0.45, per-logo range 0.40-0.50), `.story-watermark` 0.45; positions, wash and stripe unchanged; phones still show badges only | `tests/portraitLogoBeside.test.ts` (every team and era 0.40-0.50; story 0.45); `mobile_qa.py` `[logos *]` range | Fixed; verified locally at 768-1440 and on the preview with real logos (story 0.45, matchup 0.45-0.50, no logo over story text, none on phones); awaiting owner's final visual approval |
| 111 | Historical seasons showed today's logo for franchises that kept their name and city (Phase 3 Task 2; owner approved Dec 14) | Cause: `IDENTITY_SINCE` used the current mark for any season after a franchise's present identity began: 7,692 of 11,635 player-seasons (66%, 24 franchises), plus the Nets (2012-13 to 2023-24) and Pelicans (2013-14 to 2022-23) whose marks changed in 2024-25 and 2023-24. Change: 71 primary-logo eras from each franchise's SportsLogos.net primary-logo history (Knicks cross-checked with the team's NBA.com logo page) added to `HISTORICAL_LOGOS`; 66 files (five colour-shade-only refreshes, under 3% pixel difference, share a file: LAC 2015-16/2018-19, LAL 1999-00/2017-18, NYK 2011-12/2022-23, ORL 1989-90/1998-99, WAS 1997-98/2007-08), converted like the existing 12 (transparent, trimmed, 320px WebP; solid backgrounds removed from the edges only); `LOGO_SINCE` now records when each current mark began (BRK 2025, NOP 2024, HOU/MIN 2027, ...); visibility weights measured the same way (`lib/logoWeight.ts`, method re-checked against the recorded values within 1%); /credits links SportsLogos.net. Current-season logos, former identities and multi-team rows unchanged | `tests/teamLogos.test.ts`: every era's first/last season and the hand-off to the next mark or today's, for every franchise; Curry 2015-16 (GSW-2011), LeBron 2008-09 (CLE-2004), Garnett 2003-04 (MIN-1997); no data season falls back to today's mark; every file weighted; current-season views unchanged; former identities unchanged. Full unit suite 759/759 | Fixed and accepted by the owner (Dec 14); preview: all 78 files served and hash-identical |
| 112 | Four era logos unreadable at display size (preview verification, Dec 14; owner approved fix) | Jazz 2022-25 all black (0% visible on dark cards); Rockets 2003-19 thin red wordmark (red line as a badge, near-invisible on the red field); Jazz 2016-22 navy on navy; Blazers 1990-2002 4:1 wordmark 3px tall in a 14px badge. Change: optional per-era `badge`/`backdrop` versions in `HISTORICAL_LOGOS`, chosen by `TeamLogo` (`use: "badge"`) and `portraitLogo` (`use: "backdrop"`); primary stays the default and every other era is unchanged. Versions are the same era's SportsLogos.net artwork: Jazz 2016-22 the team's "on dark" note (badge) and full mark (backdrop); Rockets 2003-19 the "R" alternate (badge) and its white reverse (backdrop, weight 0.013 -> 0.126); Blazers 1990-2002 pinwheel alternate (badge; behind portraits the readable primary stays). Contrast treatments (black drawn white, shape unchanged): Jazz 2022-25 note and primary (no dark version catalogued), Blazers pinwheel's black stripes. Weights measured; /credits notes the alternates and treatments | `tests/teamLogos.test.ts`: badge/backdrop/default per era, exact season coverage and neighbours, no other era affected, files and weights, current-season badges unaffected; evened-out test now caps only the Bullets wordmark. Full unit suite 764/764 | Fixed and accepted by the owner (Dec 14); verified on the preview at desktop and 390px. Accepted limitation: 2016-22 Jazz note outline faint at 14px |
| 113 | Standouts looked final while games were unfinished: Wembanyama (46/15/8, Dec 13, LAC@SAS in OT) missing from the list (owner, Dec 14) | Cause: not the ranking. Replayed through the site's code, he ranks 1st (46 pts + 15 reb: 3 of 8,171 player games) once his game is final and is absent in every state before (he was never the featured story: +14.4 vs Nesmith's +20.9). The game finished late and the source publishes in batches, so the Dec 13 edition showed a provisional top five with only a small "Incomplete" note. Change (status clarity only; ranking, thresholds and limit unchanged): while any of the date's games isn't final, the heading reads "Standouts so far" and a highlighted note gives "X of Y games final" and says the rankings may change; complete nights show "Standout performances" with no provisional wording. A game counts as final only once its box score is in (the source can publish a score first); postponed and cancelled games never hold a night open. Applies to every date, including past dates with incomplete source data | `tests/standoutPerformances.test.ts` (final score without box score, cancelled and postponed games, partial nights); `final_qa.py` heading/note agree. Dec 13 reproduced with the real source served locally (`LIVE_DATA_BASE_URL`): pending -> "Standouts so far", 5 of 6, no Wembanyama; final -> "Standout performances", Wembanyama 1st; 1440 and 390px, no overflow | Fixed; preview verified for a complete night (Dec 13: normal title, Wembanyama 1st); provisional state verified locally with the real data (first live check: the next evening slate); **needs physical-iPhone verification** |
| 114 | Back from a historical season opened in Game DNA lost the comparison (navigation audit, Dec 14: Wembanyama → Garnett 2003-04) | Cause: the page's address held only ?player= (no section, no match), so after Back it re-ran the one-time box-score focus (landed at the box score, y 2825 vs the comparison at 939) and reset the match choice. Change: choosing a player or match in "Who did they play like?", or opening a season from it, records `?player=&match=#played-like` with `history.replaceState` (no new history entry); an address with #played-like lands on that section. The player page's selected game links there as "See who he played like". Plain game links unchanged (no scroll; ?player= alone keeps the box-score focus) | Browser run (local build, real data, 1440 and 390): player page → section → Garnett → Back/Forward/Back lands on the section with the same player and match; #3 match kept after Back and on a direct visit; picking a match doesn't move the page; direct game page stays at the top | Fixed; verified on the preview (desktop) and the local build (1440 and 390px); **needs physical-iPhone verification** |
| 115 | Compare → Shot Chart → Compare lost the second player (navigation audit, Dec 14: James vs. Wade 2008-09) | Cause: Shot Chart links from Compare carried one player-season. Change: from a two-player Compare (view strip and "full shot profile" links) the link adds `compare=a_season,b_season`; Shot Profiles keeps it while exploring and, while the player shown is one of the pair, offers "Back to James vs. Wade, 2008-09" to the exact pair. The Compare tab (one player) is unchanged; direct visits show no back link | `tests/playerViews.test.ts` (round trip, invalid input ignored, labels incl. different seasons and shared surnames); browser run 1440/390: link → back link → both players restored; browser Back/Back; direct visit; no overflow | Fixed; verified on the preview (desktop) and the local build (1440 and 390px); **needs physical-iPhone verification** |
