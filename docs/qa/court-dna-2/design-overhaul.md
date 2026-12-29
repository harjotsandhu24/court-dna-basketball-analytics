# Final design and clarity pass

Guides applied (read in full or by section from github.com/LemonFace0309/charles-skills): charles-eli14 (answer
first, keep real terms and define them, at most four new terms at once), charles-unslop (subtract first, no
subtitle that repeats its title, one accent, motion only where it explains), charles-ux-animation (ease-out,
under 300 ms, no animation on frequent keyboard actions, popovers grow from their trigger, interruptible),
charles-polish (states and finish). charles-design-laws, -design-tips and -color-analysis were applied through
the earlier pass (`design-review.md`); the palette was kept, as the brief asked.

Screenshots: `docs/screenshots/court-dna-2/overhaul/` (contact sheets at 390 px and 1440 px, before and after,
plus single pages). Local captures use the synthetic test source for current-season pages, so their team and
player names are invented; real-data views of the same pages are the preview screenshots in the PR.

## What changed, page by page

| Page | Question it answers | Change |
|---|---|---|
| Historical Style Matches | Who in NBA history played like him? | Headline is the question; one plain line; "How Style Match works" opens in place. Before matches open: "Historical matches will appear when enough players qualify", a big count ("20 of 265 players qualified") and a progress bar. Feature bars use plain names (Scoring, Shots at the rim, Passing…), with the official stat name and exact definition under "What these stats mean". A new closest match rises in (220 ms); the number swaps immediately. |
| Player Evolution | How has he been playing lately? | A one-line verdict before the numbers: "Points: up over his last 10 games compared with the 10 before" (↑ / ↓ / → about the same, under a 5% change). "Metric" became "Stat". Footnote cut to one sentence. |
| Game DNA | What happened in this game? | Under the score: "Biggest edge: Team X made 9 more threes (17 to 8)", the winner's largest relative edge among threes, free throws, rebounds, assists and turnovers. |
| Compare (historical) | How are these two alike or different? | "Where they match / Where they separate" moved directly under the two players and the score (it was below two court prints and the trait bars). Score labeled "Style Match / 100"; trait section renamed "How their styles compare" with one sentence on how to read a 0–100 rank. |
| Compare this season | | Removed a sentence that was no longer true ("Style Match isn't computed for current-season data"). |
| Player profile | | "Percentile Traits" → "How he ranks in his season" (50 is average, 90 beats 90%); "Similar Players" → "Players with a similar style"; a subtitle that repeated the eyebrow removed; on phones the name and numbers come before the photo. |
| Player Map | Which players are close to each other? | Intro: "The closer two dots are, the more alike they played. Select a dot to see who's nearest." Footnote shortened. |
| Career | How did his game change? | Eyebrow "How his game changed"; season strip note in plain words. |
| Build a Five | What happens when I put these five together? | "2 of 5 selected · 3 spots left"; intro cut to one sentence. |
| How it works | | "The short version": five plain sentences before the full method. |
| This season vs history | | Plain intro; "The 12 stats behind the score". |

## Simplified explanations (examples)

| Before | After |
|---|---|
| Opens when at least 265 players have qualified (20 games and 500 minutes), so this season's profiles are measured against a full-sized group, as every historical season's were. | **Historical matches will appear when enough players qualify.** A player qualifies after 20 games and 500 minutes. |
| Standing within each player's own season (0 = average qualified player) | Middle line = average player that season. Longer bar to the right = more of it; to the left = less. |
| Scoring rate (per 100) | **Scoring**: how much he scores, adjusted for how fast his team plays. Details: points per 100 team possessions while he's on the floor. |
| Trait comparison. ■ A grows left, ▨ B grows right, both on the same 0–100 percentile scale. | How their styles compare. Each bar ranks the player against everyone from his own season, from 0 to 100 (50 is average). |
| Players who appear closer together had more similar playing styles, measured against their own season. | The closer two dots are, the more alike they played. |
| Statistical similarity, not identical playing styles: the score compares scoring load, efficiency, shot profile… | Similar numbers, not identical players: defense beyond steals and blocks and off-ball movement aren't measured. |

Precise names and definitions were kept, behind Details or on How it works; no formula, value or data file changed.

## Interaction and UX rules

| Rule | Applied | Notes |
|---|---|---|
| Busy buttons | Already met | Simulate: disabled while running, label "Simulating…", Cancel beside it, focus restored after; the only request-backed action. |
| 44 px targets | Applied | Disclosure summaries padded to 44 px; box-score sort headers and leader links get invisible hit areas (`.hit-x`, `.hit-y`, positioned pseudo-elements sized so neighbours don't overlap). Inline links inside sentences are left as text (WCAG's inline exception). |
| Theme flash | Skipped, on purpose | The site has one dark theme and no preference to restore, so there's nothing to initialize before paint. |
| Image and chart stability | Already met | Photos have fixed sizes, charts reserve height, `main` has a min-height; CLS 0 on the measured pages (previous pass). |
| Forms and Enter | Already met | Search and player pickers are labeled inputs that act on Enter; no new forms were added. |
| Anchors under the sticky header | Applied | `[id] { scroll-margin-top: 5rem }` site-wide. |
| Errors and retry | Already met | Plain messages with Retry where a retry can help; cached data kept during failures; off-day vs unavailable are different states. |
| Toasts | Not applicable | The interface has no toasts. |
| Share previews | Applied | 1200×630 Open Graph cards: a site card plus per-player and per-career cards with the player's name only (no numbers), page titles and descriptions for Compare, Player Map, Build a Five, How it works, player and career pages; `metadataBase` for absolute URLs. |
| Doherty / Fitts / Hick | Applied | Controls answer immediately (no delays before motion); primary controls large; Style Match keeps four search windows and a default. |
| Von Restorff | Applied | One emphasized element per section (the closest match, the verdict line, the big qualified count). |
| Progressive disclosure | Applied | Plain line visible, exact definitions one tap away. |

## Motion

Kept CSS for state changes and Framer Motion where it already handled layout. Ordinary transitions stay under 300 ms
with ease-out curves; Details panels drop 4 px from their trigger in 160 ms; a newly found closest match rises 6 px in
220 ms (the signature moment); comparison bars animate 220 ms; the number itself always changes at once. Frequent
keyboard actions (timeline arrows) aren't animated. Everything respects `prefers-reduced-motion`.

## Testing

- Widths 320, 390, 768, 1024 and 1440 on all 11 main pages: no horizontal overflow (`after-metrics.json`).
- axe accessibility suite 24/24 (desktop and phone); reliability 83/83; shot charts 111/111; simulation 114/114;
  lineup 155/155, with the one known flaky "refresh keeps the lineup" timing check (passes on rerun, also flaky on
  the baseline).
- Vitest 464/464; lint, type check and production build pass.

## Remaining issues

- Word counts barely moved overall (`before-metrics.json` vs `after-metrics.json`): much of the text was rewritten
  rather than cut, and plain definitions were added behind Details. The visible first screen is shorter on Compare,
  Player Map and Build a Five; DNA Daily and the historical home were left as they were.
- The DNA Daily scoreboard and Game DNA box score keep their layouts; a larger visual redesign of those wasn't done.
- The methodology page is still long below its new short version.
- The Player Map selection and shot-zone interactions were not re-animated in this pass.

## Animation frame check (preview, real data)

Selecting the Feb 2 stop on Dončić's match timeline (2025-26 replay): the closest-match name was the new one on the
first frame (LeBron James); the block rose from 6 px below at 0 opacity to rest in about 250 ms on an ease-out
curve (opacity 0.14 at 44 ms, 0.81 at 99 ms, 0.97 at 154 ms, 1.0 by 197 ms). No intermediate numbers were shown.
