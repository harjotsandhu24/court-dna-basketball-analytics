# Current-season data (COURT DNA 2.0)

DNA Daily (`/`, `/daily/[date]`), Game DNA (`/game/[gameId]`), Player Evolution
(`/players/[playerKey]/current`) and current-season Compare (`/compare/current`) read
current-season NBA data. The historical tools (1996-97 to 2025-26) are unchanged and never
depend on it.

## Source decision

**Technically chosen: [llimllib/nba_data](https://github.com/llimllib/nba_data).** It's free,
needs no key, and is accurate against independent data (below). **Its public use isn't cleared**
(see Rights), so production defaults to off. Technically no paid API is needed. Legally, a paid
licensed feed (or NBA consent) may be the only way to publish current-season data.

Evidence was gathered on 2026-11-28 (Pacific). Commit `1b05746` of the source repository was
read in full where relevant (README, `docs/DATA_DICTIONARY.md`, `pipeline/stats.py`,
`.github/workflows/update.yml`). The files themselves were read in a browser with hyparquet,
because this build environment's network can't reach the data host. The deployed site does
reach it.

| | llimllib/nba_data | nba_api | SportsDataverse (hoopR data) | ESPN unofficial endpoints | BALLDONTLIE |
|---|---|---|---|---|---|
| API key | None | None | None | None | Required |
| Cost | $0 | $0 | $0 | $0 | Free tier; player stats $9.99/mo; shot charts $39.99/mo |
| 2026-27 season | Yes: 349 games, 8,279 player lines by Nov 28; schedule shows tonight's in-progress games | Upstream is stats.nba.com | Yes: `player_box_2027.parquet` updated 2026-11-28 12:22 UTC | Yes | Yes (docs) |
| Player game stats | Yes (traditional + advanced, usage, possessions) | Yes | Yes (ESPN box) | Yes | Paid tier |
| Team game stats | Yes, with play-by-play–counted possessions | Yes | Yes | Yes | Paid tier |
| Shot coordinates | Yes: play-by-play `x`/`y` (NBA xLegacy/yLegacy) | Yes | ESPN coordinates (different frame) | ESPN coordinates | Paid ($39.99), postgame |
| Freshness | Every 30 min, 19:05–11:35 UTC, plus full runs at 12:43 and 16:43 UTC | Live | Daily | Live | Documented "best effort" |
| Automation without scraping | Plain HTTPS GETs of published parquet files | stats.nba.com refuses cloud IPs: the llimllib workflow routes through a Tailscale exit node ("nba.com doesn't let me use a github actions IP"), and COURT DNA's own build saw `403 Forbidden` | GitHub release assets | Undocumented endpoints | Documented API |
| Maintained | Last commit 2026-11-28 | Yes (library) | Daily release updates | Unknown | Commercial |
| IDs | NBA ids; maintained bbref→NBA id map | NBA ids | ESPN ids | ESPN ids | Own ids |
| License / terms | **No license file.** Numbers originate at stats.nba.com, whose terms apply | MIT code; NBA terms for data | MIT (hoopR); data is ESPN's | No published reuse terms | Terms §§6, 11 permit display with limits |
| Recovery if it disappears | Adapter boundary (`lib/live/sources/`); last good pages stay; SportsDataverse is the fallback candidate | n/a | n/a | n/a | Paid fallback |

### Reconciled against independent data

- **Box scores vs Basketball-Reference.** For 2025-26 regular-season games, all 391 single-team
  players in COURT DNA's Basketball-Reference season file matched this source's games played
  exactly, and points per game matched within rounding (0.05). Players were mapped through the
  source's id table; all 450 records in the file mapped.
- **Shot locations vs the historical shot files.** For six 2025-26 player-seasons (Dončić,
  James, Curry, Wembanyama, Gilgeous-Alexander, Jokić), 6,708 of 6,708 play-by-play shots matched
  COURT DNA's existing shot files as an exact multiset on (x, y, made, shot value). With x
  mirrored, only 2–13% matched. So current shots use the same frame and orientation, and the
  same zone rule; deep threes are three-point attempts with x² + y² ≥ 90,000 (tenths of a foot),
  i.e. 30 ft.
- **Player points vs team points**, 2026-27 through Nov 28: 0 mismatches across 698 team games.
  The app re-checks this on every refresh.
- A live check on the preview plotted 136 of 136 field-goal attempts for one player's last 10
  games, matching his box scores.

### Located vs box-score attempts, 2026-27 (audited Dec 15 on games through Dec 13)

369 regular-season games; 64,668 located attempts against 64,667 in the box scores. 7 player-games in 5 games differ by
one attempt each:

| Game | Date | Team | Play-by-play vs box | What happened |
| --- | --- | --- | --- | --- |
| 0022600038 | Nov 13 | MEM | Small −1, Grant +1 | One shot credited to a teammate; team totals equal |
| 0022600121 | Oct 26 | BOS | Garza −1, Scheierman +1 | One shot credited to a teammate; team totals equal |
| 0022600091 | Oct 21 | DAL | Marshall −1 (team 79 vs 80) | One attempt missing from the play-by-play |
| 0022600109 | Oct 24 | DAL | Clayton Jr. +1 (team 88 vs 87) | One attempt in the play-by-play the box score doesn't count |
| 0022600200 | Nov 8 | BOS | Tatum +1 (team 95 vs 94) | Same |

Every attempt has coordinates (none unlocated). Pages show recorded shots as they are, labelled "Recorded shots differ
from the season totals" when a player's season is affected (e.g. Tatum: 460 recorded, 459 in the box score); nothing is
moved, removed or adjusted.

### Rights (unresolved: blocks public release)

Reviewed 2026-11-28. This is not legal advice; it's a reading of the published terms, and the
owner should get permission or advice before publishing.

**The upstream terms.** The numbers originate at stats.nba.com and are governed by the
[NBA.com Terms of Use](https://www.nba.com/termsofuse) (last updated July 13, 2026):

- §1 treats statistics and updated scores as "Basketball Content". It allows downloads only to a
  single computer for personal, noncommercial use, and prohibits using the materials for public
  or commercial purposes on another website.
- §9 ("NBA Statistics") allows use of NBA statistics only for legitimate news reporting or
  private, non-commercial purposes, with prominent attribution to NBA.com.
- §9 also says the statistics may not be used, without the Operator's express prior consent, in
  anything that presents a live, near-live or archived play-by-play account or depiction of a
  game, or that features a database of comprehensive, regularly updated statistics.
- NBA.com's stats FAQ says its stats aren't available for download for academic or personal use.

**The intermediary.** llimllib/nba_data has no license file, so its code and compiled files
carry no granted license. Its derived columns (e.g. play-by-play–counted possessions) are its
own work. Attribution alone doesn't amount to permission from either party.

**What COURT DNA 2.0 shows, against those terms:**

| Feature | Fields | Concern |
|---|---|---|
| DNA Daily scoreboard, schedule | Scores, statuses, tip-off times, arenas | §1 "updated scores"; the whole season is published as it updates |
| Game DNA box scores | Every player's MIN, PTS, REB, AST, FG/3P/FT, TOV, STL, BLK, +/−; team splits; source-counted possessions | §9 "database of comprehensive, regularly updated statistics" |
| Player Evolution, trends, standouts, current Compare | Per-game logs and windows computed from them | Same: a regularly updated per-player database |
| Quarter scores | Derived from the play-by-play running score | §9 archived play-by-play depiction |
| Current-season shot charts | Each shot's location and make/miss from the play-by-play | §9 play-by-play depiction, at shot level |
| Featured story, "PTS vs avg", rates | Computed by COURT DNA from the above | Derived, but from the same restricted source |

**Conclusion.** Taken as a whole, the current-season features fit the kind of use the NBA terms
reserve for its express prior consent: a public site, a comprehensive regularly updated database,
and play-by-play depictions. Non-commercial status doesn't resolve it, since §9 limits use to news
reporting or private, non-commercial purposes. A public site isn't private, and the database and
play-by-play clauses apply regardless. Whether those terms bind a site that never accepted them
directly, and how far factual statistics are protectable, are legal questions this review doesn't
answer.

**What the branch does about it:**

- **Production defaults to OFF.** Unless `LIVE_DATA_PROVIDER` is set explicitly in the production
  environment, the homepage shows the historical home, every current-season route returns 404,
  the shots API is closed, and nav and footer drop the live links. Merging can't publish live data
  by accident.
- **The preview is behind Vercel Authentication.** An unauthenticated check from Google's
  PageSpeed servers was redirected to `vercel.com/login`, so only signed-in project members see
  it. It's still a deployment of restricted data, so keep it private and don't share its link
  publicly, or set `LIVE_DATA_PROVIDER=off` for the Preview environment too.
- No data download, no API of source rows, no betting, fantasy or sponsorship use.

**Paths that would resolve it (all need the owner's decision):** written consent from the NBA
(NBA.com's operator); a licensed feed whose agreement covers public display of box scores and
shot data (BALLDONTLIE's terms §§6 and 11 permit display with limits, for $9.99–$39.99/month; or
Sportradar, quote-based); or narrowing the public scope to what counsel approves.

**The same question applies to the existing historical shot charts.** The 1996-97 to 2025-26
shot locations come from a mirror of stats.nba.com shot-chart data (see `docs/data.md`, which
already lists their redistribution rights as unresolved). That predates this branch and is
unchanged by it, but the same §9 reading applies.

## Historical Style Match for current players

Computed from the same source with the original model. Formulas, validation against Basketball-Reference, the
cohort gate, snapshots and refresh behavior: `docs/style-match-current.md`. It shares the rights status above and is
off in production with the rest of the current-season features.

## Architecture

```
basketball-data.billmill.org (parquet, refreshed by the source overnight)
  └─ lib/live/sources/llimllib.ts   server-only: fetch with deadline, bounded retries, Retry-After on 429
      └─ lib/live/normalize.ts      required-column checks, typed rows (ids as strings, null never 0)
          └─ lib/live/assemble.ts   dedupe, player/team reconciliation, freshness, capabilities
              └─ lib/live/derive.ts records, form, standouts, featured story, trends, windows (pure)
                  └─ pages (ISR, revalidate 900 s) and /api/live/shots (ISR)
```

- **No database, no scheduler, no paid infrastructure.** The source publishes small files
  (schedule 18 KB, team logs 60 KB, player logs 527 KB as of Nov 28; play-by-play 3.1 MB, read by
  range requests). Each live page is statically regenerated at most every 15 minutes.
- **Shared last-good files.** Whole-file reads go through Next.js's Data Cache, which on Vercel is
  shared across server instances. If the source fails (unreachable, 5xx, rate-limited), the last
  file that downloaded completely is read back explicitly. Next.js doesn't do that on its own; it
  returns the failed response. Pages show "The latest update failed; this is the last verified
  data". Tested across a server restart: `docs/qa/court-dna-2/fallback.md`.
- **Last good snapshot.** Each server instance also keeps its last validated season. If a refresh fails
  (source down, schema change, invalid file), it keeps serving that season for up to 6 hours. The
  freshness note still shows when it was actually checked, plus a "latest refresh failed" warning.
  With nothing validated to fall back on, the page shows an explicit "temporarily unavailable"
  state, never an error page or blanks. That state is regenerated like any page, so it's replaced
  within 15 minutes of the source recovering. A source outage during `next build` renders the
  same state instead of failing the deploy.
- **Corrections.** The source refetches the whole current season on every run, so NBA stat
  corrections reach COURT DNA on the next regeneration. Derived numbers (records, windows,
  trends) are recomputed from scratch each time, so a corrected game updates everything that
  depends on it. There's no local revision history; the source keeps its raw responses.
- **Historical data is untouched.** Nothing under `public/data/`, `analysis/` or the parity
  fixtures changed (SHA-256 manifests in `docs/qa/court-dna-2/`).

## Capability gates

| Capability | Turns on when | Off state |
|---|---|---|
| Schedule, scores, Daily | Source reachable and valid | "Scores are temporarily unavailable", historical tools still linked |
| Box scores, Game DNA, Player Evolution, standouts, trends | Player game logs present | Same |
| Quarter scores | Play-by-play present **and** periods add up to the final | Section omitted |
| Current-season shot charts | `LIVE_SHOTS` not `off` and play-by-play present | Section omitted; coverage shown when partial |
| Injury reports | Not shipped (available at the source; needs a separate review) | Not shown |
| Historical Style Match for current players | **Off.** Needs all 12 historical inputs with Basketball-Reference definitions, cohort normalization and archive parity | "isn't computed" note |

Environment variables (no secrets; none required):

| Name | Default | Effect |
|---|---|---|
| `LIVE_DATA_PROVIDER` | **`off` in production**, `llimllib` in previews and locally | `llimllib` enables current-season pages; `off` (or anything else) disables them: historical homepage, live routes 404 |
| `LIVE_SHOTS` | `on` | `off` hides current-season shot charts |
| `LIVE_DATA_BASE_URL` | `https://basketball-data.billmill.org/nba` | Point at a mirror with the same layout |

## Rules shown on the site

See `/methodology#current-season`. The constants live in `lib/live/derive.ts` and
`lib/live/metrics.ts`, and the methodology section renders from them.

## Failure states

Missing data source, invalid payload, schema change, rate limiting, no games on a date, a date
beyond the published schedule, finished games without a box score ("box score pending"), player
tables that don't reconcile ("incomplete"), postponed and cancelled games, missing tip-off times
("TBD"), in-progress games ("In progress (time checked)", no clock), unmapped historical
identities, zero denominators ("—") and short windows ("Only 3 games available") each have their
own message. Freshness is shown as the last final-score date, when the source last published,
and when COURT DNA last checked; it's marked delayed after 36 hours without publication while
games were played.

## Rollback

- **Live data is already off in production by default.** To turn it on (only after the rights
  question is resolved): set `LIVE_DATA_PROVIDER=llimllib` for Production and redeploy. To turn it
  off again, remove the variable or set it to `off`, then redeploy.
- **Revert the app:** revert the merge commit. No migrations, database or stored state need
  undoing. Favorites live in each visitor's browser under `courtdna:favorites:v1` and are
  ignored by older code.
