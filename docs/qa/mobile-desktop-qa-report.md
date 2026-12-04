# COURT DNA 2.0 — Mobile & desktop QA and fix pass

Branch `court-dna-2`, commits 49f7be4 (bugs A–C) and 35d6183 (everything else).
Previews: live data https://court-dna-basketball-analytics-k0cb6roig-harjot-sandhu.vercel.app ·
live data off https://court-dna-basketball-analytics-oelrzn5rh-harjot-sandhu.vercel.app.
Not merged, not deployed to production.

## 1. Issues: severity, cause, resolution

| # | Issue | Severity | Root cause | Resolution | Verified by |
|---|---|---|---|---|---|
| B | Upcoming games could not be opened on iPhone | Critical | WebKit does not make a `<tr class="relative">` a containing block. The full-row link of each Standout performances row (`.ix-hit::after`, `position:absolute; inset:0`) escaped its row and covered the page, so a tap on a game card actually hit a standout link. Chrome was unaffected, which is why it never showed in Chromium tests. | Row gets `transform: translateZ(0)` (WebKit honours that as a containing block) and the table wrapper is `relative`. Game cards are now one real link each (status included in its accessible name), with the follow star a separate button. Scheduled games still marked "scheduled" 10 min after tip-off now read "7:30 PM ET · awaiting result" and the pregame page says the box score is pending. | WebKitGTK hit-tests: every card and every visible cell of every standout row resolves to its own link, nothing attaches to the page (16 routes). Finger taps at 5 points of a card in Chromium touch emulation. Click on the preview opened the pregame page at the top. |
| C | Navigation opened pages partway down | High | Next 16 no longer overrides CSS `scroll-behavior: smooth` during navigation unless `<html data-scroll-behavior="smooth">` is set. The scroll-to-top was animated, so a new page painted at the old position (measured: 7,430 px) and slid up. | `data-scroll-behavior="smooth"` on `<html>` — Next's own mechanism. No custom scroll handlers, no history patching. | New page at y=0 immediately; Back/Forward restore (2,500 px → 2,500 px); anchors land on their section (60–200 px from top); same-page preset taps and menu open leave scroll unchanged. Chromium, WebKitGTK, slow network. |
| A | Featured comparison: portraits and Style Match ring overlapped on phones | High | Desktop three-column grid (photo · ring · photo) was kept at every width, so 1-fr columns were narrower than the portraits. | Phone arrangement: ring + verdict + "Compare →" as one row on top, the two players side by side beneath, portraits fluid to their column (fixed 0.73 aspect), presets as a 2×2 grid of 44 px buttons. Desktop unchanged. | Geometry check for all 4 presets at 320, 360, 375, 390, 414, 430, 768, 1440: zero overlap, everything inside the card. Preview with real photos: 0 overlap at 320/390/1280. |
| 4 | Opening the mobile menu or search pushed the page down | Medium | Menu and search panel were in normal flow below the header. | Both are overlays below the sticky header (max height = screen, scrollable). | Real-tap test: scroll position unchanged when opening either. |
| 5 | Player Evolution: "+8.8" collided with "22.4" at 320 px | Medium | Value and change forced onto one line. | The change wraps under its value. | Geometry check at 320 + screenshot D. |
| 6 | Larger text settings broke layouts | Medium | Several boxes sized in rem next to text that can't wrap. At 150% text: score ran onto the date in the game header; top-performer card cut off the name and points; "Closest overall match" label overflowed; standouts table and Player Map widened the page. At 200% text: radar labels collided; header overflowed on phones. At 640 px: Game DNA match picker truncated names ("Sam …"). | Score size capped by screen width; performer photo column capped in px with wrapping lines; label and long names wrap; standouts table scrolls inside its own box; match picker stacks until 1024 px; header logo and buttons fit; radar labels grow up to 150% then stop (browser zoom still scales the whole chart). | Real Chromium text-size setting (24 px and 32 px default font, which also moves breakpoints like a user setting does): 150% clean on all pages at 390, 720, 1280; 200% clean at 720 and 1280. Screenshots E, F, G. |
| 7 | Touch targets under 44 px | Low | Shot Profile All/Made/Missed, Closest Matches checkbox, Game DNA player names. | 44 px on touch devices (pointer: coarse) / enlarged hit area. | Audit of every control on every route at 320–430. |

## 2. Testing

All counts are from runs against the final local builds (live data on, port 3100; live data off, port 3101).

| Suite | Result |
|---|---|
| Unit tests (Vitest) | 588/588 · lint and tsc clean |
| mobile_qa (new) | 240/240 |
| webkit_qa (WebKitGTK 2.52) | 64/64 |
| release_qa | 168/168 |
| final_qa | 99/99 |
| polish_qa | 119/119 |
| lineup_ui_qa | 156/156 |
| sim_ui_qa | 114/114 (one intermittent miss in an earlier run; passed on rerun) |
| shot_ui_qa | 111/111 |
| reliability_qa | 83/83 |
| photo_qa | 85/85 |
| evolution_qa | 75/75 |
| pregame_qa | 35/35 |
| showcase_qa (on / off) | 25/25 · 25/25 |
| a11y_perf_qa (on / off), axe | 24/24 · 24/24, no axe violations |
| motion_qa (reduced motion) | 19/19 |

Coverage:
- **Widths:** 320, 360, 375, 390, 414, 430, 768, 1024 (and 1024×768 landscape), 1280, 1440, 1920.
- **Input:** touch (finger taps at coordinates, not element clicks), mouse, keyboard (Enter on cards, focus rings).
- **Text and zoom:** larger text 150% and 200%; browser zoom 200% (= the 640 px layout); reduced motion.
- **Slow network:** 400 ms latency, 400 kbit/s, 4× CPU. No errors; CLS 0 (Player Map 0.023); navigation opens at the top and Back restores.
- **Preview with real photos:** all main pages at 320/390/1280, no sideways scroll, no broken images, 4 presets with 0 overlap.

**Not available here:**
- No physical iPhone. WebKit was tested with WebKitGTK (same engine family, Linux, minimum window about 460 px) and Chromium touch emulation.
- Firefox could not be installed in this environment.

### Why the earlier suites missed these defects
- **Hit-testing:** Bug B is WebKit-only. Earlier suites ran in Chromium and used `locator.click()`, which targets the element directly rather than whatever is on top at that point on screen. The new tests tap screen coordinates and check `elementFromPoint` in WebKit.
- **Scroll position:** earlier tests waited for scrolling to settle, and the animated scroll did finish at the top. The new tests read the position immediately after navigation.
- **Layout:** earlier checks looked for content wider than the screen, not for elements overlapping each other. The new audit compares text boxes pairwise, checks portrait/ring geometry, and flags text cut off by a clipping container.
- **Text size:** never tested before. It's now tested with the browser's own font-size setting.

## 3. Before/after screenshots
Before/after pairs are in `docs/screenshots/court-dna-2/mobile-qa/`:
- **A:** `A-featured-compare-390-before-after.jpg`
- **B:** `B-after-pregame-390.jpg`, `B-after-daily-cards-390.jpg`
- **C:** `C-navigation-opens-at-top-390-before-after.jpg`
- **D:** `D-evolution-averages-320-before-after.jpg`
- **E:** `E-game-header-text150-390-before-after.jpg`
- **F:** `F-game-match-options-640-before-after.jpg`
- **G:** `G-style-radar-text200-1280-before-after.jpg`

## 4. Performance
- **Old vs new build:** essentially unchanged.
  - CLS improved from 0.004 to 0 on home and DNA Daily.
  - JavaScript grew by at most +1 KB per route.
- **Lighthouse (local):**
  - Desktop performance 99–100.
  - Mobile ~67–74. That figure is depressed because the sandbox can't reach the external photo CDN; it isn't comparable to production.
  - Its target-size flag on Compare's "Show shots" switch is a false positive: the sticky header skews its measurement, and `elementFromPoint` hits the switch itself.

## 5. Remaining limitations
- **Untested environments:** no physical iPhone or iPad, and no Firefox.
- **200% text on a phone:** on a 390 px phone with text at 200% (beyond iOS's normal web text sizes), the stat grids and the Player Map still overflow.
  - WCAG reflow (a 320 px layout, i.e. 400% zoom) passes.
  - 200% text passes from 720 px up.
- **Radar labels** stop growing past 150% text. Browser zoom still enlarges them.
- **Mobile Lighthouse** has to be re-measured on the production domain.

### Manual iPhone checklist (Safari, before merging)
1. **Home, featured comparison:** tap each of the 4 presets. Portraits and the score ring must not overlap, and "Compare →" must open Compare.
2. **DNA Daily scoreboard:** swipe the strip, then tap an upcoming game. Its pregame page must open at the top. The star must toggle without opening the game.
3. **Final game card:** tap one, and Game DNA must open at the top. Back must return to the same scroll position.
4. **Standout performances:** tap a row, and that player's game must open. Elsewhere on the page, taps must not open a standout.
5. **Menu and search:** open the menu and search. The page must not move, and typing "Kidd" in search must list players. Focusing the field must not zoom.
6. **Anchors and Back:** open Methodology from the menu, follow an in-page link, then use Back.
7. **Larger text:** repeat 1–3 with Settings → Accessibility → Display & Text Size → Larger Text one step up, and with Safari's page zoom (aA) at 125% and 150%.
8. **Landscape:** rotate on the home page and on Game DNA.

## 6. Release assessment
| Acceptance item | Status |
|---|---|
| A, B, C fixed and reproduced on mobile | Fixed. Reproduced and verified in WebKitGTK and Chromium touch emulation; physical iPhone pending (checklist above) |
| Every main page visually inspected on phone and desktop | Done (local + preview) |
| Touch, mouse and keyboard work | Done |
| All four featured comparisons correct on mobile | Done (0 overlap at all phone widths, real photos) |
| Upcoming, live and final states correct | Done (scheduled, live, delayed/awaiting, postponed, final) |
| No critical accessibility, rendering or runtime errors | None found (axe clean, no page errors) |
| Performance results and limitations documented | This report |
| Before/after screenshots and final report | This report + screenshots |

**Verdict:** release candidate. It's ready for your approval after the iPhone checklist above passes on a real device; that's the one thing this environment couldn't verify directly.
