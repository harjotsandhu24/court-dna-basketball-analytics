# COURT DNA 2.0 — final refinements and Shot Profiles (QA notes)

Run 2026-12-01 on the court-dna-2 branch: local production builds in both live-data modes (live data from the
recorded fixture server), then the Vercel previews of the final commit.

## What changed

* **Daily scoreboard:** real previous/next buttons beside the strip (white on hover, disabled at each end, move about
  one screen of cards, smooth unless reduced motion), cards snap to their start, a fade only on the side with more
  games. Each whole card opens that game's Game DNA.
* **Pregame-average label:** a small dark chip placed 3 px above the dashed line, at the x where the points line
  crosses least, drawn after the line, so no line runs through the text at any width or value.
* **Standout performances:** the whole row is one link to Game DNA with that player selected
  (`/game/{id}?player={id}#played-like`); hover lightens the row, turns the name white and moves the arrow; focus draws
  a ring around the row. A "Played like" column shows the closest qualified season from the same Daily DNA Match engine
  and cache as the featured story (unchanged), with a playing-era headshot; on phones it moves under the name. Rows
  without a match say "Sample too small" or "No close match". If Game DNA has no match for the linked player it says why.
* **Comparison colors:** both players' names, legend, bars and values use their season's team color, lightened
  until it reaches 4.5:1 on the lightest chart panel; if two teams are too close, player B falls back to his team's
  other color, then blue. B's bars keep the stripe, so color is never the only cue.
* **Matchup photos:** when either photo is a full-bleed portrait, both sides use the same portrait frame. The homepage
  matchups and lineup prefer playing-career cut-outs, so they read as one set. Two homepage examples changed where no
  matching photos exist: "Bigs" (Duncan 2002-03 vs Olajuwon 1996-97) became "Twin Towers" (Duncan 2002-03 vs David
  Robinson 1997-98, Style Match 90) and "Point guards" now pairs Chris Paul 2007-08 with Deron Williams 2007-08 (80).
  Both original pairs still work in Compare.
* **Player Map preview:** labels are placed by a small collision solver (no overlap with each other, the ring or any
  highlighted dot; leader lines when moved). The Curry card sits under the map instead of over it. Dots never move.
* **Career Explorer preview:** "Dirk's scoring, season by season", "See how Dirk's game changed across 21 NBA
  seasons.", a "Points per game" label, and one plain sentence computed from the data: "Dirk took more threes later in
  his career: about 26% of his shots in his first three seasons, 43% in his last three." Each bar opens that season;
  hover or focus names it. The full career page shows the same sentence above its detailed ranks.
* **Build a Five:** Derrick Rose 2010-11 (CHI) replaces Steve Nash at point guard; cut-out photos for all five and a team badge (era-correct logo or monogram) on each court card.
* **Player Map page:** opens with a real example (the season's highest scorer per 100 possessions) labelled
  "Example", without writing it into the link; a deep link or a choice always wins. Plainer intro line, richer empty state.
* **Compare page:** two large picking areas with a portrait frame each and a VS ring, the first search box focused;
  a labelled real example matchup below (the same switchable matchups and real scores as the homepage).
* **Shot Profiles (new):** `/shots`, in the main navigation, a homepage showcase (Damian Lillard 2019-20: 1,349 shots,
  40.1% from three, 130 deep threes, counted from the shot file), and links from player-season pages, Compare,
  current-season pages (past seasons) and the homepage. It reuses the existing Shooting Profile court (zones, 30-ft
  deep-three line, season-correct three-point line, tooltips, Escape to clear) with all shots drawn, and loads only the
  chosen player-season's file.

## Checks (final commit, production builds)

| Suite | Live on | Live off |
|---|---|---|
| Final refinements + Shot Profiles (`final_qa.py`, new) | 70/70 (includes the live-off checks) | |
| Polish + Daily DNA Match | 71/71 | |
| Showcases (now five) | 25/25 | 25/25 |
| Accessibility + performance (axe, touch targets, CLS) | 24/24 | 24/24 |
| Build a Five | 156/156 | |
| Reliability | 83/83 | |
| Simulation | 114/114 | |
| Shot charts | 111/111 | |
| Photos and failures | 57/57 | |
| Motion | 19/19 | |

Unit tests 517/517 (7 new: team-color contrast for every pairing of 35 franchise codes, label collisions, the plain
career sentence, cut-out photo sets). ESLint and `tsc` clean; both builds clean; `verify:data` OK; `public/data`, the
Style Match, Daily DNA Match model and calibration, Galaxy coordinates, shot zones and the lineup simulation unchanged.

Homepage CLS (a11y suite): desktop 0.004 / phone 0.000 live on, 0.003 / 0.000 live off.

Homepage JavaScript (all JS fetched while scrolling the page, compressed): 313.9 → 341.8 KB at 1440. Most of the
difference is Next's link prefetch of the two pages the homepage now links to more (Compare, now with its example,
and Shot Profiles); the Shot Profiles preview itself imports only the court geometry and colors, not the full chart
(an early version did, +10 KB; fixed). Raw numbers: `final-release-perf.json`.

### Failures found and fixed during QA

* The pregame label chip was drawn before the points line, so the line crossed it (seen on the preview).
* The standout table was 56 px too wide at 320 px.
* Map preview: a label could sit right next to a neighbouring dot and read as its name.
* The Compare page opened the search for Player 2 in focus.
* axe: team colors reached 4.5:1 on the page but not on the lighter chart panel (4.38 and 4.48); the target is now
  the lightest panel.
* Test updates for intended changes: six nav links, cut-out photos in the homepage lineup, team-color bars in the
  motion suite, names read with `text_content` (the masthead face uppercases them).

## Known limitations

* Safari / real iPhone not testable here (WebKit can't be installed).
* In the homepage five, Steve Nash shows his playing-career ESPN cut-out (Lakers) so all five photos match; his Suns
  photo is a white-background portrait. The team shown is always the season's (PHO), from the data.
* Some photos show a player with a later team (LeBron, Durant); team and season on screen come from the data.

## Interaction corrections (2026-12-01, later)

* Whole feature surfaces: the Compare showcase (matchup band, notes and chart), Shot Profiles, Player Map, Career,
  Build a Five and the Daily story each respond as one surface on hover (soft-white border, slightly lighter surface,
  white headings, 2 px lift, arrow nudge, pointer) and open their destination from any open area. Controls sit above
  that link and keep their own actions: matchup pills, Open buttons, Game DNA / His season, the historical match cards,
  career season bars and the points chart. Inner cards' arrows move only on their own hover.
* Daily chart: every game is inspectable. The nearest game to the pointer (anywhere over the plot) gets a highlighted
  dot, a guide line and a tooltip with date, points and opponent from the game log (e.g. "Nov 9, 2026 · 24 PTS · vs.
  Washington Wizards"); tap on phones; focus plus Left/Right on keyboards, Escape to close; a live region reads it.
  Clicks inside the chart never open the game.
* Featured five: Derrick Rose 2010-11 (Chicago, qualified, verified NBA cut-out) replaces Steve Nash; Build a Five
  opens with Rose, Bryant, Durant, Garnett, O'Neal in position (checked on the preview), the saved-lineup question is
  unchanged and no simulation code changed.
* QA: final suite 90/90 (20 new checks: hover on every surface, pills don't navigate, chart-area click opens the exact
  comparison, story click opens the game, historical match opens the season, His season keeps its link, chart
  tooltips across the season, keyboard, phone tap stays on screen, label above line); all other suites unchanged and
  passing in both modes.
