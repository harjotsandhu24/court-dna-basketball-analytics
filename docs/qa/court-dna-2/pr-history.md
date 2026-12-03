# PR #1 update history

The PR #1 description grew past GitHub's size limit, so earlier update notes moved here unchanged (as of the release audit, Dec 3 2026). The current PR description covers the release audit and the merge decision.

> **Status: draft — not ready to merge.** Public use of the current-season data isn't cleared (see
> Blockers). The branch is now safe to merge from a data-exposure standpoint, because production
> defaults to the historical site, but the live features shouldn't be turned on publicly until the
> rights question is answered.

## What this is

COURT DNA 2.0:

- **DNA Daily** homepage
- **Game DNA**
- **Player Evolution** (DNA Timeline, last 5/10/20/season windows, current-season shot charts)
- **Compare this season**
- A redesign and motion pass across the existing tools
- **Historical Style Matches for current players**
- **A design and clarity pass**
- **A visual redesign**
- **Player headshots and the final page redesigns**
- **The basketball-first redesign from the approved mockup**
- **A final polish and QA pass**
- **The redesigned historical homepage for live-off Production**
- **One homepage: DNA Daily plus four historical showcases**
- **Release polish and the Daily DNA Match ("His game played most like")**
- **Final refinements and Shot Profiles**
- **Interaction corrections: whole-surface features, chart tooltips, Derrick Rose**
- **DNA Daily cleanup: one click target, each performance and match shown once**
- **Style Resemblance, three ranked matches, pregame player trends**
- **Player Evolution redesign, percentile labels, explained pregame trends**
- **Final usability polish: less by default, details one click away**
- **Three honest historical matches and team logos behind portraits**
- **Simpler match card and era-correct historical photos**
- **Photo and team-logo consistency pass**
- **Portrait system: clean cut-out headshots with a faded team logo behind**
- **Historical team identities and final portrait review** (this update)

Current-season data comes from a free, keyless source. The historical system (1996-97 to 2025-26)
is byte-identical.

**Preview** (Vercel login required; verified not public):
https://court-dna-basketball-analytics-git-court-dna-2-harjot-sandhu.vercel.app

Screenshots for this update are in the PR comment *Historical team identities* and in `docs/screenshots/court-dna-2/historical-identities/`.

**Checks (previous update).**

| Check | Result |
|---|---|
| Lint, tsc, both builds (live on and off) | pass |
| Vitest | 532/532 (new: starting window, percentile labels, trend summaries, plain-number differences) |
| evolution (new) | 51/51 at 390/768/1024/1440 |
| final | 98/98 |
| polish | 103/103 |
| pregame | 35/35 |
| a11y/perf | 24/24 on and off |
| showcases | 25/25 on and off |
| lineup | 156/156 |
| reliability | 83/83 |
| sim | 114/114 |
| shot charts | 111/111 |
| photos | 57/57 |
| motion | 19/19 |

**Limitations.**
- The "no shot locations" state is coded and reviewed but not seen live, because the source has locations for this season.
- The tooltip shows the box-score result. It has no play-by-play context.
- Percentiles are calibrated on 2025-26 games only.
- Pregame trends cover five games and don't know about injuries.

## Historical team identities (this update)

**Era logos for former identities** (`lib/teamLogos.ts` `HISTORICAL_LOGOS`, files in `public/logos/historical/`).
Each one is that identity's own primary logo for exactly the seasons it was used. None is a successor's modern mark.

| Identity | Seasons | Logo |
|---|---|---|
| New Jersey Nets | 1990-91 to 1996-97 | red/white/blue "NETS" ball |
| New Jersey Nets | 1997-98 to 2011-12 | "NETS" shield |
| Seattle SuperSonics | 1995-96 to 2000-01 | Space Needle "Sonics" |
| Seattle SuperSonics | 2001-02 to 2007-08 | green and gold "Sonics" crest |
| Vancouver Grizzlies | 1995-96 to 2000-01 | grizzly |
| Charlotte Hornets | 1988-89 to 2001-02 | original hornet (before: today's Hornets mark) |
| New Orleans Hornets, NO/OKC Hornets | 2002-03 to 2007-08 | hornet |
| New Orleans Hornets | 2008-09 to 2012-13 | hornet |
| Charlotte Bobcats | 2004-05 to 2006-07, 2007-08 to 2011-12, 2012-13 to 2013-14 | three marks |
| Washington Bullets | 1987-88 to 1996-97 | Bullets |

- **Sources:** primary-logo eras and artwork come from SportsLogos.net; each record holds its page id.
- **Cross-check:** the 1997-2012 Nets shield and the 2001-08 Sonics crest match the Charlotte Bobcats' official 2006-07
  media guide (nba.com).
- **Format:** trimmed, transparent, 320px WebP files of 13–44 KB (about 290 KB in total). They load lazily and only when
  that team appears.
- **Coverage:** every team-season in the data now has a logo except multi-team rows (2TM/3TM).
- **Where they show:** the same large faded treatment behind portraits, and the small team badge on Compare, season
  pages and elsewhere.

**Portrait review.**
- **Search:** I checked the 64 historical photos flagged as game-action shots for clean alternatives: ESPN headshots
  (none exist for these players) and Commons (no 1990s Rockets-era portrait of Olajuwon).
- **Olajuwon 1996-97:** now uses his NBA headshot. It is a plain white jersey with no team name, logo or number
  (`jersey_unmarked`), on the Rockets field. A new rule lets a clean headshot whose jersey shows no team outrank a
  same-team action shot.
- **Other action photos:** these are the only accurate images of those players, so they stay. They are now framed a
  little tighter (`action` in `portrait_masks.json`).

**Checks.**
- **Unit tests:** Vitest 562/562. New tests: era-logo files exist, are small and don't overlap; each former identity
  gets its own era mark; current-season CHA is still the Hornets.
- **QA suites:** final 100, polish 119, photos 85, lineup 156, reliability 83, a11y/perf 24, evolution 75, pregame 35,
  showcases 25, sim 114, shot charts 111, motion 19.
- **Preview 5531c5e:** checked at desktop, 390 and 320 (Build a Five, Compare, Daily). No horizontal
  overflow, 0 broken images.

**Limitations.**
- **Raptors/Grizzlies-era Glen Rice and Durant 2007-08:** the only clean headshot shows a later team (Durant's is a
  Rockets jersey). The logo shows the season's real team.
- **Same-identity franchises (e.g. 1997 Rockets, Raptors):** they still use today's official mark, not that year's
  artwork.
- **Long names on the 320px court:** they truncate with an ellipsis, as before (e.g. "Shareef Abdur-…").

## Portrait system (previous update)

**Headshot selection (`lib/photoManifest.ts`).** Every view now uses one order: (1) the right player, by id; (2) the
season's own team when a reviewed photo of it exists; (3) the cleanest portrait: native NBA/ESPN cut-outs, then masked
portraits, then plain photos; (4) among equals, an image not known to show another team, then the sharpest source.
The separate "cut-out group" rule is gone; every card ranks the same way.

**Older photos look like headshots now.** Each full-bleed photo has a player-silhouette mask and face box
(`public/photos/portrait_masks.json`, `public/photos/masks/`):
- 483 of 485 Basketball-Reference headshots and the 9 Commons photos in use (all era photos).
- Made with MediaPipe's segmenter and face detector and reviewed by eye on contact sheets. Commons masks keep only the
  chosen player, and 3 face boxes were set by hand.
- Only masks are stored; the photos still load from their source.

`PlayerPhoto` draws such a photo through its mask, placed like an NBA headshot (face centred and about 30% of the frame,
chest to the bottom edge). The white boxes and busy crowds are gone, and the portrait cards these photos used to get on
Compare and the matchup bands are no longer needed.

**Faded logo (`lib/portraitLogo.ts`).**
- The official logo is centred behind every headshot at about 90% of the frame and 17–20% opacity, on the team-colour
  field. It is the same idea as the Daily story's watermark.
- The logo shows on every headshot 20px and up: Daily story and match cards, Next closest, Trending, the Standout
  "Played like" rows, Build a Five, the homepage five, Compare, Player Map and season pages.
- It replaces the corner chips. Seasons whose identity has no official mark today (SuperSonics, NJ Nets...) keep the plain
  team-colour field.

**Checks.** Vitest 559/559 (new: masks exist and fit, era photos masked, priority order, placement). final 100/100 (new:
logo large, faded and behind on every portrait), polish 119/119, photos 85/85, lineup 156/156, reliability 83/83,
a11y/perf 24/24, evolution 75/75, pregame 35/35, showcases 25/25, sim 114/114, shot charts 111/111, motion 19/19.
Preview bb70cad checked at desktop and 390 (no overflow).

**Limitations.**
- No era portrait exists for some seasons; the clean current headshot is used and the logo shows the season's real team
  (e.g. Durant 2007-08 Sonics shows his Rockets cut-out on the Sonics colour field).
- Masked Basketball-Reference photos are 120x180, so large hero frames are soft.
- About 40 Basketball-Reference photos are action shots; masked, they still show an arm or ball.
- `cheanca01` and `rookse01` have no visible face and keep the plain portrait card.

## Photo and team-logo consistency (previous update)

**LeBron 2019-20 showed a 76ers jersey.** The player ID was right (NBA person 2544 is LeBron). The resolver's first
choice was the NBA "latest" headshot, which now shows his current Philadelphia 76ers photo, and nothing told the
ranking that jersey was wrong for a Lakers season. Fixes:
- `nba:jamesle01` is tagged PHI. The existing verified Commons photo (Erik Drost, CC BY 2.0, LeBron in Lakers #6) is
  tagged LAL, so every Lakers season uses it.
- A verified Heat-era photo was added: Keith Allison, CC BY-SA 2.0, March 30 2011, Heat at Wizards.
- His current 76ers season keeps the NBA headshot.

**Audit.** I rendered and checked by eye every image the resolver can pick for 206 star and featured players (220
images: NBA, ESPN, Basketball-Reference, Commons, era photos).
- **No image showed the wrong person.**
- **The problem was wrong-team jerseys from current NBA headshots.** A checked other-team cut-out no longer leads a
  side-by-side cut-out group when a same-team photo exists. Groups used to prefer any cut-out.
- That rule changed four featured seasons to their verified era photos: Durant 2013-14 (Rockets → Thunder), LeBron
  2008-09 (76ers → Cavaliers), Paul 2007-08 (Clippers → Hornets), and Rose 2010-11 (Grizzlies → Bulls; Rose's NBA
  headshot was tagged MEM in this pass).
- The five earlier era photos are unchanged.

**Team logos (`lib/teamLogos.ts`).**
- A historical season now gets the franchise's official NBA logo whenever the team had today's name and city that
  season (`IDENTITY_SINCE`, e.g. Lakers since 1960-61, Timberwolves since 1989-90). Exact era marks (`LOGO_SINCE`)
  are unchanged.
- CHH (1988-2002 Hornets) maps to today's Hornets.
- Relocated or renamed identities show the team-color monogram, never another identity's logo. That covers the
  SuperSonics, New Jersey Nets, Vancouver Grizzlies, New Orleans and New Orleans/Oklahoma City Hornets, Bobcats,
  Bullets, Kansas City Kings and San Diego Clippers.
- Build a Five now shows real logos: Rose → Bulls, Kobe and Shaq → Lakers, Durant → Thunder, Garnett → Timberwolves.

**One treatment on every headshot (`lib/portraitLogo.ts`, `components/PlayerPhoto.tsx`).**
- A crisp logo chip sits on the portrait's bottom-right corner, on top of the photo, so it shows on opaque older
  photos too. It covers only the shoulder corner, and no image is cut out.
- Chip size follows the portrait: about 39px on heroes, 20px on cards, 14px on compact rows and phone lineups.
- On bare matchup portraits, it rides on the portrait card's corner.
- It replaced three hand-placed badges, so each card has exactly one mark.
- `season` was added to the remaining call sites (Player Map neighbours, closest matches, matchup bands, Compare hero,
  Style Matches, alternative matches). Pool entries look up their own season's team (`SeasonPlayerPhoto`).
- Career index cards show no mark, because a whole career has no single season's team.

**Checks (preview 722b8ba and local builds).**

| Check | Result |
|---|---|
| Lint, tsc, both builds (live on and off) | pass |
| Vitest | 554/554 (new: wrong-jersey regressions, LeBron LAL/MIA/CLE/PHI, Build a Five logos, identity rules, data integrity of tags and era photos) |
| photos | 85/85 (retry-loop check now per page and per portrait) |
| final | 100/100 (new: one crisp chip per portrait, homepage-five logos) |
| polish | 119/119 |
| lineup 156/156 · reliability 83/83 · a11y/perf 24/24 · evolution 75/75 · pregame 35/35 · showcases 25/25 · sim 114/114 · shot charts 111/111 · motion 19/19 | pass |
| Preview by eye | desktop, 390, 320: Build a Five (two lineups), Daily, Compare, season page, Player Map, homepage five; no horizontal overflow |

**Remaining limitations.**
- When no verified photo from a season's team exists, the player's best verified headshot is used even if its jersey
  is a later team. Examples: Durant 2007-08 SuperSonics shows his Rockets headshot (the only Sonics-era Commons
  photo shows him looking down while signing an autograph), and Paul 2024-25 Spurs shows his Clippers headshot. The
  chip and the label always show the season's real team.
- Identity logos are today's official mark, not the artwork of that year (e.g. 2005-06 Pistons). Exact era marks are
  used only where `LOGO_SINCE` confirms them.
- On a 14px chip, monograms for teams without an official mark are small.

## Style Resemblance, three matches, pregame trends (previous update)

**Daily DNA Match: Style Resemblance (0–100).**
- A calibrated percentile: it compares how close the game is to the matched season with how close real 2025-26 games were to their own player's season.
- 90 means closer than 90% of games were to their own season. It is not a probability, and it is labelled "Style Resemblance" because the calibration held.
- Fit on 2,269 held-out games and validated on 2,316 others. Every decile held 8.6–11.3% of games (KS 0.021, below the 0.028 critical value), and each minutes tercile was also uniform.
- Typical values: closest match median 98, 2nd 97, 3rd 96; the player's own previous season median 39. The quality bar is about 77.
- The 12-feature Style Match is unchanged, and match ranking is unchanged because the transform is monotone. Details are in `docs/daily-dna-match.md` and on /methodology.

**Matches shown.**
- Up to three distinct players, all inside the quality bound and the top 5%.
- Fewer are shown when fewer qualify, with "No other season was a strong enough match." Lists are never padded.
- The ranked rule shows three matches in 782 of 900 evaluation games, two in 34, one in 35 and none in 49.

**Preview example.** Collins 33 vs DEN shows:

| Rank | Season | Style Resemblance |
|---|---|---|
| Closest | Glen Rice 1996-97 | **99** |
| 2 | Chris Copeland 2012-13 | 98 |
| 3 | Michael Redd 2003-04 | 97 |

- Alike: turnover rate (9 vs 9 per 100 plays) and playmaking (8% vs 9%).
- Different: "Rice got more steals" (0.0 vs 1.2 per 100 possessions).
- An explanation needs the plain numbers to agree. A first draft called 54 vs 34 pts/100 "similar" because z-scores are winsorized, so a plain-number guard was added and the model version moved to `gsr-3` so cached matches recompute.

**Compare CTA.** A button-sized "Compare Collins's game with Rice's season →" opens Game DNA's 10-feature side-by-side for that match. The photo and name header still opens Rice's 1996-97 season.

**Story click.**
- The whole region now has a stronger hover: a brighter surface, a white outline, and a Game DNA ring and arrow.
- Clicking opens `/game/0022600313?player=1628381` and scrolls Collins's "Featured" box-score row into view below the sticky header.
- A plain game link, or a link with a hash, doesn't scroll.

**Pregame Game DNA.** Scheduled games now show "Player trends coming in" per team.
- Two players "Producing more lately" and two "Producing less lately", comparing the last 5 games with earlier games (at least 10). Players must have played within 7 days and averaged at least 15 mpg in both windows.
- Percentages come from the two averages. No percentage is shown on a tiny base (under 3 pts, 1 reb or 1 ast): the card shows "% n/a" with both averages.
- Ranking uses sqrt-scaled changes with a 0.75 bar. Nobody appears on both lists, nothing after the date is used, and lists are never padded.
- Increases are teal and decreases muted red. Teams sit side by side on desktop and stack on phones. Cards open `/players/{id}/current`. Details are in `docs/pregame-trends.md`.
- Preview example (IND at CLE, Dec 1):
  - IND: Zubac (+31% pts, +80% reb), Nesmith ↑; Q. Jackson, Siakam ↓.
  - CLE: Harden (+64% pts) ↑; Proctor ↓. CLE has only one per list because no one else cleared the bar.

| | |
|---|---|
| Three matches with Style Resemblance (desktop) | [m](`` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/resemblance-pregame/01-daily-story-three-matches-desktop.jpg) `` |
| Phone 390 | [p](``` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/resemblance-pregame/05-daily-three-matches-mobile-390.jpg) ``` |
| Story click → box row scrolled into view | [s](```````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/resemblance-pregame/02-story-click-box-row-scrolled-desktop.jpg) ```````````````````` |
| CTA → game-to-season comparison | [c](`````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/resemblance-pregame/06-cta-opens-game-to-season-comparison-desktop.jpg) `````````````````````` |
| Pregame trends, desktop / phone | [t](``````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/resemblance-pregame/03-pregame-trends-desktop.jpg) ``````````````````````` [tp](````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/resemblance-pregame/04-pregame-trends-mobile-390.jpg) ````````````````````````` |

**Checks (previous update).**

| Check | Result |
|---|---|
| Lint, tsc, both builds | pass |
| Vitest | 525/525 (pregame trend and explanation tests added) |
| final | 98/98 (box-row scroll and no-scroll checks) |
| polish | 103/103 (resemblance, ≤3 distinct, never padded, CTA size) |
| pregame (new) | 34/34 (6 widths) |
| showcases | 25/25 on and off |
| a11y/perf | 24/24 on and off |
| lineup | 156 |
| reliability | 83 |
| sim | 114 |
| shot charts | 111 |
| photos | 57 |
| motion | 19 |

**Limitations.**
- Style Resemblance is calibrated on 2025-26 games only.
- High values are normal for the closest of about 10,000 seasons; they don't mean the match is unique.
- Pregame trends use five games and don't know about injuries or role changes.
- Players without a headshot show the monogram tile.

## DNA Daily cleanup (previous update)

- **The headline opens the exact game.** Only the performance area (portrait, headline, text) highlights, and clicking it opens Game DNA for that game: `/game/0022600313?player=…` on the preview, "Denver Nuggets at Detroit Pistons, Nov 30". Collins's line (33 pts, 12-17 FG) is marked "Featured" in the box score. The chart, the historical matches and the Game DNA / His season buttons are outside that link and keep their own actions.
- **No repeats in Standout performances.** Collins stays the headline, chosen by the unchanged selection rules. His row is left out of the table, and the next eligible performance by the same ranking fills the slot (Nikola Jokić on Nov 30). If there aren't enough eligible performances, the table shows fewer rows.
- **Each historical player appears once.** The closest match is shown once (Glen Rice 1996-97, opening his season). Up to two other close seasons are listed under "Also close" (Chris Copeland 2012-13), each opening its own season, and the section is hidden when there are none. There is one short note and one "Compare the game with Rice's season" link. The matching method and thresholds are unchanged.

| | |
|---|---|
| Performance-only hover | [h](`````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/daily-cleanup/desktop-story-main-hover.jpg) `````````````````````````` |
| Historical match, each player once | [m](``````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/daily-cleanup/desktop-historical-match-once.jpg) ``````````````````````````` |
| Destination: Collins marked in Game DNA | [g](```````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/daily-cleanup/game-dna-collins-featured-row.jpg) ```````````````````````````` |
| Phone | [p](```````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/daily-cleanup/phone-390-story.jpg ````````````````````````) [p2](````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/daily-cleanup/phone-390-historical-match.jpg) ````````````````````````````` |

**Checks:** unit tests 517/517; lint, tsc and both builds pass.

| Suite | Result |
|---|---|
| Final suite | 96/96 |
| Polish | 75/75 |
| Showcases | 25/25 live on and off |
| a11y/perf | 24/24 live on and off; home CLS ≤ 0.004 |
| Lineup | 156/156 |
| Reliability | 83/83 |
| Simulation | 114/114 |
| Shot charts | 111/111 |
| Photos | 57/57 |
| Motion | 19/19 |

Preview: [live on](https://court-dna-basketball-analytics-git-court-dna-2-harjot-sandhu.vercel.app)

## Interaction corrections (previous update)

- **Whole feature surfaces.** These now respond as one surface on hover and open their destination from any open area:
  - The Compare showcase: matchup band, notes and chart.
  - The Shot Profiles, Player Map, Career Explorer and Build a Five showcases.
  - The DNA Daily story.

  On hover the border turns soft white, the surface lightens slightly, headings go white, the card lifts 2 px and the arrow moves. Controls keep their own actions: matchup pills switch without navigating, and Open / Game DNA / His season, the historical match cards, the career bars and the chart all behave as before.
- **Daily chart tooltips.** The game nearest the pointer is highlighted, with a tooltip showing its date, points and opponent from the game log (for example "Nov 9, 2026 · 24 PTS · vs. Washington Wizards"). It works by tap on phones and by focus plus arrow keys with Escape. The pregame label stays above its line, and clicks inside the chart never open the game.
- **Featured five.** Derrick Rose 2010-11 (Chicago, qualified, verified NBA headshot) replaces Steve Nash. On the preview, Build a Five opened with Rose, Bryant, Durant, Garnett and O'Neal in position. The saved-lineup question and the simulation are unchanged.

| | |
|---|---|
| Daily story hover + chart tooltip | [t](`````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/interactions/daily-story-hover-and-chart-tooltip.jpg) `````````````````````````````` |
| Compare showcase hovered over its chart | [c](``````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/interactions/compare-showcase-hover-on-chart.jpg) ``````````````````````````````` |
| Build a Five with Rose, hovered | [b](```````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/interactions/build-a-five-rose-hover.jpg) ```````````````````````````````` |
| Shot Profiles hovered | [s](````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/interactions/shot-profiles-showcase-hover.jpg) ````````````````````````````````` |
| Phone: tap a game | [p](`````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/interactions/phone-390-chart-tap-tooltip.jpg) `````````````````````````````````` |

**Checks:** final suite 90/90 (20 new interaction checks). Every other suite passes in both modes:

| Suite | Result |
|---|---|
| Polish | 71/71 |
| Showcases | 25/25 |
| a11y/perf | 24/24 |
| Lineup | 156/156 |
| Reliability | 83/83 |
| Simulation | 114/114 |
| Shot charts | 111/111 |
| Photos | 57/57 |
| Motion | 19/19 |

Unit tests 517/517, lint and both builds pass.

Previews: [live on](https://court-dna-basketball-analytics-10dq79lls-harjot-sandhu.vercel.app) · [live off (test branch, don't merge)](https://court-dna-basketball-analytics-hliw7gqhl-harjot-sandhu.vercel.app)

## Final refinements and Shot Profiles (previous update)

**Shot Profiles (new main feature):** `/shots` in the main nav, shareable by `?player=&season=`, a homepage showcase (Damian Lillard 2019-20: 1,349 recorded shots, 40.1% from three, 130 deep threes, all counted from the shot file), links from player-season pages, Compare and current-season pages. It reuses the existing Shooting Profile court (zones, 30-ft deep-three line, season-correct three-point line, tooltips, Escape) with every shot drawn, and fetches only the chosen player-season's file.

**Daily:** scoreboard previous/next buttons (disabled at the ends) with snapping. The pregame label sits on its own chip above the dashed line. Standout rows are whole-row links to Game DNA with that player selected. They now have a "Played like" column (under the name on phones) from the unchanged Daily DNA Match engine: Williamson → Karl Malone 1996-97, Collins → Glen Rice 1996-97, Acuff → Trey Burke 2017-18, White → Allan Houston 2002-03, Gilgeous-Alexander → Michael Jordan 2001-02.

**Historical comparisons:** names, legend, bars and values use each season's team color. Colors are lightened to 4.5:1 on the lightest chart panel, kept distinct, and player B's bars stay striped. Matchups share one portrait frame when either photo is full-bleed. The homepage pairs without matching photos were replaced in the showcase only: Twin Towers is Duncan 2002-03 vs Robinson 1997-98 (90), and Point guards is Paul vs Deron Williams 2007-08 (80). Both original pairs still work in Compare.

**Homepage previews:**
- Player Map labels never overlap each other, the ring or a dot, and dots never move.
- Career is now "Dirk's scoring, season by season" with a plain sentence from the data and clickable season bars.
- Build a Five has one set of cut-out photos plus a team badge on every card.

**Feature pages:**
- Player Map opens with a labelled real example and a full panel; deep links win.
- Compare opens with two large picking areas and a labelled real example matchup.

| | |
|---|---|
| Daily, before / after | [d](``````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/before-after-daily.jpg) ``````````````````````````````````` |
| Standouts, before / after | [s](```````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/before-after-standouts.jpg) ```````````````````````````````````` |
| Matchup photos and team colors | [m](````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/before-after-matchup.jpg) ````````````````````````````````````` |
| Map preview and Career | [mc](`````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/before-after-map-career.jpg) `````````````````````````````````````` |
| Build a Five | [b](``````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/before-after-build-a-five.jpg) ``````````````````````````````````````` |
| Compare initial state | [c](```````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/before-after-compare.jpg) ```````````````````````````````````````` |
| Player Map | [p](````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/before-after-player-map.jpg) ````````````````````````````````````````` |
| Shot Profiles homepage / page / phone | [h](`````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/09-shot-profiles-homepage-showcase.jpg) `````````````````````````````````````````` [sp](``````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/10-shot-profiles-page.jpg) ``````````````````````````````````````````` [ph](```````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/11-shot-profiles-phone-390.jpg) ```````````````````````````````````````````` |
| Live data off | [off](````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-release/12-historical-home-live-off.jpg) ````````````````````````````````````````````` |

**Checks (final commit):** lint, tsc and both builds pass, plus verify:data. Unit tests 517/517.

| Suite | Result |
|---|---|
| New final suite | 70/70 |
| Polish | 71/71 |
| Showcases | 25/25 live on and off |
| a11y/perf | 24/24 live on and off; home CLS ≤ 0.004 |
| Lineup | 156/156 |
| Reliability | 83/83 |
| Simulation | 114/114 |
| Shot charts | 111/111 |
| Photos | 57/57 |
| Motion | 19/19 |

Data, Style Match, the Daily DNA Match model, Galaxy coordinates, shot zones and the simulation are unchanged. Details: `docs/qa/court-dna-2/final-release.md`.

Previews of the final code: [live on](https://court-dna-basketball-analytics-n2rmlneih-harjot-sandhu.vercel.app) · [live off (test branch, don't merge)](https://court-dna-basketball-analytics-k9hmamp59-harjot-sandhu.vercel.app)

## Release polish and Daily DNA Match (previous update)

**Polish across the site**
- One interaction system: cards and showcases lift 2 px, brighten and warm their edge on hover (150–200 ms, hover-capable devices only), dim at once on touch, and show a focus ring around the whole surface by keyboard. Reduced motion turns the lift off.
- The four homepage showcases are whole-surface targets (one link or button per surface; matchup pills, the map and the lineup confirm stay separate controls).
- Trend cards keep "UTA · 17.4 PPG, was 3.8" on one line at every width from 320 to 1920 px; the logo sits on the photo corner.
- Team logos: current-season views use the NBA logo of that game's team. Historical seasons get a logo only where today's logo was already in use that season; otherwise a team-color monogram. Failed logos fall back to the monogram.
- Headshots: all 890 retired players with an NBA photo and all 461 Basketball-Reference photos were reviewed by eye. 27 NBA "latest" photos are coach or staff portraits (Nash, Billups, Redick, Kemba Walker…); they are never used. Same-team playing photos come first (Nash 2004-05 → Suns, Kidd 2001-02 → Nets, Olajuwon 1996-97 → Rockets). Small portrait photos are framed as a portrait card instead of stretched (the old Kidd crop).
- The Daily story: portrait at the top of the story with a faint team logo behind it; no empty band above the head.
- Anton now loads through `next/font` (preloaded, size-matched fallback): the homepage has no layout shift when the font arrives (home CLS 0.000).

**Daily DNA Match** (separate model, `lib/gameMatch/`, the Style Match is untouched): one game's 10 box-score rates (points per 100 possessions, usage, TS%, FT rate, three-point share, AST%, TOV%, REB%, STL%, BLK%) against all 10,121 qualified seasons, each standardized in its own era. The distance is weighted by how precisely one game measures each feature. Minimum 20 minutes, 8 FGA and 12 plays. A closest match is shown only within the calibrated bound. Up to two more are shown only if they're comparably close (within 0.5 standard errors), in the top 5% and inside the same bound. Never padded, and no percentages. Backtest (leak-free: the player's previous season): median rank 9.0% vs 14.0% for points-rebounds-assists and 29.2% for points only. Full method: `docs/daily-dna-match.md`.

Real results, Nov 30: John Collins (33, 6-9 3P) → Glen Rice 1996-97, then Chris Copeland 2012-13. Zion Williamson (34/12/5) → Karl Malone 1996-97 only. Jayson Tatum (22/7/10) → Russell Westbrook 2018-19, then Dončić 2024-25 and Dejounte Murray 2024-25.

| | |
|---|---|
| Daily, before / after | [daily](`````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/release/daily-before-after.jpg ``````````````````) |
| Historical headshots | [heads](``````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/release/historical-headshots.jpg ```````````````````) |
| Trend cards and hover | [trend](`````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/release/trend-cards-before-after.jpg) `````````````````````````````````````````````` |
| Phone 390 px | [phone](````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/release/live-390-daily-story.jpg `````````````````````) |
| Keyboard focus on a showcase | [focus](``````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/release/focus-career-showcase-keyboard.jpg) ``````````````````````````````````````````````` |
| Game DNA match detail | [detail](```````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/release/live-1440-game-dna-match-detail.jpg) ```````````````````````````````````````````````` |
| Live data off (production default) | [off](````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/release/off-1440-home-historical.jpg) ````````````````````````````````````````````````` |

**Checks (final commit):** lint, tsc, build in both modes, verify:data. Vitest 509/509. Browser suites: polish and match 71/71 (new), showcases 24/24 on and off, a11y and perf 24/24 on and off, lineup 156/156, reliability 83/83, simulation 114/114, shot charts 111/111, photos 57/57, motion 19/19. Homepage JS +2.3% (306.7 → 313.9 KB), CLS on a full scroll 0.046 → 0. Failures found and fixed during QA are listed in `docs/qa/court-dna-2/release.md`.

Previews of the final commit: [live on](https://court-dna-basketball-analytics-5fj978rvu-harjot-sandhu.vercel.app) · [live off (test branch, don't merge)](https://court-dna-basketball-analytics-hbvk6wkmo-harjot-sandhu.vercel.app)

## Unified homepage with four historical showcases (previous update)

The homepage is now **DNA Daily** (or, with live data off, the historical introduction with search) followed by four
showcases. Both modes render the same component. Details: `docs/qa/court-dna-2/unified-home.md`.

| Section | Featured (all verified, different players in each section) | Opens |
|---|---|---|
| Compare | LeBron James 2008-09 vs Dwyane Wade 2008-09 (Style Match computed live), plus three alternates with other players | `/compare?a=jamesle01_2009&b=wadedw01_2009` |
| Player Map | Stephen Curry 2015-16: a real preview from that season's map coordinates and closest-match search | `/galaxy?season=2016&player=curryst01` |
| Career Explorer | Dirk Nowitzki's 21 seasons, with 2010-11 highlighted | `/career/nowitdi01?season=2011` (new, optional parameter) |
| Build a Five | Nash 2004-05, Bryant 2005-06, Durant 2013-14, Garnett 2003-04, O'Neal 1999-00 on the hardwood court | Build a Five with that five loaded (asks before replacing a different saved lineup) |

- **Verified:** `tests/showcase.test.ts` checks every pick against the real files (exists, team, qualified, not a small
  sample, verified photo, on the map / in the career file, slot order) and checks that no player appears in two sections.
- **DNA Daily is unchanged** and still chooses its own players.
- **Vercel previews, live on and live off:**
  - Every headshot loaded.
  - The Build a Five handoff and the career link work.
  - No overflow at 1440, 1024 or 390 px.
- **Fixed during QA:**
  - A layout shift on the live-off homepage (CLS 0.157 → 0.026).
  - Map labels over the selected player's ring.
  - The map's player card covering the map at 1024 px.
  - Court names truncated on phones.
- **Checks:**
  - Lint, tsc and build pass; Vitest 481/481.
  - New homepage suite: 24/24 in each mode.
  - Lineup 156/156, reliability 83/83, simulation 114/114, shot UI 111/111, photos 57/57, motion 19/19, axe/perf 24/24 in both modes.
  - No overflow in 104 page/width checks; historical data unchanged.
- **Safari / iPhone:** still not possible here. Please check both previews in Safari.

| Live data on, 1440 px | Live data off | Phones (live on) |
|---|---|---|
| [live](````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/unified-home/sheet-live-desktop.jpg `````````````) | [off](```````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/unified-home/sheet-live-off.jpg ````````````````) | [390](````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/unified-home/sheet-live-390.jpg `````````````````) |

## Historical homepage, live data off (previous update)

This is the homepage Production shows while current-season data is off. It now matches the basketball-first design.
No feature, calculation, URL or setting changed. Details: `docs/qa/court-dna-2/historical-home.md`.

- **Search first:** Anton masthead with the player search beside it (1,280 px and wider) or below it.
- **Featured matchup (the main visual):**
  - Two color headshots on their teams' color fields, with the real Style Match score between them.
  - "Where they match / differ" and both players' seven trait bars (0–100 within each season).
  - A switcher covers four real comparisons: LeBron/Wade 2008-09, Curry 2015-16/Durant 2013-14, Duncan/Garnett, Nash/Paul.
  - Every number is loaded from the season files.
- **Tool tiles** for Compare, Player Map, Career Explorer and Build a Five.
- **Bug fixed:** on Vercel the prerendered homepage didn't mark "Home" as the current nav link. The nav now normalizes the path and re-checks it after mount.

**Verified on a real Vercel preview with live data off.** Production and the project settings were untouched; the test
ran on a throwaway branch, `court-dna-2-live-off-check`, with a test-only `.env`. Never merge that branch; delete it after review.
- `/` shows the historical homepage. Live routes return 404; the historical tools return 200.
- All eight featured headshots loaded from the NBA CDN.
- The switcher, search and nav work.
- No overflow at 1440, 1024 or 390 px.

**Safari / iPhone:** not possible here (WebKit download blocked; no Mac or iPhone). Please open the live-off preview in Safari before merging.

[historical home](`````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/historical-home/sheet-historical-home.jpg) ``````````````````````````````````````````````````

**Checks:**
- Lint, tsc and build pass; Vitest 476/476.
- Lineup 156/156, reliability 83/83, simulation 114/114, shot UI 111/111, axe/perf 24/24, photos 57/57, motion 19/19.
- One rare nav-click test failure was traced to the test reading the URL before navigation finished. It also happened with the old nav (1 in 30), and the test now waits for the URL.

## Final polish pass (previous update)

These are targeted refinements to the basketball-first design, not a redesign. No statistic, scale, data file, URL,
feature flag or production setting changed. Details: `docs/qa/court-dna-2/final-polish.md`.

- **DNA Daily:** larger portrait on a team-color field and a larger headline. The chart moves below the story under 1,280 px instead of squeezing beside it.
- **Compare / Style Match:** cut-out portraits stand on one continuous team-color field per side, with no frame of their own. Below 1,280 px each side stacks.
- **Player Map:**
  - Dots are larger and brighter.
  - With a player selected, the others step back, his matches get rimmed dots and he gets an orange ring.
  - Labels avoid his ring.
  - Coordinates and filters are untouched.
- **Build a Five:** the card leads with the three highest of its six existing lineup scores and the first observation. All six bars, the method link and the observations are under "All six scores and observations".
- **Game DNA:** the team comparison leads with shooting; counts follow, smaller. All bars still start at zero.
- **Player Evolution:** single games are quiet dots and the rolling window is a bold line with a value tag. The scale is unchanged.
- **Career Explorer:** a ‹ › stepper with "Season n of N", and edge fades on the season strip. Arrow keys still work.
- **Style Match timeline:** one line of match stretches (each a button), then compact dots with dates only where the match changes. Every snapshot is still selectable.
- **Motion:** a new suite, `docs/qa/motion_qa.py` (19/19), covers interrupted swaps, reduced motion, the lineup pop, and keyboard and stepper focus.
- **Intermittent tests:** the three flaky checks were each fixed at the cause (an entrance animation, async lineup restore, a slow second download). All three suites then passed three runs in a row.
- **Production-off homepage:** I built it locally with `VERCEL_ENV=production`. The historical home loads; every live route and both QA routes return 404; no overflow at 390, 1024 or 1440 px.
- **Safari:** WebKit can't be downloaded in this environment. A feature review found nothing beyond Tailwind 4's existing Safari 16.4 baseline, but it hasn't been tested in Safari.

| Mockup vs. 1440 / 1024 / 390 px (preview, real data) |
|---|
| [vs mockup](``````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-polish/sheet-vs-mockup-3-widths.jpg) ``````````````````````````````````````````````````` |

Every page: [1440 px](https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-polish/sheet-1440.jpg) · [1024 px](https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-polish/sheet-1024.jpg) · [390 px](https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-polish/sheet-390.jpg) · production-off home [1440](```````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-polish/production-off-home-1440.jpg) ```````````````````````````````````````````````````` / [390](````````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final-polish/production-off-home-390.jpg) `````````````````````````````````````````````````````

**Checks:**
- Lint, tsc and build pass; Vitest 476/476.
- Lineup 156/156, reliability 83/83, simulation 114/114, shot UI 111/111, axe/perf 24/24, photos 57/57, motion 19/19.
- No horizontal overflow in 104 local page/width checks or in any preview screenshot.
- Historical data matches `main`.

## Basketball-first redesign (previous update)

The approved four-panel mockup is now built from working COURT DNA components with real data and real headshots. No
statistic, formula, historical data file, feature flag or production setting changed.

- **Shared layer:**
  - Every page opens with an Anton masthead and an orange slash, followed by one main visual.
  - Section labels use the same slash.
  - The nav has an active underline, a search field on wide screens and a new **Career** entry.
  - Pages use up to 1,400 px; reading text and dense tables keep their own widths.
- **Headshots:**
  - Photos are now in color everywhere.
  - A new wide frame (the 1040×760 headshot) sets NBA cut-outs on the team's color field.
  - The season and team always come from the data, and matchup pages say the photo is the most recent headshot.
  - The resolver, ID maps and fallbacks are unchanged.
- **DNA Daily:**
  - Compact scoreboard cards; the whole card opens Game DNA.
  - One featured story: a standing portrait, a "White scores 37" headline, the real line and result, the gap to his average, and his season as a line chart.
  - Trending players as photo cards; standouts stay as a compact table.
- **Compare:**
  - A matchup band: two large color portraits, names, season and team, with the Style Match ring between them.
  - "Where they match / differ" uses short names ("LeBron rebounds…").
  - Paired 0–100 bars on one scale are the main chart; the radar, both shot courts, the phone A/B court selector, basic stats, swap and deep links stay.
- **Player Map:**
  - The map takes about 75% of the width.
  - The side panel shows the photo, verified team, PTS/AST/3P%, Profile and Compare (with his closest match), Career, and the closest styles.
  - Labels avoid the zoom buttons, the phone map is taller, and the window labels are short on phones.
  - Coordinates are untouched.
- **Build a Five:**
  - I tested hardwood against the dark court; hardwood won on atmosphere and contrast.
  - The court takes about two-thirds of the width, with large color headshot cards.
  - The real Lineup Identity Card sits beside it with a "Simulate this five" button. There is no invented lineup rating.
  - Shot DNA courts are unchanged.
- **Game DNA:** a scoreboard row, the factual "biggest gap" headline, a featured top performer, and a team comparison drawn as zero-based bars. Box score and periods follow.
- **Player Evolution:**
  - A header with the portrait, name, team and four numbers.
  - The DNA Timeline card holds the stat and window controls, a trend line (or a plain note when there are too few games), and a chart drawn at its real width, so phones keep readable labels.
- **Historical Style Match:**
  - The same matchup band; the historical team is looked up from its season file.
  - The weekly timeline names only the weeks where the match changes, with a sentence for the selected week.
  - The 265 gate, 20 games / 500 minutes, Provisional labels and freshness stay.
- **Career Explorer:** a portrait header, a dominant timeline (bars = points per game, colored by that season's team), and a new `/career` index with search and ten long careers.

| Mockup vs. built (preview, real data) |
|---|
| [vs mockup](`````````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/basketball-first/sheet-vs-mockup.jpg) `````````````````````````````````````````````````````` |

| Desktop, every page | Phones (390 px) |
|---|---|
| [desktop](`````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/basketball-first/sheet-desktop.jpg ``````````````) | [phones](``````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/basketball-first/sheet-mobile.jpg ```````````````) |

Before → after: [contact sheet](``````````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/basketball-first/sheet-before-after.jpg). ``````````````````````````````````````````````````````` Motion: [Swap, frame by frame](```````````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/basketball-first/motion-compare-swap-frames.jpg). ````````````````````````````````````````````````````````

**Checks** (full table in `docs/qa/court-dna-2/basketball-first.md`):
- Lint, tsc and build pass; Vitest 476/476.
- Browser suites: lineup 155/155, reliability 83/83, shot UI 111/111, simulation 114/114, axe/perf 24/24, photos 57/57.
- No horizontal overflow in 104 page/width checks (320–1920 px); no sideways scroll at 200 % text.
- CLS ≤ 0.04 on every page.
- Python: the same 31 baseline failures as `main`.
- Historical data matches `main`.

**Remaining:**
- The Compare page still uses the original rounded radar ("Style shapes") as its secondary view.
- Long seasons in Career scroll sideways.
- The QA replay page for Style Match is narrower than the live player page.
- Not checked: Safari, real devices, a screen reader, Lighthouse on the protected preview.

## Final redesign and player headshots (previous update)

**Headshots, one system for the whole site.** `PlayerPhoto` asks one resolver (`lib/photoManifest.ts`) for verified
images in order: NBA headshot CDN → ESPN → Basketball-Reference → Wikimedia → team-color tile. Players are matched
by id only, never by name. Details: `docs/photo-system.md`.

- **NBA CDN:** returns HTTP 200 with a generic silhouette for ids it lacks, so each id was fetched server-side
  (preview-only QA route) and hashed. 2,724 ids checked; only real headshots are listed.
- **ESPN:** used only where the Basketball-GM community map pairs the player with an ESPN id *and* ESPN's own
  athlete record has the same name (77 of 81; the 4 mismatches were dropped).
- **Basketball-Reference:** the player's own id is the identity; 461 of 753 images loaded in a throttled check.
- **Display:** the tile is always underneath and the photo fades in only once loaded. Each fallback is tried once,
  so there are no loops or layout shifts. Historical seasons use black and white, current-season views use color.

| Group | n | NBA CDN | ESPN | Basketball-Reference | Wikimedia | Fallback tile | With a photo |
|---|---|---|---|---|---|---|---|
| Current-season players (2026-27) | 640 | 608 | 0 | 0 | 0 | 32 | 95.0% |
| All historical players | 2,093 | 1,340 | 77 | 384 | 0 | 292 | 86.0% |
| Distinct players in the Style Match pool | 1,806 | 1,204 | 56 | 340 | 0 | 206 | 88.6% |
| Qualified historical player-seasons | 10,121 | 7,526 | 251 | 1,851 | 0 | 493 | 95.1% |
| &nbsp;&nbsp;Player-seasons 1995-96 to 1999-00 | 1,198 | 448 | 3 | 553 | 0 | 194 | 83.8% |
| &nbsp;&nbsp;Player-seasons 2000-01 to 2004-05 | 1,607 | 725 | 25 | 641 | 0 | 216 | 86.6% |
| &nbsp;&nbsp;Player-seasons 2005-06 to 2009-10 | 1,635 | 956 | 116 | 480 | 0 | 83 | 94.9% |
| &nbsp;&nbsp;Player-seasons 2010-11 to 2014-15 | 1,713 | 1,429 | 107 | 177 | 0 | 0 | 100.0% |
| &nbsp;&nbsp;Player-seasons 2015-16 to 2019-20 | 1,755 | 1,755 | 0 | 0 | 0 | 0 | 100.0% |
| &nbsp;&nbsp;Player-seasons 2020-21 to 2024-25 | 1,836 | 1,836 | 0 | 0 | 0 | 0 | 100.0% |
| &nbsp;&nbsp;Player-seasons 2025-26 to 2029-30 | 377 | 377 | 0 | 0 | 0 | 0 | 100.0% |

**Other changes**
- **Last-10 form:** the W/L strings are now a record ("Last 10: 3–7") on DNA Daily and Game DNA.
- **Game DNA:** a compact scoreboard row replaces the two tall color panels. The headline is "Biggest gap in the box
  score: Brooklyn Nets made six more threes (17 to 11)", with no wording that implies it decided the game.
- **Player Map:** the map is larger, the controls fit on one row, and a side panel shows the selected player's
  headshot, Profile and Career links, and the closest matches with headshots and scores.
- **Career Explorer:** a visual timeline in which bar height is points per game, colored by that season's team, and
  the selected season stays in view on phones.
- **Build a Five:** the court takes most of the width, headshots grow to 60 px on desktop, and players animate in on
  add, swap and remove.
- **Credits:** the text now names every image source.

| Desktop (1440 px, preview, real data) | Phones (390 px) |
|---|---|
| ![desktop](https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final/sheet-desktop.jpg) | ![phones](https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final/sheet-mobile.jpg) |

Fallback example: [tile vs photo](````````````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/final/example-fallback-tile-vs-photo.jpg) `````````````````````````````````````````````````````````

**Checks:**
- Vitest 475/475; lint, tsc and build pass.
- Photo failure suite 57/57 (served, 404, refused, slow).
- Reliability 83/83, axe 24/24, lineup 155/155, shot charts 111/111; simulation passes.
- No horizontal overflow in 96 local and 88 preview page/width checks (320–1920 px).
- Historical data unchanged vs `main`.

**Remaining:**
- 206 historical players (mostly late-1990s role players) and 32 brand-new current players have no verified photo
  and show the tile.
- Style Match results aren't live yet on real data (20 of 265 players qualify), so the screenshot uses the
  2025-26 QA replay.
- On phones, the map's selected-dot label can sit under the zoom buttons.

## Visual redesign (previous update)

Every page now leads with basketball, not tables. No statistic, calculation, data file, URL, feature gate or
production setting changed.

- **Player identity:**
  - Every player is shown with a headshot tile. Licensed photos are used where they exist, shown in black and
    white because they come from other seasons and teams.
  - Otherwise a fallback tile: the season's team colors, a half-court arc and a jersey-style monogram.
- **Photo bug fixed:** player photos had stopped loading, on the live site too. Wikimedia now serves only its
  standard thumbnail widths, so photos now request a standard width sized to the tile.
- **DNA Daily:** a one-row scoreboard strip with team stripes, then a full-width featured story (headshot, name,
  big number, game chart and two buttons) on the first screen. Trending players have headshots.
- **Compare:** two large headshots facing each other with a Style Match score ring between them. "Where they
  match" sits right below. The mirrored 0–100 bars are now the main chart; the radar shapes moved below as
  "Style shapes".
- **Game DNA:** team-colored score panels with large scores, "The difference" as a headline, then top-performer
  cards with headshots. The box score follows.
- **Player Evolution:** headshot and a large name in the header; the chart comes right after the stat picker,
  the window buttons and the trend verdict; summary numbers below it.
- **Historical Style Match:** the current player and his match face to face with the score ring. The
  week-by-week timeline is now stops on a track, with the selected week highlighted and kept in view.
  Before matches open, a ring shows the pool filling toward 265.
- **Checks:**
  - No horizontal overflow at 320, 390, 768, 1024 or 1440 px. A phone overflow from the new scoreboard strip
    was found on the preview and fixed.
  - axe 24/24, reliability 83/83, shot charts 111/111, simulation 114/114, lineup 155/155 (the known flaky
    refresh check passes on rerun).
  - Vitest 464/464; lint and build pass.

| Daily (real data) | Compare |
|---|---|
| ![daily](https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/redesign/daily-desktop.jpg) | ![compare](https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/redesign/compare-desktop.jpg) |
| **Style Match (2025-26 replay)** | **Game DNA** |
| [style](``````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/redesign/style-match-desktop.jpg ```````````) | [game](```````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/redesign/game-dna-desktop.jpg ````````````) |

Phones (390 px): ![phones](https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/redesign/phones-390.jpg)

## Design and clarity pass (previous update)

Each section now opens with the answer, uses everyday basketball words, and keeps the exact stat names and
formulas behind **Details** or on How it works. No formula, value, data file, feature gate or production
setting changed. Full record: `docs/qa/court-dna-2/design-overhaul.md`.

- **Style Match:** the headline is "Who in NBA history played like Luka Dončić?". Before the pool qualifies,
  the section shows "Historical matches will appear when enough players qualify" and a progress bar
  (20 of 265). The bars use plain stat names with a one-line legend. A newly found closest match rises in over
  220 ms; the name and score change on the first frame.
- **Player Evolution:** a verdict line before the numbers, e.g. "Points: up over his last 10 games compared
  with the 10 before".
- **Game DNA:** "Biggest edge" under the score, e.g. "made 9 more threes (17 to 8)".
- **Compare:** "Where they match / separate" moved up, directly under the two players and the score.
- **Copy:** plain wording on the player profile, Player Map, Career and Build a Five (which now shows how many
  spots are left), and a five-sentence "short version" at the top of How it works.
- **Interaction rules:** 1200×630 share cards with names only and no numbers, page titles and descriptions,
  larger hit areas, and anchors that clear the sticky header. Rules skipped on purpose: theme initialization
  (there's only one theme) and toasts (there are none).
- **Checks:**
  - No horizontal overflow at 320, 390, 768, 1024 or 1440 px on all 11 main pages.
  - axe 24/24, reliability 83/83, shot charts 111/111, simulation 114/114, lineup 155/155 (the known flaky
    refresh check passes on rerun).
  - Vitest 464/464; lint and build pass.

| Phone 390 px: before | after |
|---|---|
| [before](`````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/overhaul/sheet-before-390.jpg ``````) | ![after](https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/overhaul/sheet-after-390.jpg) |

Desktop 1440 px: [before](````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/overhaul/sheet-before-1440.jpg `````````) · [after](`````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/overhaul/sheet-after-1440.jpg ``````````). The local captures of
current-season pages use the synthetic test source.

## Current-season Style Match (previous update)

Current players compared with the 1996-97 to 2025-26 player-seasons by the **original Style Match model,
unchanged** (same 12 features, weights, 1st/99th clipping, season-relative z-scores, distance and score).
Full write-up: `docs/style-match-current.md`. Validation record:
`docs/qa/court-dna-2/style-match/validation-results.json`.

- **All 12 inputs reproduced** from game logs and play-by-play, using Basketball-Reference's formulas. Two
  source traps were fixed:
  - Shot distance comes from the coordinates. The NBA's own distance field is off by a median 1.6 ft.
  - The NBA team log records game minutes, so team minutes are five times that.
- **Same precision as the historical inputs.** Current values are rounded to Basketball-Reference's published
  precision, and qualification uses whole minutes.
- **Parity, end to end against the stored profiles:**

  | Season | Qualified (stored / recomputed) | Same closest match | Top-10 overlap | Max score difference |
  |---|---|---|---|---|
  | 2025-26 | 377 / 377 | 372 / 377 | 9.90 | 0.37 |
  | 2015-16 | 350 / 350 | 340 / 350 | 9.84 | 0.78 |
  | 2002-03 | 313 / 311 | 296 / 310 | 9.72 | 0.64 |

  Raw inputs match Basketball-Reference within rounding for nearly every qualified player. The exception is
  the 0-3 ft share, where one or two shots per player fall on the other side of the 3 ft line. The
  normalization port matches `analysis/step3` (run as-is) to nine decimal places.
- **2026-27 cohort.** Through Nov 28, only 20 players qualify (20 G, 500 MP). Backtests on 2024-25 and 2025-26
  show that a cohort this small moves profiles a lot. So matches **open when 265 players qualify**: the
  smallest historical cohort (1998-99), reached around mid-January in both backtests. Until then the page shows
  cohort and player progress. This gate is an owner decision (see below).
- **Dated, versioned snapshots** for the opening night, every Monday after it and the latest complete night.
  Each is rebuilt from the games up to its date with the cohort qualified by then, never from present-day
  totals. Snapshots are reproducible byte for byte (tested).
- **Refresh:** at most every six hours, only from complete game nights. A failed update keeps the last verified
  result across instances (Data Cache stale-on-error; fallback scenario in
  `docs/qa/court-dna-2/style-match/fallback_scenario.sh`).
- **UI:**
  - Player Evolution has a **Historical Style Matches** section: closest match, feature bars, next closest,
    a snapshot slider and "since the first snapshot" changes.
  - New **This season vs history** compare at `/compare/history`.
  - The original `/compare` and its links are unchanged.
- **Player Map:** the projection onto the map's fixed basis is validated, and historical coordinates hash
  identically. The current-season layer is deferred because it would be empty until the gate opens.
- **Production:** still off, with the other live features.

**Owner decision applied: 265-player threshold kept.**
- Matches open automatically on the first nightly refresh at which 265 players meet 20 games and 500
  minutes and every check passes: live data on, complete game nights, no missing inputs. There's no manual
  switch. A day-by-day test covers this.
- Every comparison is labeled **Provisional** and shows games, minutes, the data-through date and the last
  update time.
- Before the threshold, a progress bar shows the qualified pool (20 of 265 now) plus the player's own games
  and minutes.
- The **DNA Timeline for historical matches** has one stop per dated snapshot since the threshold, showing
  that date's closest match and marking changes. It works with arrow keys, and selecting a stop updates the
  match, bars and change summary.

| | |
|---|---|
| Match timeline (2025-26 replay, Feb 2 selected: the top match changed to LeBron James 2010-11) | [timeline](````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/style-match-timeline-desktop.jpg `````) |

**Evidence.** Last season replayed through the same pipeline on the preview (QA-only route, 404 in
production). Real data; matches drawn only from seasons before 2025-26:

| | |
|---|---|
| Dončić, 2025-26 replay, latest snapshot (Apr 12): LeBron James 2010-11, 91 | [latest](```` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/style-replay-latest-desktop.jpg ````) |
| First snapshot (Jan 14, 268 qualified), selected with the keyboard: James Harden 2015-16, 90 | [first](`````````````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/style-replay-first-snapshot-keyboard.jpg) `````````````````````````````````````````````````````````` |
| This season vs history (desktop) | ![compare](https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/compare-history-desktop.jpg) |
| Phone 390 px: Style Matches and This season vs history (no horizontal overflow) | [phone](``````````````````````````````````````````````````````````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/style-and-compare-history-phone-390.jpg) ``````````````````````````````````````````````````````````` |
| **2026-27 now:** Dončić's page shows the gate (20 of 265 qualified, through Nov 28) and his progress (17 of 20 G, 618 of 500 MP) | [closed](``````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/style-current-closed-desktop.jpg ```````) |
| Before (previous update): Player Evolution with no historical matches; its footnote said Style Match wasn't computed for current players | [before](```````` https://raw.githubusercontent.com/harjotsandhu24/court-dna-basketball-analytics/court-dna-2/docs/screenshots/court-dna-2/after-player-evolution-desktop.jpg ````````) |

## Pre-merge verification (previous update)

1. **Data rights: unresolved, blocks public release.** NBA.com Terms of Use (updated Jul 13,
   2026):
   - §1 allows only personal, non-commercial use and prohibits public use on another website.
   - §9 limits NBA statistics to news reporting or private, non-commercial use with prominent
     NBA.com attribution.
   - §9 also reserves for express prior consent any play-by-play account or depiction and any
     database of comprehensive, regularly updated statistics.

   Daily scores, full box scores, per-player logs, quarter scores and shot-level charts fall
   squarely in those categories. llimllib/nba_data has no license file, and attribution isn't
   permission. Field-by-field table and options: `docs/live-data.md#rights-unresolved-blocks-public-release`.
   *(Not legal advice.)*
2. **Exposure.** The preview is behind Vercel Authentication: an unauthenticated PageSpeed request
   was redirected to `vercel.com/login`. **Fix shipped:** production now defaults to **off**
   unless `LIVE_DATA_PROVIDER` is set. The homepage then shows a historical home, live routes and
   the shots API return 404, and nav and footer drop live links. This was verified with a local
   production-mode build.
3. **Fallback survives failures and instance changes. Bug found and fixed.** Next.js returns a
   failed upstream response instead of its cached copy, so a new server instance during an outage
   showed "unavailable". Source files now go through the shared Data Cache, and on failure the last
   complete copy is read back explicitly. Tested end to end against a controllable test source
   (outage, server restart, no cache, schema change, recovery): `docs/qa/court-dna-2/fallback.md`.
   Pages show "The latest update failed; this is the last verified data". Remaining limit: a schema
   change on a fresh instance pauses the pages instead of showing old data.
4. **Mobile, reduced motion, performance.**
   - 0 px horizontal overflow on every live route at 320–390 px.
   - With reduced motion, the timeline and compare bars change instantly. By default they take
     200–220 ms, interruptible.
   - New pages (Lighthouse mobile, local build): Daily 99 (LCP 1.98 s, CLS 0.003), Game DNA 95
     (LCP 1.67 s), Player Evolution 83 with CLS 0.246, caused by the follow button moving when the
     font loaded. **Fixed** (CLS 0.000).
   - On the real preview (desktop): TTFB ~30 ms, LCP 116–128 ms, CLS 0. The first shot-chart load
     takes 2.1 s.
5. **Design review** against all five Charles Liu guides and the audit: `docs/qa/court-dna-2/design-review.md`.
   Fixed:
   - Uppercase tracked labels changed to sentence case.
   - Text glyphs (☆★⚠) replaced with one line-icon set.
   - Dashed reference lines made solid.
   - Hover limited to pointer devices; press feedback at 0.97.
   - Baseline-aligned score rows.
   - Empty-date call to action.
   - Chart bars raised from 2.43:1 to 3.83:1.
   - Table links at 24 px+.
   - The dead band on the historical home filled.
6. **Python failures were present before the branch.** The 31 failing test IDs are identical to
   the baseline. All are `FileNotFoundError` for git-ignored pipeline files:
   `data/with_archetypes.csv` (14), `data/canonical_player_seasons.csv` (10),
   `raw/Advanced.csv` (2), `data/shot_location_summary.json` (2), `raw/Team Summaries.csv` (1),
   `data/source_manifest.json` (1), `data/galaxy_coords.json` (1). The per-test table and how to
   regenerate them are in `docs/qa/court-dna-2/README.md`.

## Checks

- Lint, `tsc --noEmit`, `npm run verify:data` and `npm run build` (normal and production mode)
  all pass.
- Vitest: **476 / 476** (baseline 386; Style Match, photo-system and short-name tests added).
- Python: the same 31 pre-existing failures as `main` (missing gitignored data files), no new ones.
- Browser suites: reliability 83/83, shot UI 111/111, sim 114/114, axe 24/24 on desktop and phone,
  lineup 155/155. One lineup check is pre-existing timing-sensitive; it failed once on the
  baseline too.
- Historical artifacts: `public/data`, `analysis/` and `raw/` unchanged vs `main`; Player Map shared-basis coordinates hash identically.
- Lighthouse on existing routes: CLS 0.256 → 0.001 on Compare and 0.248 → 0.025 on Player Map,
  LCP within ±6%, scripts lighter.

## Blockers and decisions for the owner

| # | Decision | Options |
|---|---|---|
| 1 | **Current-season data rights** (blocks enabling live features publicly) | (a) Ask the NBA for consent; (b) license a feed whose terms cover public display: BALLDONTLIE $9.99–$39.99/mo or a Sportradar quote (an adapter swap, since `lib/live/sources/` is isolated); (c) get legal advice on scope; (d) keep live features off and merge the redesign only |
| 2 | Merge with production default **off** | Safe to merge now: production stays the historical site plus the redesign. Turning live data on later means setting `LIVE_DATA_PROVIDER=llimllib` in Vercel for Production and redeploying |
| 3 | Preview access | Keep the preview link private. Optionally set `LIVE_DATA_PROVIDER=off` for the Preview environment too |
| 4 | Existing historical shot charts | They use a stats.nba.com mirror; `docs/data.md` already lists their rights as unresolved. Same §9 question; not changed by this PR |

**Not verified:** Safari/WebKit and real phones, a screen reader, Windows high contrast, Lighthouse
on the protected preview, field INP.

**Rollback:** live features are already off in production by default. Otherwise, revert the merge
commit. There's no database or migration.

https://claude.ai/code/session_013VFfwLX5Wwf11vM3zVm5o2



