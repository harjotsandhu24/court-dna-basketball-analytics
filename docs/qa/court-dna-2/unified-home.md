# Unified homepage: QA (2026-11-30)

The homepage is now DNA Daily (or, with live data off, the historical introduction with search) followed by four
historical showcases. Both modes render the same `components/home/HistoricalShowcases.tsx`. Screenshots are in
`docs/screenshots/court-dna-2/unified-home/`, all taken on real Vercel previews with real headshots.

## Featured player-seasons (all verified)

`lib/showcase.ts` holds the picks. `tests/showcase.test.ts` checks each one against the real files: the season exists,
the team matches, the season is not small-sample, it is in the qualified comparison pool, and the player has a verified
photo. It also checks that the map pick is on that season's Player Map, Dirk's 2010-11 is in his career file, the lineup
follows Build a Five's slot order, and no player appears in two sections.

| Section | Player-seasons | Notes |
|---|---|---|
| Compare | LeBron James 2008-09 CLE vs Dwyane Wade 2008-09 MIA (default). Alternates: Iverson 2000-01 PHI vs McGrady 2002-03 ORL, Duncan 2002-03 SAS vs Olajuwon 1996-97 HOU, Paul 2007-08 NOH vs Kidd 2001-02 NJN | Style Match computed live (91 for LeBron/Wade). The alternates avoid every player used in another section. |
| Player Map | Stephen Curry 2015-16 GSW | Same per-season coordinates, axis flip and closest-match search as `/galaxy` (Lowry, Harden, Paul). Links to `/galaxy?season=2016&player=curryst01`. |
| Career Explorer | Dirk Nowitzki, 21 seasons, 2010-11 highlighted (23.0 PPG) | Links to `/career/nowitdi01?season=2011` |
| Build a Five | PG Nash 2004-05 PHO, SG Bryant 2005-06 LAL, SF Durant 2013-14 OKC, PF Garnett 2003-04 MIN, C O'Neal 1999-00 LAL | All present, qualified and accepted by the builder |

Every number is loaded from the data at view time; none is hardcoded. All 17 featured player-seasons fall between
1996-97 and 2025-26. DNA Daily's players are still chosen by its existing rules.

## Small additions

- **`/career/{id}?season=YYYY`** opens that season first. An unknown season falls back to the latest, exactly as before,
  and existing career URLs are unchanged.
- **"Open this five in Build a Five"** writes the featured lineup into Build a Five's own saved-lineup slot; the builder
  then validates and restores it as usual. If a different lineup is already saved, the homepage asks first and offers
  "Replace and open", "Keep mine and open" and "Cancel". Simulation code is untouched.

## Verified on Vercel

**Live data on** (court-dna-2 preview):
- DNA Daily is first, picked by its own rules (Ayo Dosunmu, 34 points).
- All four showcases follow, and all 20 headshots on the page loaded from the NBA CDN.
- The Build a Five button opened the builder with the five players in position.
- The career link opened Dirk at 2010-11.
- No overflow at 1440, 1024 or 390 px.

**Live data off** (throwaway `court-dna-2-live-off-check` preview):
- The historical introduction and search come first, followed by the same four showcases.
- All live routes return 404 and all nine showcase headshots loaded.
- No overflow at 1440, 1024 or 390 px.

## Tests

| Check | Result |
|---|---|
| ESLint, tsc, `next build` | pass |
| Vitest | 481 / 481 (5 new showcase data tests) |
| `docs/qa/showcase_qa.py`, live on / live off | 24/24, 24/24 |
| Lineup, reliability, simulation, shot UI, photos, motion | 156/156, 83/83, 114/114, 111/111, 57/57, 19/19 |
| axe + performance, live on / live off | 24/24, 24/24. Homepage CLS: desktop 0.012 live on, 0.026 live off; phone 0.000 in both modes. |
| Horizontal overflow, 13 pages × 8 widths | 0 of 104 |
| Historical data vs `main`, `verify:data` | unchanged, OK |

`showcase_qa.py` covers:
- All four showcases appear, and their links point to the right pages.
- The featured names and seasons appear.
- The map preview is drawn, and a keyboard Enter switches matchups.
- The Build a Five handoff, including all three confirmation outcomes.
- The career starting season, including the fallback.
- A 390 px pass with reduced motion: no overflow, five full names on the court, and no page errors.

Problems found and fixed:
- On the live-off homepage the layout shifted by 0.157 on desktop. The matchup and career placeholders were shorter
  than the loaded content, and the headline wrapped differently before the display font loaded. CLS is now 0.026.
- Map labels overlapped the selected player's ring.
- At 1024 px the map's player card covered much of the map; below 1,280 px it now sits under the map.
- Court names were truncated on phones; phones now show last names.

The accessibility suite also had to change: it waited for every animation to finish, but the loading pulse on a
not-yet-visible preview loops forever. It now waits only for finite transitions.

## Performance

Below-the-fold previews load only when they come within 400 px of the viewport (`useNearView`). The map preview is one
SVG drawn from the season's Player Map file plus the shared similarity pool (already cached when the Compare matchup
loaded). The full analytical tools are not mounted on the homepage.

## Safari / iPhone

Still not possible in this environment (the WebKit download is blocked; no Mac or iPhone). Please check both previews in
Safari before merging.
