# COURT DNA 2.0 — release QA (final polish + Daily DNA Match)

Run 2026-11-30 / 12-01 on the court-dna-2 branch. Local production builds in both live-data modes (live data from
the recorded fixture server), then the Vercel previews of the final commit.

## Browser suites (production builds)

| Suite | Live data on | Live data off |
|---|---|---|
| Polish + Daily DNA Match (`polish_qa.py`, new) | 71/71 | covered by the same run (live-off checks) |
| Homepage showcases (`showcase_qa.py`) | 24/24 | 24/24 |
| Accessibility + performance (`a11y_perf_qa.py`) | 24/24 | 24/24 |
| Build a Five (`lineup_ui_qa.py`) | 156/156 | — |
| Reliability (`reliability_qa.py`) | 83/83 | — |
| Simulation (`sim_ui_qa.py`) | 114/114 | — |
| Shot charts (`shot_ui_qa.py`) | 111/111 | — |
| Photos and photo failures (`photo_qa.py`) | 57/57 | — |
| Motion (`motion_qa.py`) | 19/19 | — |

Unit tests 509/509 (36 files), ESLint clean, `tsc --noEmit` clean, `next build` clean in both modes,
`npm run verify:data` OK. `public/data` and the Style Match, Galaxy, shot-zone and lineup-simulation code are
unchanged against `main`.

### Failures found during this run, and their causes

* **Hover/focus checks failed on one re-run (3 of 70).** Cause: the test server, not the site. A second
  `next start` failed to bind its port, so the old server kept serving, and Next's on-disk route cache
  (`.next/server/route-cache`) served HTML that pointed at the previous build's stylesheet, which returned 500, so the
  page was unstyled. Fixed in the local rebuild script (stop the old server first; clear the route cache). Vercel
  builds start from a clean cache. After the fix: 70/70, then 71/71 with the new logo check.
* **Server-rendered team logos showed a broken-image icon when the logo host failed** (seen locally, where the logo
  host is blocked). Cause: the image errored before React hydrated, so `onError` never ran. `TeamLogo` and the Daily
  watermark now also check for an already-failed image on mount; a new check serves 404 for every logo and expects
  zero broken images.
* **Layout shift on the Daily story when the display font arrived** (0.045 on phones, 0.055 at 1440). Cause: the
  stat line re-wrapped and the headline height changed with the font swap. Anton now loads through `next/font/local`
  (preloaded, with a size-matched fallback), and the stat line is one unbreakable group with the matchup on its own
  line on phones. Layout shift is now 0 at 390, 1024 and 1440 (home CLS in the a11y suite: 0.000 desktop and phone,
  live on; 0.003 / 0.000 live off).
* **Copy:** "1 assists" in the story sentence; now singular/plural.
* **Game DNA detail:** the value column wrapped ("31.5% vs 26.9%" over "7%") at 1440; widened and kept on one line.

## Performance (homepage, production build, median of 3 loads, third-party hosts blocked)

| | JS (KB, compressed) | CSS (KB) | LCP (ms) | CLS (full scroll) | Long-task time (ms) | Image requests |
|---|---|---|---|---|---|---|
| Before the polish (cfd165c) @1440 | 306.7 | 13.2 | 152 | 0.046 | 20 | 12 |
| After @1440 | 313.9 (+2.3%) | 14.6 | 196 | **0** | 21 | 38 |
| Before @390 | 263.3 | 13.2 | 140 | 0.027 | 31 | 12 |
| After @390 | 269.5 (+2.3%) | 14.6 | 148 | **0** | 18 | 38 |

No animation library was added (hover, press and focus are CSS; the existing Framer Motion use is unchanged). The
extra image requests are 21 team-logo SVGs from the NBA logo CDN (scoreboard, trend cards, watermark), each in a
fixed-size box, lazy-loaded below the first screen; their byte size can't be read from here (the CDN sends no
timing header). Raw numbers: `docs/qa/court-dna-2/release-perf.json`.

## Verified on the Vercel preview (final commit)

* Live data on: the Daily story for Mon, Nov 30 (John Collins, 33): portrait at the top of the story with the
  faint Pistons logo behind it, no empty band above the head; "His game played most like" Glen Rice 1996-97 with
  Chris Copeland 2012-13 as the second close match; Game DNA detail view opens on the same match.
* Trend cards: name, then "UTA · 17.4 PPG, was 3.8" on one line, change value right-aligned, logo on the photo corner.
* Historical photos: Kidd 2001-02 = Nets-era photo as a portrait card (no oversized crop); Nash 2004-05 = Suns-era
  photo; Billups 2003-04 and JJ Redick 2015-16 = playing-career ESPN photos (NBA coach portraits rejected);
  Drexler 1996-97 = Blazers-era photo; Olajuwon 1996-97 = Rockets-era photo (preferred over his 2001-02 Raptors one).
* Live data off: the historical homepage (intro + search, then the same showcases), no Daily match, live routes 404.

Screenshots: `docs/screenshots/court-dna-2/release/`.

## Real Daily DNA Match results (games of 2026-11-30, from Game DNA on the preview)

| Player, line | Closest season | Other close seasons shown | Reasons shown |
|---|---|---|---|
| John Collins DET, 33 pts 4 reb 1 ast, 12-17 FG, 6-9 3P, 30 min | Glen Rice 1996-97 | Chris Copeland 2012-13 | big share of team plays and high-volume scoring; few turnovers |
| Zion Williamson NOP, 34 pts 12 reb 5 ast, 14-19 FG, 2-2 3P, 38 min | Karl Malone 1996-97 | none close enough | rebounding and a big share of team plays; few threes |
| Coby White CHA, 32 pts, 11-20 FG, 7-12 3P, 31 min | Allan Houston 2002-03 | Glen Rice 1996-97 | three-point shooting and a big share of team plays; light rebounding |
| Shai Gilgeous-Alexander OKC, 31 pts 6 reb 6 ast, 13-27 FG, 2-6 3P | Michael Jordan 2001-02 | none close enough | playmaking and a big share of team plays; few threes |
| Jayson Tatum BOS, 22 pts 7 reb 10 ast, 7-19 FG, 2-8 3P | Russell Westbrook 2018-19 | Luka Dončić 2024-25; Dejounte Murray 2024-25 | rebounding and playmaking; inefficient shooting |
| Julian Champagnie SAS, 27 pts, 8-14 FG, 7-12 3P | Chauncey Billups 2011-12 | Reggie Miller 1998-99; Mike Miller 2006-07 | three-point shooting and high-volume scoring |

Method, calibration and backtest: `docs/daily-dna-match.md`.

## Known limitations

* Safari / real iPhone: WebKit can't be installed here (its download host is blocked); checked in Chromium only.
* Some historical players have only one playing-career photo, from a different team than the season shown (e.g.
  LeBron James 2008-09 and Kevin Durant 2013-14 show their current-team photos); the team and season on screen come
  from the data, and the pages say so under matchup portraits.
* Historical team logos appear only where the franchise's current logo was already in use that season; other
  historical seasons show the team-color monogram.
