# COURT DNA — approved decisions and status

The settled product decisions and the review status of recent work. "Approved" means the owner said so; nothing is
promoted here on the strength of passing tests alone. Bug-level detail and regression tests: `docs/qa/ISSUES.md` (row
numbers in brackets). Working rules: `CLAUDE.md`.

Last updated: Dec 29, 2026, owner approval of the final design and acceptance of documented risks; release to production. Earlier: Dec 14, 2026, final consistency pass [126] (branch `court-dna-2`, PR #1 open and unmerged; production unchanged; Phase 3: Task 1 implemented, awaiting the owner's physical-iPhone sign-off; Task 2 implemented, awaiting the owner's final visual approval; shot-aware Game DNA research concluded, implementation deferred).

**Phase 2 status (owner, Dec 11): implementation complete, with one explicitly unresolved issue (Tobias Harris,
[105]). Not fully approved and not release-ready.** Release requires the independent pre-release audit below.

## Approved and complete (do not change without a verified reason)
- **Player portraits and headers:** the owner's approved portrait design (Pass 8, Dec 8).
- **Career Explorer scoring chart** (Dec 10):
  - vertical PPG bars on a zero-based axis;
  - limited-minute seasons as horizontal stripes, kept distinct from the benchmark;
  - one short benchmark marker per bar, confined to its bar, never joined into a line, visible above short bars;
  - season selection and mobile swiping;
  - subtitle "Select a season to explore the numbers and playing style.", kept short.
- **Scoring benchmark = eligible-player average** (Dec 10): the arithmetic mean PPG of that season's eligible players
  (500+ minutes, 20+ games). Not the median; the median is no longer stored [91].
- **Eligible-player averages and verified ranks** (Dec 10) as the calculation standard: per-season arithmetic means;
  ranks among the same players, ties shared, turnover rate fewest-first. Checked from raw CSVs by
  `docs/qa/verify_stats.py` [90].
- **Playing Style bars** (Dec 10): the horizontal percentile bars with category name and short description; the
  percentile model stays.
- **Archetype classifications and rules:** unchanged since the pipeline; `lib/archetypeRules.ts` replays them exactly.
- **Archetype cards, direction:** actual statistics with independently verified rankings ("12th of 377 eligible
  players"); the "How this was decided" expandable section; no vague praise. Jokić's card was the reference the owner
  fully approved (Dec 10).
- **Context-preserving search** (Dec 10): a pick opens the searched player in the current section, the "Open in"
  choices, and graceful unavailable-view messages [88].
- **Archetype wording standard:** every claim verified against data; leads name only measurements that stand out;
  role-change sentences show measured values, never invented increases [94, 95].

## Implemented, awaiting owner review (Dec 10 evening)
- **Archetype card simplification [98, 99]:** name, one sentence, at most two standout statistics, one-line role note;
  full numbers under "How this was decided". Evidence rule: absolute rank 15th or better among eligible players; the
  per-game number for the same activity only when no rating input qualifies; otherwise none.
- **Playing Style numbers on demand [100]:** tap a category for value, eligible-player average and rank.
- **Player view strip [89, 96]:** under every player header; one row that scrolls sideways on phones.
- **Compare navigation [97, 101]:** a strip per selected player in the one- and two-player states. Current-season
  Compare keeps its own mode in search.
- **Compare season-repair note fix [102].**
- **Evidence hierarchy tiers 2–3 [103, 104]** (Dec 11): with no top-15 standout, up to two tendencies beside the
  eligible-player average (10%+ better than the average and top half by rank); a specialist condition with neither is
  stated as about average (within 10%) with the number. Balanced never means "all-around": verified top-15 inputs are
  shown with ranks, else tendencies, else no strength named. Tier 1 and Gobert unchanged. Owner's physical-iPhone
  review (Dec 11): Quentin Grimes, Lonzo Ball and Rudy Gobert passed; Tobias Harris did not [105].

## Implemented, awaiting owner's physical-iPhone sign-off (Phase 3 Task 1, Dec 11-12)
- **Standout performances [106]:** lines with 10+ PTS, REB or AST or 5+ STL or BLK, ranked by how few player games this
  season reached all of those numbers; one box-score reason per row; Played-like percentile labelled
  "match strength"; incomplete-night note; stacked entries on phones. (Featured story: replaced by [119].)
- **Surnames [107]:** one shared helper; suffixes (Jr., Sr., II-V) never shown as the surname.
- **Closest historical season when none qualifies [108]:** shown as "Closest historical season — not a close match"
  (weak-match checks: Davis → O'Quinn, Young → Billups, Kyshawn George → Pokusevski); matching model unchanged.
- **Desktop Standout wrap [109]:** the no-match reason wraps inside its column.
- **Navigation handoffs [114, 115] (independent navigation audit, Dec 14):** Back from a season opened in Game DNA's
  "Who did they play like?" returns to the same player and match; Shot Profiles opened from a two-player Compare links
  back to that exact pair. Model, rankings and layouts unchanged.
- **Audit corrections (independent audit, Dec 14) [116, 117]:** the scoring-based Big fallback is shown as "Scoring
  Big" (strict, rim-pressure-backed seasons stay "Interior Scorer"); ineligible seasons' Playing Style numbers are
  labelled reference placements, without rank badges. Display only; classifications, percentiles and data unchanged.
- **Featured performances [119] (owner-approved Dec 14; rules A and B, no rule C):** up to 3 full story cards per
  completed date, chosen by Game Score: top 0.5% of the season's player games through the date (A), or top 2.5% with a
  Standout line reached by at most 0.1% of them (B); ordered by Game Score, then rarer line; no qualifier, or under
  1,000 player games, = the night's highest Game Score alone. Points above average is context only. Featured players
  stay eligible for Standouts (the old exclusion is removed). Layout superseded by [123]. Standout rarity method and
  matching model unchanged.
- **Shooting DNA V1 [121] (owner-approved Dec 14):** a summary beside the Shot Profiles court (above it on phones):
  one headline and 2-4 observations from the located shots: shot mix by distance (within 10 ft / mid-range 10 ft to
  the 3-point line / threes), unusual tendencies at the 90th/10th percentile of the same season's 300+ shot players,
  where his field-goal points come from (free throws excluded), corner share of threes (50+ threes, only when
  unusual), and one positive accuracy note at 75+ zone attempts and 2.5+ standard errors over the league zone rate
  (30+ ft threes excluded). No summary under 100 located shots; no comparisons under 300 or past a 2% location gap.
  Benchmarks: `public/data/shooting_dna/<season>.json` from `scripts/build_shooting_dna_benchmarks.py`. Court, zones,
  tooltip, matching, similarity and archetypes unchanged. Deferred: career evolution, shooting-style matching,
  long-range comparisons.
- **DNA Daily layout pass [123] (owner, Dec 14):** featured performances as one compact section of equal cards (3, 2 or 1
  across; stacked on phones): portrait and team colours, surname, stat line, a one-line takeaway from the rule's own
  numbers, the closest historical season (honest weak-match wording), Game DNA / His season / Career links and a "Why
  featured" disclosure; the chart and alternative matches stay in His season and Game DNA; a Provisional chip plus the
  Standouts-style note on unfinished nights. Standouts and Trending side by side from xl; matchups up to 3 columns; the
  large historical previews on DNA Daily replaced by a compact "30 seasons" band with tool links and career links for
  tonight's featured players (the historical home page keeps HistoricalShowcases). Rules, data and links unchanged.
- **DNA Daily refinement [124] (owner, Dec 14):** featured cards use full names, Game DNA as the primary button beside the
  historical match, and Season / Career / "Why featured?" as secondary links (phone cards 216-227 px at 390 px wide);
  Standouts rank 10 and show 5 with "Show 5 more"; Standouts take the full width when Trending has no rows; the
  "30 seasons" band gets a "Go deeper" lead, career chips for tonight's featured players and icon tiles (compact on
  phones). Phone portraits keep the approved rule: no logo behind the portrait under 640 px (team badge beside the team line).
- **DNA Daily layout [123-125]: approved by the owner (Dec 14), pending his physical-iPhone check.** Its layout parts were
  superseded by [127] on Dec 15; its wording and accessibility changes stay.
- **Final pre-release consistency pass [126] (owner, Dec 14):** natural featured wording, rule-B takeaways state both
  qualifying parts, one match line form ("Very close match · 99th percentile"; weak: "Closest historical season" /
  "Not a close match · 74th percentile"), archive ranges read from `public/data/meta.json` and labelled completed
  seasons, methodology three-point claim corrected (about doubled, not tripled), one name per concept. No features,
  calculations or layouts changed.
- **DNA Daily restored [127] (owner, Dec 15) — supersedes the layout parts of [123] and [124]:** the owner's approved
  visual foundation is the Dec 14 9:35 PM recording (commit `f1a81f4`). Restored: section order (featured, Trending
  rows, Standouts, matchups, full "30 Seasons of Player DNA" previews), the editorial lead story and horizontal Trending
  cards; the compact card grid, Standouts/Trending columns and the "30 seasons" band are removed. Featured performances
  are one lead-plus-two spread: the strongest is the full lead story (chart beside it from xl, full historical
  comparison); the others are smaller versions (portrait stage, "<surname> scores N", chart, closest season with
  portrait) side by side from 1024 px, one per row with 2 stories, collapsed chart on phones. No rank badges. Kept
  from [123]-[125]: plain takeaways, Game Score in "Why featured?", provisional chip and note, weak-match wording, This
  season / Career links, Standouts 10 ranked with 5 shown, season ranges from config. Going forward: no adding,
  removing or substantially redesigning sections without the owner's explicit request.
- **DNA Daily cohesion pass [128] (owner, Dec 15, on top of [127]; no sections, charts or previews added or removed):**
  each story reads headline, byline (full name and result), stat line, takeaway, then one action group: Game DNA (the
  one orange button), This season and Career as quiet buttons of the same height, "Why featured?" as a chevron
  disclosure. Supporting stories line up row by row (subgrid). The lead's historical comparison is one piece without
  inner boxes (portrait, name, season, match-strength badge; In common and Biggest difference side by side with
  coloured rules; next closest as a plain list); supporting stories use the same layout at a smaller scale with the
  one-line match form. Standouts use the full width; sections are spaced evenly.
- **Featured lines left out of Standouts [129] (owner, Dec 15; replaces "featured players stay eligible", Dec 14):**
  DNA Daily passes its featured performances to `standoutPerformancesOn` as `exclude`; the next-rarest qualifying lines
  fill the places. Excluded lines stay in the season pool, so counts, order and thresholds are unchanged, and the
  featured rule B still reads the full ranking.
- **DNA Daily visual refinement [129] (owner, Dec 15):** team-colour washes run past each story's lower edge and fade
  into its comparison, portraits fade out at the bottom (no hard cut), thinner separators; the lead uses the
  portrait-beside-headline layout on phones with its actions full width below; Standouts are one compact list at every
  width (portrait, name and matchup, stat line, one rarity line, closest historical season, whole row to Game DNA) with
  "Show more" and a "Show stat details" toggle for the full reason. Phone rule unchanged: no logo behind portraits
  under 640 px.
- **Historical match reveal [130] (owner, Dec 15; presentation only):** in the lead and supporting stories the closest
  season is a band in its own team colour with a larger portrait, a headline-size name, season and team, and the
  percentile badge attached at the right; labels "Played most like" or, past the quality bound, "Closest historical
  season" with a grey badge that says "Not a close match". Next closest stay a quiet list; Standouts rows add the
  matched player's small portrait. Game DNA's own comparison layout is unchanged.
- **Approved match design [131] (owner, Dec 15; supersedes the [130] layout):** the closest season spans the width as one
  card: team-colour band (portrait over the season's own logo, headline-size name, season and team), a broadcast-style
  percentile (large number, "percentile", strength pill; grey with "Not a close match" past the quality bound) and, on
  the lead, "#1 of N seasons"; In common / Biggest difference underneath. The next-closest sidebar is gone: the next
  closest are two smaller team-colour cards beneath (side by side on the lead from 768 px, stacked in supporting stories
  and on phones). Same treatment at a smaller scale in every supporting story. "Explore full comparison" stays a quiet
  button so Game DNA remains the one orange action.
- **Portrait blending and Shooting DNA discoverability [132] (owner, Dec 15; presentation only):** historical match
  portraits (main and next closest), the Compare preview (its frame's team wash dropped, the logo kept behind the head),
  Standouts, the Shot Profiles and Career Explorer previews no longer sit in boxes: cut-outs stand on their band or row and fade out (`.photo-blend`, `.photo-blend-sides`, `.photo-fade-bottom`),
  with the season's own logo behind the main and next-closest portraits. Shooting DNA lives on Shot Profiles
  (/shots, under the pickers; `#shooting-dna`); the homepage Shot Profiles preview shows its headline for the featured
  season with "Explore his full Shooting DNA", and Shot Profiles has a jump link under its title. Standouts read
  "Only N performances this season matched this line"; rarity figures are set in orange display type; Trending changes
  show "PPG".
- **Four presentation fixes [133] (owner, Dec 15):** (1) next-closest cards share fixed portrait, row height and
  percentile-column sizes; (2) historical and Standouts portraits ask for the large NBA file (size 160, over the 130 px
  cut-off), are cropped slightly tighter and fade only at the shoulders; (3) "Why featured?" is now "What made this
  special?": short figures (rarity count for rule B, "Top X%" from the same rounded percentile, "+N PTS" marked context
  only), with the exact Game Score, rules and sample under "How we rate performances"; (4) Shooting DNA has its own
  visual (`components/ShootingDnaVisual.tsx`) on Shot Profiles and in the homepage preview: the headline's figure set
  large, a shot-attempts bar from the same counts, "unusually high/low" on the bar's label, points from made field goals
  labelled as such, and "Explore full Shooting DNA" on the homepage.
- **iPhone review fixes [134] (owner, Dec 15 evening):** portrait tiers: large (featured, unchanged), medium (historical
  match and next closest: the NBA head-and-shoulders file at its own 1040x760 shape, no zoom, last strip faded, season
  logo behind) and small (Standouts: square head-and-shoulders crop from the small file, like Trending, no box). The
  Dec 15 zoom-and-shoulder-fade treatment is removed. Shooting DNA lays out each insight type (accuracy: his rate and
  the league's on one scale; share: the figure with its caption) with upright tabular figures, no figure repeated in
  its sentence, and a rounding note when the shares don't add to 100 (`summary.lead`, `figure`/`caption`: display data,
  same values). Shot Profiles on phones: player card, Shooting DNA, court. Match bands keep portrait, name and
  percentile on one line from 360 px. Standouts: card rows on phones with an integrated match band; "Not enough data
  for a historical match." with the 20-minute / 8-shot requirement in the stat details. Takeaway reads "earned a higher
  overall rating"; supporting stories' buttons share one line.
- **Provisional Standouts [113]:** "Standouts so far" with "X of Y games final" while any game is unfinished; the normal
  title once the night is complete. Ranking unchanged.

- **2026-27 across the historical tools, Phase A [135] (owner-approved direction Dec 15; preview only, live flag):**
  an active player with a verified current-season link gets "2026-27 so far" in Shot Profiles (every located shot on the
  existing court, zones, deep-three line, filters, tooltips and coverage notice; Shooting DNA V1 on the season so far,
  its benchmark and league rates rebuilt from the season's located shots by `lib/live/seasonShooting.ts`, verified to
  reproduce the published 2025-26 benchmark exactly) and in Career Explorer (a dashed in-progress bar; per-game box
  score, change from his latest completed season per game only, true shooting, data-through date; no Playing Style,
  archetype or Player Map until the 265-player gate, which is unchanged). Player Evolution keeps its default window and
  adds "Whole season" plus links to the season's Shot Profile; DNA Daily, Player Evolution and current Compare open
  Career on 2026-27; the view strip keeps 2026-27 for Career and the Shot Chart. New route `/api/live/season/[playerId]`.
  Rookies without a COURT DNA history stay on Player Evolution. Shooting similarity is not part of this phase.
- **Season Shooting DNA, Phase C [136] (owner-approved Dec 15; preview only; awaiting review):** Shot Profiles shows a
  concise Shot Patterns reveal under the player card (closest historical season with portrait, logo, team colours and
  shooting percentile, or "No close shooting-pattern match" with what made the season unusual), the unchanged court, then
  Shooting DNA with three tabs: Shot Patterns (side-by-side courts, optional heat map, why they match, where they differ,
  volume, zone shares, accuracy separately, three closest), Shooting Identity (new facts plus the V1 summary) and Shooting
  Evolution (nine measures, every season). Frozen Phase B method, provisional bands unchanged, matches only for qualified
  seasons with 300+ located shots. Career Explorer links each season to its Shooting DNA and Evolution. Game DNA adds
  "Shooting: tonight vs his season" (own season only, before-the-game baseline by default, calibrated) under the unchanged
  match. Homepage Shot Profiles preview: Thompson 2015-16 -> Hield 2018-19. Not built: Across Eras, assisted shares in the
  match, 2026-27 historical matching, historical names for single games. Method and validation: `docs/shooting-dna-phase-c.md`.
## Implemented, awaiting owner's final visual approval (Phase 3 Task 2, Dec 12-14)
- **Background logos about 45% [110]** (replaces ~85% from #43); small cards keep badges; phones unchanged.
- **Historical team logos: complete (owner accepted Dec 14) [111, 112].** Every season since 1996-97 shows that
  franchise's logo for the season (71 eras, 66 files, SportsLogos.net, credited on /credits); four eras use legible
  badge/backdrop versions of the same era's artwork. Accepted limitation: the 2016-22 Jazz note's outline is faint in
  14px desktop badges (the team stays identifiable). No further logo or portrait changes without a demonstrated defect.

## Implemented, awaiting owner review (desktop/mobile consistency audit, Dec 16) [139]
- Approved: audit findings 1-8, minor 10-16, larger courts extended to Shot Patterns and Game Shooting DNA, and the
  connected Shooting DNA mobile face-off. Finding 9 kept as is (phones show the historical match before the chart).
- Shooting DNA preview: one takeaway per preset (owner's wording), band in small type, no subtitle or ring caption;
  three compact columns from `matchColumns` (same numbers as `matchStory`); "Non-corner threes*" = the site's
  above-the-break zone with its footnote; phones: both portraits in one team-coloured graphic with the ring over the
  seam and high-contrast names (desktop face-off unchanged).
- Courts: max-w-5xl on desktop; phones edge to edge, side by side, tap to enlarge (`CourtZoom`).
- Compare Players phones (approved Dec 16 evening) [140]: the same connected face-off on the homepage preview and the
  Compare page: ring over the seam, team colour top to bottom, white names, season/team/archetype under each, a band
  row beneath ("Both X" only when archetypes match; orange only for very similar/similar). Desktop unchanged
  (computed geometry identical; Compare page pixel-identical at 1440).
- Final polish [140]: Shooting DNA desktop names lifted toward white; photo note in an "About the photos" disclosure;
  tighter 320 px rows; Trending lines may wrap in the 1280 px grid; Evolution axis gutter on phones.
- Outstanding: live-preview portrait verification on real devices (see the report).

## Implemented, awaiting owner review (Dec 17 brief, Phase 1) [141]
- Career Explorer: season dropdown beside the arrows; Season-by-season rows pick the season (and bring the chart into
  view); bars, values, year labels and whole columns already were one button each. All methods stay in step; view links
  carry the selected season (a box-score-only season uses the latest analytics season before it).
- Game DNA links with ?player= open at the top (the box-score row is still marked); only `#box-score` scrolls to it.
- Player Evolution: each chart states its games above it; the shot chart says whether it uses the same games as the
  performance chart; the selection follows the latest game until the visitor picks one; larger dots and a shaded column.
- Shooting DNA wording: "most of their shots" only for a majority; a small largest gap is named, matching the homepage.
- Current-season Compare: Career and Shot Chart links open 2026-27.
- Research (Phase 3) and proposals (Phase 2) delivered for review; nothing from them is implemented
  (`docs/shooting-dna-dec17-research.md`).

## Implemented, awaiting owner review (Dec 21 brief, stage 1: wording) [142]
- Principle added to `CLAUDE.md`: "Advanced analytics behind the scenes. Simple basketball language on the screen. An
  effortless experience for everyone." (three audiences, three-second test, Discovery / Evidence / Methodology).
- Playing Style: no "Above/Near/Below middle" pills; top/bottom 25% bands kept; key says "50th = the middle of the group."
- Homepage Compare preview: "50 is the middle player." (was "50 is average"; matches the Compare page).
- Featured: "Compared with his usual scoring:"; Player Evolution line: "N-game average ending at each game"; Shot
  Patterns: visible "compares where players shoot and how often they shoot. It doesn't measure how well they shoot."
- Owner decision recorded (Dec 21 brief): custom two-player shooting comparisons are descriptive only; no percentile for
  arbitrary pairs. The 500-shot season-to-date shortlist stays unimplemented until validated and approved.
- Larger layout proposals from the Dec 21 audit await approval (see the stage-1 report).

## Implemented, awaiting owner review (Dec 28: stage 2) [143]
- Approved by the owner Dec 28 and built: navigation (Player Map Career keeps the season; Game Shooting DNA opens the
  linked player and links to his season, Shot Profile and Career), shot-zone names (identical zones only), discovery-first
  Playing Style ("Stands out" line), What made this special (visible reason tag), Game Shooting DNA (biggest supported
  change first), Shooting Identity (league gap as makes per 100), Shooting DNA "Find similar players" / "Compare any two"
  (descriptive only), Player Evolution game log without the duplicate column.
- Dec 28 refinements [144], approved and built: homepage spacing, section hairlines, story separation band, consistent
  headers, "Why they match / Where they differ / Also close", a compact non-sticky jump bar (no "Story 1 of 2" labels;
  lead-plus-two, lead chart, reveals and the five previews unchanged); Shooting DNA lighter copy, pair portraits and
  discovery first; Playing Style emphasis inside the bars; one name + explanation for above-the-break threes; featured
  "Top X%" from his rank; zone bar scales that hold every share; "A player who…" for all-position archetypes.
- Dec 28 discovery-first mobile refinement [145], plan approved by the owner and built: featured portrait fade and one
  reveal (percentile and rank explained in "How the match works"), concise incomplete-night status; phone-only Trending
  rows linking to Player Evolution (desktop unchanged); Standouts counts with orange "Only" only under the existing 0.1%
  rarity rule; Shot Chart | Shooting DNA views of one selection (deep links, refresh, Back, ?vs and season kept),
  homepage face-off as the Shooting DNA layout for both Find similar (percentile) and Compare any two (no score),
  evidence rows, "Full shot breakdown" / "Shooting accuracy" disclosures; Career Explorer "How his game changed" lead
  from existing calculations only (shot-selection change, else largest style-rank change, else best scoring season),
  style ranks in a disclosure. No engine, threshold, ranking or classification changed.
- Dec 28 final visual and statistical refinement [146], plan approved by the owner: Shooting DNA on one shared width
  (percentile explained under the face-off, evidence as three cards from tablets up, rows on phones, courts centred at a
  capped width, alternatives as DNA Daily match cards); no close match leads with "A shooting pattern of his own" (his card
  and the existing Shooting Identity facts, nearest seasons quieter "for reference only", comparison one tap away);
  Shooting Identity discovery card first. **Approved rule:** when one shot-area share is unusually high and another
  unusually low (both already at the 90th/10th percentile), the high one leads. Career Explorer rank changes worded as
  ranks with a measure label (tendency / relative rank / actual statistic), full-width card; Standouts "recorded at
  least"; featured arrow desktop-only. Same calculations, thresholds and engines.
- Dec 29 final polish [147], owner-approved: **Shooting Identity ordering rule** — an untied, high-end season leader among
  the season's 300+ shot players (existing ranks; deep threes excluded) leads the tab ("He led the season in shot volume",
  Harden 24.0), outranking the shot-mix and accuracy notes, which stay as supporting evidence (234 of 7,499 seasons).
  Count-aware fact grids (three across on wide screens; odd last card full width on phones); no-close-match headline
  states (standouts / clearest tendencies / "No close historical match" with no rarity claim); phones show the closest
  reference season, the comparison, then "Other reference seasons"; small nonzero shares keep a decimal (Shaq 0.1%);
  court captions wrap; percentile line states the calibration ("closer than N% of players are to their own next season").
- Dec 29 pre-merge fixes [148]: one nonzero percentage rule across shot views; heat-map legend corrected (brighter =
  more shots); Career notes current-season fallbacks and view pills name the season they open; featured "best of the
  night" said once; Build a Five counts named exactly. Display only.
- **Historical team logos, owner decision (Dec 29):** kept with SportsLogos.net attribution and the non-affiliation
  disclaimer (independent, noncommercial portfolio project; logos only identify teams); `HISTORICAL_LOGOS=off` disables
  them without a code change. Permissions remain unresolved and documented (`docs/deployment.md`, launch concern 3).
- **Owner acceptance of documented risks (Dec 29, 2026, 14:00 PT), verbatim:** "COURT DNA is an independent,
  noncommercial basketball analytics and portfolio project. I accept the documented risks associated with third-party
  data, historical logos, and other identified permissions issues. Retain all existing features, designs, and assets.
  Maintain proper attribution, source credits, and non-affiliation disclaimers. Document my acceptance and proceed with
  the merge once all technical release checks pass." Covers: shot-location redistribution (shot files and Shot Patterns),
  historical team logos, player photos and Basketball-Reference-derived cutouts, and current-season data terms
  (`docs/live-data.md#rights`). The underlying permissions are accepted risks, not granted licences; attribution
  (/credits), source credits and the footer's non-affiliation disclaimer stay. Switches: `HISTORICAL_LOGOS=off`,
  `LIVE_DATA_PROVIDER=off`.
- Not changed, research pending: positional grouping (PF → Big) and its effect on Big-only archetypes (LeBron 2012-13,
  2013-14, 2017-18 and Banchero as Interior Scorer, etc.).

## Approved and released (Dec 29: DNA Daily featured feed for the portfolio)
- Owner chose a small COURT DNA feed (Dec 29) so harjotsandhu.com can draw its COURT DNA thumbnail from real data.
  `GET /api/daily/featured` (lib/live/featuredFeed.ts): read-only JSON of DNA Daily's lead featured performance from the
  latest COMPLETED night (every competitive game final with its box score; provisional nights are skipped). Reuses
  `featuredPerformances` (first card), `featuredReasonTag`, the Game DNA match exactly as DNA Daily shows it, and the
  shared headshot ranking (studio cut-outs only, else no portrait). Nothing is recomputed or re-ranked; no UI changes.
  Regenerated at most every 15 minutes; a failed regeneration keeps the last good feed. Tests: tests/featuredFeed.test.ts.
- Owner approved Dec 29; merged as PR #3 and released. Production feed verified the same evening (Dec 28 lead story).
- Dec 29, approved and released (PR #4): `playedLike` gains `id`, `colors` (that season's team) and a season-appropriate
  portrait (`pickPortrait`: a cut-out of that season's team, then a masked photo of that team with `portraitMask`,
  `portraitFace`, `portraitAspect`, then any studio cut-out, else null); `playedLikeNote` carries DNA Daily's own
  no-match wording (`playedLikeUnavailable`). Additive; existing fields and version unchanged.

## Implemented, awaiting owner review (Dec 29: DNA Daily calendar)
- The edition date opens a date picker (components/live/DateCalendar.tsx); Previous / Today / Next unchanged. Day, month
  and year views; a popover on wider screens, a bottom sheet with 44px targets on phones (one-handed).
- Range from the data source, not hard-coded (lib/live/calendarRange.ts): the seasons all six DNA Daily tables cover
  (metadata), then the first and last competitive games on those schedules (currently Nov 1, 1996 to the last scheduled
  date). Outside it, dates are disabled.
- Day marks from the same season data as the pages (lib/live/calendar.ts): results / still coming in (today, yesterday) /
  upcoming / results unavailable (an earlier game day without published results); no mark = no games.
  `GET /api/daily/calendar/[season]`, cached 15 minutes like the other live routes. Tests: tests/dailyCalendar.test.ts.
- Owner preview review (Dec 29): approved. Previous / Today / Next stay on one row down to ~240px (the portfolio embed on
  a 320px phone renders at ~256px): `[data-date-links]` padding below 300px in globals.css; the date shrinks to 22px
  there so it stays on one line beside its icon. Settled nights (before yesterday) name source gaps instead of "yet":
  "Box score incomplete in the source data" (Played like) and "Final: box score unavailable" (game page).

## Approved and released (Dec 30 evening: no close historical match and rarity tiers) [164]
Rarity research approved; two tiers only ("fewer than 1 in 20", "fewer than 1 in 100"), described as test-sample findings.
Performance quality, historical similarity and playing-profile rarity are kept separate. Model and thresholds unchanged.

## Approved and released (Dec 30: credibility overhaul)
Owner approved the overhaul on Dec 30 (16:12) with final adjustments [157-161]: Game DNA fair 75-84 / loosely similar
52-74, alternatives only for genuine near-ties, "Why this match?" collapsed; DNA Daily rare-skill route [158] and "Top
box-score performance"; Player Map option C shading [159]; Build a Five simulator labelled a hypothetical estimate [160];
Player DNA limitations documented [161]. Shooting DNA unchanged. Final review (Dec 30, 16:54) [162]: percentile wording names
2025-26 as the reference, equal displayed percentiles explained, phone season/team row, map distances approximate,
simulation limits stated; owner authorized release once verified.
- **Game DNA gsr-8 [151]** (`feature/game-dna-gsr8`): own-season scale, soft compression beyond 2.5 SD, refit noise and
  percentiles, all past matches recalculated (cache key), strength bands 95 / 85 / 52 (fair floor = quality bound),
  "Why this match?" on Game DNA (open) and DNA Daily's featured story (collapsed). Standouts rows still open Game DNA for
  the full explanation (a disclosure can't sit inside a row that is a link).
- **Career Explorer [152]** (`feature/credibility-fixes`): sustained changes only, qualified seasons, pre-1997 and
  active-player wording.
- **Build a Five [153]**: descriptive lead (most/least), balance observation; no warning; simulator unchanged.
- **Data integrity [154]**: no missing value becomes zero; identity bridge completed from the verified crosswalk.
- **Methodology & Validation page [156]** (`feature/methodology-validation`, on top of the three branches above).
- **DNA Daily rare-skill route [158]** (`feature/daily-rare-route`) and **Player Map shading [159]** (`feature/player-map-shading`).
  The prototype branch `prototype/player-map-alternatives` is not for release.
- **Player DNA [155]** (`feature/player-dna-v2`): equal feature weights (held-out winner among explainable methods);
  Style Match cap, features and formula unchanged; "Very similar" anchored on a player's own most consistent seasons.
  Archetypes, traits and Playing Style bars unaffected (they don't use these weights).

## Rejected (do not reintroduce)
- Statistical tables (his / avg. / rank) permanently expanded in the default view (Dec 10).
- Navigation tabs wrapping onto two rows on mobile (Dec 10).
- Standalone intensity wording without data ("a lot", "almost anyone", "one of the biggest") (Dec 10).
- "50 · middle" as the primary Playing Style benchmark (Dec 10).
- Listing weak or ordinary components as evidence because the combined rating is high (Gobert's steal rate, Dec 10).

## Known issues / open questions
- **Addressed for display (Dec 14, [116]): classification/explanation mismatch (Tobias Harris 2025-26, now shown as Scoring Big) [105].** The
  card is mathematically accurate ("scores about as much per possession as the average eligible player", 23.2 vs 22.5)
  but doesn't establish why the role is about interior scoring. Owner, Dec 11: no change to classifications,
  calculations, wording or UI for now; investigate in the pre-release audit.
- **Raw archetype data keeps the original fallback label (Dec 14, [116]; by design):** the 646 fallback seasons are
  still stored as "Interior Scorer" in the data files; the UI shows "Scoring Big" through `displayArchetype()`
  (`lib/archetypeRules.ts`, with `lib/scoringBigSeasons.json` for views without traits). Anything that reads the raw
  data directly (exports, scripts, the Player Map URL filter `archetype=Interior Scorer`, which now matches strict
  seasons only) sees the original label.
- **Per-game fallback for card evidence (Gobert) awaits a decision:** it can conflict with the earlier instruction not
  to substitute per-game numbers for rate-based measures. Removing it is a one-line change.
- Physical-iPhone verification is outstanding for the items awaiting review.
- Historical player photos can show a jersey from another season or team (source-photo limitation, documented in
  `docs/photo-system.md` and under matchup portraits); no automatic replacements.

## Required before release: independent pre-release audit (completed Dec 14: corrections [116, 117] approved and implemented; other findings deferred)
Carried out independently of the work being reviewed. Required investigation:
- **Interior Scorer support [105]:** is the classification supported by interior-scoring measurements? Tobias Harris
  2025-26 meets only the fallback rule (Big, Scoring rating 55th+; his is 55.4), which has no Rim Pressure condition. His
  interior measures sit below the eligible-player average: shots within 3 feet 16% (average 25%, T-259th of 377),
  free-throw attempts per 10 shots 2.4 (average 2.6, 190th); Rim Pressure rating 37.7.
- **Similar mismatches across other player-seasons:** at minimum the 646 seasons (602 eligible) classified by that
  fallback rule, and any other season whose archetype name implies a skill its measurements don't support.
- **Standout ranking: rarity vs overall quality (owner, Dec 14; recorded, not changed):** rarity counts only categories
  that reach 10 (PTS/REB/AST) or 5 (STL/BLK), so near-misses (Wembanyama's 8 assists, 3 steals, 3 blocks) don't count,
  and single-category defensive lines can outrank big scoring games (Dec 13: 9 points and 5 blocks ranked 5th, a
  36-point game 10th). Question: should the ranking balance statistical rarity against overall performance?
- Outcome to bring to the owner: findings and options only. Changes to classifications or rules need his decision.

## Planned / future (not started; needs authorization)
- Phase 3 tasks after Task 2 (none defined in these records yet).
- **Shot-aware Game DNA, deferred (owner, Dec 11):** current matching model, cutoff, calibration and rankings kept.
  Safeguarded half-weight retained as a possible future improvement, not an approved replacement (both experimental
  models failed two original safety criteria). Also kept as an idea: explaining a match with the game's actual shot
  locations without changing the rankings. Research record: `docs/daily-dna-match.md`, "Shot-location research".
- **Deferred P2 findings, both independent audits (pre-release audit and connected-experience audit, Dec 14;
  consolidated by the owner Dec 14; recorded, not implemented, need authorization):**
  - Compare → Player Map: contextual links that open the Map on the compared player and season.
  - Build a Five: exact-season player links from results, and restoring the simulation result when returning.
  - Career → Shot Chart: contextual navigation from Career insights to that season's Shot Chart.
  - Direct date navigation for older games (scores).
  - Standouts: duplicate accessibility announcements.
  - "Why he fits" linking directly to the archetype card.
  - Optional: a visible rarity explanation in Standouts.
  - Optional: a per-game evidence caption on archetype cards.
- Fan-first audit items, recorded only (ISSUES.md, Dec 10):
  - Compare's paired bars still say "50 · middle";
  - Player Map wording;
  - averages for current-season pages;
  - DNA Daily / Game DNA badges;
  - Build a Five score explanations.
