# COURT DNA 2.0 — Mobile & desktop QA and fix pass

Branch `court-dna-2`. Round 1: 49f7be4 (bugs A–C), 35d6183. Round 2 (Dec 7): 5c258fe, 3f76953, 9b10c16.
Previews of the final commit: live data https://court-dna-basketball-analytics-p2xbpnlhp-harjot-sandhu.vercel.app · live data off https://court-dna-basketball-analytics-fgfd7zzwo-harjot-sandhu.vercel.app.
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
| 8 | 200% text on a phone, and Safari page zoom, lost content | Medium | Tailwind's spacing scale is in rem, so with enlarged text every padding, gap, avatar and button doubled too, leaving ~150 px for content in a card on a 390 px phone; "…"-shortened names hid information; button rows ran off-screen (the career "next season" arrow could not be reached). Safari's aA page zoom narrows the page to 260 px (150%) or 195 px (200%). | One `em`-based media query (it follows the reader's text setting, so it cannot match at normal size on any phone ≥ 280 px): spacing keeps its normal pixel size while text stays enlarged; long words, shortened names and never-wrap text wrap; button rows wrap; a few grids stack (featured presets and players, Player Map panel, shot-area tiles, performer cards, Player Evolution header). Style radars keep their drawn size and scroll inside their own box (charts are exempt from WCAG reflow). Form fields grow with the setting, never under 16 px. | Chromium's real text-size setting at 150% and 200% on 320–430 px, plus 195 and 260 px at normal size for page zoom: 13 routes, no sideways scroll, nothing cut or overlapping; real taps at 200% on menu, search, all 4 presets, a game card, both career arrows, Player Map zoom and list. |
| 9 | Compare looked blank while loading on a slow connection | Medium | A plain "Loading…" line, then ~5 s of near-invisible dark placeholders with no text. | One loading state from first paint: the page title, "Loading player data…" (announced to screen readers), visible placeholders. Load errors keep their retry panel. | Throttled (400 ms, 400 kbit/s, 4× CPU): title and message present at every 0.5 s sample until the comparison renders at ~14 s. Regression test added. |
| 10 | Tablet Game DNA header cut real team names ("MINNES…", "OKLAHO…") | Medium | Name and score side by side from 640 px; the fixture's short "Team 26" names hid it. Found on the preview with real data. | Below 1100 px the name sits above the score and may wrap to two lines; phones and ≥ 1100 px unchanged. | Preview, real games at 640–1440 px: every name whole. Regression test with real-length names. |
| 11 | Synthetic QA data could be served if misconfigured | Low (safeguard) | QA builds read the synthetic fixture through `LIVE_DATA_BASE_URL`; nothing stopped that variable being set on a deployment. | Deployments ignore it in Production, and on Previews unless it is a public https address. | Unit tests (`tests/liveSourceUrl.test.ts`); preview pages scanned for synthetic names: none. |

## 2. Testing

Final local builds (live data on, port 3100; live data off, port 3101). The synthetic fixture was regenerated on Dec 7
(same seed and IDs; games through Dec 5, Dec 6–8 scheduled) so "today" again has upcoming games.

| Suite | Result |
|---|---|
| Unit tests (Vitest) | 592/592 · lint and tsc clean |
| mobile_qa | 340/340 |
| webkit_qa (WebKitGTK 2.52) | 64/64 |
| release_qa | 168/168 |
| final_qa | 98/98 |
| polish_qa | 53/53 (today's synthetic headline game has no convincing match, so the 16 match-card checks take their "not eligible" branch; 119/119 on the previous fixture, component unchanged) |
| lineup_ui_qa | 156/156 |
| sim_ui_qa | 114/114 |
| shot_ui_qa | 111/111 |
| reliability_qa | 83/83 |
| photo_qa | 85/85 |
| evolution_qa | 72/72 |
| pregame_qa | 35/35 |
| showcase_qa (on / off) | 25/25 · 25/25 |
| a11y_perf_qa (on / off), axe | 24/24 · 24/24, no axe violations |
| motion_qa (reduced motion) | 19/19 |

Kept regression tests: screen-position tapping (mobile_qa, webkit_qa), visual overlap and cut-off text (mobile_qa layout
audit, featured geometry, game header), scroll restoration (mobile_qa C, webkit_qa), large text and page zoom
(mobile_qa), WebKit-specific hit-testing (webkit_qa), slow-network Compare (mobile_qa).

Coverage:
- **Widths:** 320, 360, 375, 390, 414, 430, 768, 1024 (and 1024×768 landscape), 1280, 1440, 1920.
- **Input:** touch (finger taps at coordinates, not element clicks), mouse, keyboard (Enter on cards, focus rings).
- **Text and zoom:** larger text 150% and 200% on phones, tablets and desktop; Safari page zoom 150%/200% (260/195 px); browser zoom 200% (= the 640 px layout); reduced motion.
- **Slow network:** 400 ms latency, 400 kbit/s, 4× CPU. No errors; CLS 0 (Player Map 0.023); navigation opens at the top and Back restores.
- **Final preview (9b10c16), real data and photos:** 11 pages × 320, 390, 768, 1024, 1440, all clean (55/55). Earlier preview pass: 12 pages × 320, 390, 768, 1024, 1280, 1440: no sideways scroll, no broken images, no synthetic names, 4 featured presets with 0 overlap at every width. Its only flags were text deliberately shortened with "…" (false positives) and the tablet team-name cut, fixed above.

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
- **No physical iPhone, iPad or Firefox here.** WebKit coverage is WebKitGTK plus Chromium touch emulation; WebKitGTK
  can't change its default font size, so large text was tested in Chromium.
- **Enlarged text keeps information but changes the look:** at 200% on a phone, long single words such as
  "ANTETOKOUNMPO" break across lines, and grids stack. Charts (style radars, Player Map) keep their drawn size and
  scroll or clip inside their own box; the same values are listed beside them.
- **Radar labels** grow with text up to 150% on tablet/desktop, then stop (browser zoom still enlarges them).
- **Polish match-card checks** ran in their "not eligible" branch on today's synthetic data (see Testing).
- **Mobile Lighthouse** has to be re-measured on the production domain.

### iPhone checklist (Safari, on the final preview)
1. **Featured comparison (home):** tap all 4 presets. Portraits and the score ring never overlap; "Compare →" opens Compare.
2. **Upcoming game:** on DNA Daily tap an upcoming game card anywhere. The pregame page opens at the top. The star toggles without opening the game.
3. **Final game + Back:** scroll down DNA Daily, tap a finished game: Game DNA opens at the top; Back returns to where you were.
4. **Standouts:** tap a Standout performances row: that player's game opens. Taps elsewhere never open a standout.
5. **Menu and search:** opening either doesn't move the page; search "Kidd" lists players; the field doesn't zoom on focus.
6. **Compare:** open Compare from the menu. A title and "Loading…" message show until the comparison appears; never a blank page.
7. **Page zoom 200%:** Safari aA → 200% on home, a game, a player's season page, Career, Player Map. Nothing runs off the right edge; every button reachable; both career arrows work.
8. **Larger Text:** Settings → Accessibility → Display & Text Size → Larger Text (a few steps). Repeat 1–3.
9. **Landscape:** rotate on home and Game DNA.

## 6. Release assessment
| Acceptance item | Status |
|---|---|
| A, B, C fixed and reproduced on mobile | Fixed; verified in WebKitGTK and Chromium touch emulation. Physical iPhone pending (checklist) |
| Every main page visually inspected on phone, tablet and desktop | Done, local and preview (real data) |
| Touch, mouse and keyboard work | Done |
| All four featured comparisons correct on mobile | Done: 0 overlap at every width, real photos |
| Upcoming, live and final states correct | Done, including a real overdue game ("awaiting result") on the preview |
| Text enlarged to 200% keeps content and function | Done on phones (text setting and Safari page zoom), tablets and desktop |
| Synthetic data confined to QA | Done: config guard + tests; none on the preview |
| No critical accessibility, rendering or runtime errors | None found (axe clean, no page errors) |
| Regression tests kept | Yes (see Testing) |

**Verdict:** release candidate. Every issue found in this pass is fixed and covered by a test. What's left is the
iPhone checklist on a real device, then your approval to merge PR #1.

## 7. Round 3 (Dec 7): findings from independent QA and iPhone testing

Commit c9caf74. Previews: live data https://court-dna-basketball-analytics-ddub7d3rs-harjot-sandhu.vercel.app ·
live data off https://court-dna-basketball-analytics-p8yy9rh82-harjot-sandhu.vercel.app.

| # | Issue | Root cause | Fix | Verified by |
|---|---|---|---|---|
| 12 | Search: "Damian" hid Lillard; scrolling pushed the input under the header | The results list was a floating dropdown inside the header's search panel; the panel clipped it and scrolled as a whole. | The results list now sits under the input and is the only part that scrolls. The panel is sized to the visible screen (it shrinks when the keyboard opens). Up to 50 matches are listed, with a count of the rest. Queries like "dam lil" now match. | Damian Jones and Lillard both visible and tappable at 320/390 (Chromium touch) and 470/1024 (WebKit), and on the preview with real data. A keyboard-height viewport fits every "Johnson". |
| 13 | Search: a swipe could open a player | A result was chosen on `pointerdown`, the moment a finger touched it. | A result is chosen on `click`, which a browser fires for a tap or press but never at the end of a scroll gesture. | A real touch swipe that starts on "Damian Jones" opens his page on the old build and does nothing on the new one. A finger tap opens Lillard. |
| 14 | Search: closing could lose your place | No scroll handling on close; the input could also scroll the page when it took focus. | The page position is saved when search opens and restored on close, unless a pick has navigated away (the new page opens at the top). Focus returns to the search button. | Escape and the close button both keep 900 px; focus is on the button (Chromium and WebKit). |
| 15 | Shot Profile: Deep threes highlighted, Rim statistics shown | The preview zone was `hover ?? focus`, so a resting mouse always outranked the keyboard. | The most recent input wins. Keyboard focus or Enter drops the pointer preview until the mouse moves into a zone again. Touch never creates a hover preview. Highlight, tooltip and `aria-describedby` follow one zone. | Work's exact sequence (keyboard focus, mouse resting over Rim, Tab, Enter) shows Rim on the old build and Deep threes everywhere on the new one, in Chromium and WebKit. Also tested: other zone pairs, mouse after keyboard, click, Shift+Tab/Space, and taps. |
| 16 | Current-season shots: 102 season shots shown under the Dec 6 game's label | While the new data loaded, the section kept drawing the previous data under the new label and key. | A new game or window shows "Loading shots for <game>…" until its own data arrives. Older or aborted responses are ignored. After 20 s the request fails over to "Try again". Your filter, pinned zone and open list carry over. | Rapid switching with delayed, out-of-order responses: 13 mismatched samples on the old build, 0 on the new. A failed request shows "Try again", and Retry loads the right game. Preview, Ingram Dec 6: season (102) → loading → 21 plotted of 21 FGA. |
| 17 | Mobile story portrait ended on a hard line | The NBA headshot is cut at the chest, and on phones its bottom edge sat right above the headline. | Below 640 px the portrait fades into the card. The portrait-selection system is unchanged, and so is desktop. | Real Ingram photo on the preview at 320/375/390/430; mask present in Chromium and WebKit; none on desktop. |

Tests added (each new browser check fails on the previous commit):
- **mobile_qa:** search (swipe, tap, keyboard height, Escape, close, query forms, common names); Shot Profile precedence by mouse, keyboard and touch; out-of-order shot responses; the portrait mask.
- **webkit_qa:** search, Shot Profile precedence, portrait mask.
- **Unit tests:** search matching.

Results:
- mobile_qa 377/377
- webkit_qa 72/72
- release 168/168, final 98/98, polish 53/53, pregame 35/35, evolution 72/72
- reliability 83/83, shot_ui 111/111, sim_ui 114/114, lineup_ui 156/156
- photo 85/85, showcase 25/25 (off 25/25), motion 19/19, a11y_perf 24/24 (off 24/24)
- Vitest 592/592 (search tests 18/18); lint clean

Before/after screenshots:
- H-search-damian-390
- I-shot-tooltip-keyboard-vs-hover
- J-live-shots-switch-to-game
- K-story-portrait-phone: a solid stand-in image in the headshot slot. The sandbox can't load NBA photos; the real photo was checked on the preview.

Limitations:
- WebKitGTK can't simulate touch swipes or a software keyboard. Swipes were tested with real touch events in Chromium, and the keyboard as a shorter visual viewport. Both need the iPhone check.

## 8. Pass 4 (Dec 7, evening): logos, every search box, every shot chart, portraits

Tracked in `docs/qa/ISSUES.md` (rows 18–24, acceptance criteria and status). Final commit 97e328a.
Preview: https://court-dna-basketball-analytics-mt52zucq5-harjot-sandhu.vercel.app.

**Before/after with real photos:** these can't be exported as image files from this environment; the browser tool can't save
captures to disk here. Compare the two previews directly:
- before: https://court-dna-basketball-analytics-b1k1ftwgn-harjot-sandhu.vercel.app
- after: https://court-dna-basketball-analytics-mt52zucq5-harjot-sandhu.vercel.app

Inspected on the "after" preview:
- **Phone (390):** home, Compare, profile, Player Map, Player Evolution, Career, Game DNA.
- **Desktop (1280):** the featured pair, the story and the profile.
