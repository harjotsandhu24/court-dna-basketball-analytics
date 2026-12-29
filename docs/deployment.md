# Deployment guide

## COURT DNA 2.0 release (PR #1)

PR #1 merges `court-dna-2` into `main`. **Merging and the production deploy need the owner's
approval**; nothing here has been run against production.

### What production needs

- **No new infrastructure.** No database, scheduler, cron job, API key or paid plan. Current-season
  pages fetch a free public source server-side and regenerate at most every 15 minutes (ISR on
  Vercel Hobby). Historical pages are static JSON, as before.
- **Environment variables** (Vercel → Project → Settings → Environment Variables, per environment,
  then redeploy). All are optional; with none set, production serves the historical tools only.

| Variable | Default | Set it to |
|---|---|---|
| `LIVE_DATA_PROVIDER` | `off` in Production (`VERCEL_ENV=production`), `llimllib` in Preview and locally | `llimllib` in Production **only after** the owner accepts the data-usage terms ([`live-data.md#rights`](live-data.md#rights)). `off` turns current-season pages off anywhere. |
| `LIVE_SHOTS` | on | `off` hides current-season shot charts only. |
| `LIVE_DATA_BASE_URL` | `https://basketball-data.billmill.org/nba` | A mirror with the same layout, if the source moves. Ignored in Production, and ignored on Previews unless it is a public `https://` address, so the local synthetic QA source can never be served by a deployment (`tests/liveSourceUrl.test.ts`). |
| `STYLE_CACHE_SECONDS` | 21600 | Shorter only for testing refreshes. |
| `SITE_URL` | `https://courtdna.harjotsandhu.com` | The production domain, if different. |
| `STYLE_REPLAY` | unset | Never in production (ignored there). |
| `HISTORICAL_LOGOS` | on | `off` stops serving the stored historical team logos (`public/logos/historical/`); older eras show the team-colour field and team code. Current-franchise logos from the NBA's CDN are unaffected. Baked in at build time: redeploy after changing it. |

`NEXT_PUBLIC_LIVE_ENABLED` is derived in `next.config.ts`; don't set it.

### Full DNA Daily launch: what production needs

Verified against the code and on the live-data preview on Dec 3 2026.

**Configuration.**
- Set **one variable** in Vercel → Project → Settings → Environment Variables → Production:
  `LIVE_DATA_PROVIDER=llimllib`. Everything else can stay at its default.
- Then **redeploy**. The server reads the variable at request time, but `next.config.ts` bakes
  `NEXT_PUBLIC_LIVE_ENABLED` into the client at build time (it decides whether profile pages link to the current season).
- Production then behaves exactly like the `court-dna-2` preview, which runs with the same default. The only
  differences come from `VERCEL_ENV=production`: the `/qa/*` and `/api/qa/*` routes return 404, and `STYLE_REPLAY` is ignored.

**Scheduled updates.** None are needed on COURT DNA's side: no cron job, scheduler or database.
- The source (llimllib/nba_data, published at `basketball-data.billmill.org`) refreshes every 30 minutes from 19:05
  to 11:35 UTC, plus full runs at 12:43 and 16:43 UTC.
- Each live page (`/`, `/daily/*`, `/game/*`, `/players/*/current`, `/api/live/shots/*`) is regenerated on request
  at most every 15 minutes (ISR, `revalidate = 900`). Current-player Style Matches are cached for 6 hours
  (`STYLE_CACHE_SECONDS`).
- ISR works on the Hobby plan.

**Independence.**
- Historical pages read only the static files in `public/data/` and never call the live source.
- With live data off, all historical tools and journeys pass: `release_qa` journey F, and the `showcase` and
  `a11y` suites in off mode.
- With the source down, they're unaffected.

**Refresh failures.** Three layers of fallback:
1. A failed download (unreachable, 5xx, 429, invalid or schema-changed file) falls back to the last file that
   downloaded completely, kept in Vercel's shared Data Cache.
2. Failing that, it falls back to the last validated season in memory, for up to 6 hours (`LAST_GOOD_MAX_MS`).
3. Failing that, it shows an explicit "temporarily unavailable" state.

The page never shows an error page or blank numbers, and it recovers within 15 minutes of the source recovering.
The fixture-server suite `docs/qa/reliability_qa.py` exercises each case.

**Staleness.**
- Every live page shows the last final-score date, when the source last published, and when COURT DNA last checked.
- After a failed refresh it adds "The latest update failed; this is the last verified data".
- It marks the data as delayed when the source hasn't published for 36 hours while games were played
  (`DELAYED_AFTER_HOURS`).

**What was checked on the live preview** (real source, Dec 3 2026):
- Today's scheduled games with tip-off times.
- The previous night's finals and the featured performance.
- Game DNA box scores and the game's historical match.
- Player Evolution charts, windows, game log and shot chart.
- Daily's historical match cards.

Results are in the PR #1 description.

**What this does not settle.** The data rights question in [`live-data.md#rights`](live-data.md#rights) is unresolved.
Setting the variable publishes current-season NBA statistics and play-by-play-derived shot charts. Do that only after
the owner has accepted that decision.

### Before merging

1. Read the launch concerns below and decide each one.
2. Run the checks on a clean checkout of `court-dna-2`:
   `npm ci && npm run lint && npx tsc --noEmit && npm test && npm run verify:data && npm run build`,
   then the browser suites in `docs/qa/` against a local build (see `docs/qa/release_qa.py` header).
3. Open the latest preview of `court-dna-2-live-off-check` and of `court-dna-2` and confirm the
   commit shown in Vercel matches the PR head. Check `/`, `/compare?a=abdursh01_2001&b=kiddja01_2002`,
   `/build-a-five`, a `/game/…` link and a `/players/…/current` link, at desktop and phone width.

### Merging and deploying

1. Merge PR #1 on GitHub (a merge commit, so it can be reverted as one unit).
2. Vercel builds `main` and promotes it to Production automatically. With no env vars changed,
   production's home page shows the historical tools, and current-season URLs (`/game/…`, `/players/…/current`, `/compare/current`) return 404.
3. Only if the data terms are accepted: set `LIVE_DATA_PROVIDER=llimllib` for Production and
   redeploy. Then open `/`, a game and a player-evolution page on the production domain.

### Rolling back

- **Fastest:** Vercel → Deployments → the previous production deployment → *Promote to
  Production* (instant; no rebuild).
- **Current-season data only:** set `LIVE_DATA_PROVIDER=off` for Production and redeploy. The
  historical site is unaffected.
- **Code:** `git revert -m 1 <merge commit>` on `main` and push. There's no database or migration
  to undo.

### Launch concerns

These are owner decisions, not code defects. Each has a working fallback.

**Owner decision, Dec 29, 2026:** the owner accepted the documented risks for items 1–4 below (third-party data,
historical logos, photos and other identified permissions issues) for this independent, noncommercial portfolio project,
and asked that attribution, source credits and non-affiliation disclaimers be kept. Recorded verbatim in
`docs/APPROVED_DECISIONS.md`. These are accepted risks, not licences; each item's fallback switch still works.

1. **Current-season data rights.** Unresolved; production defaults to off (above).
2. **Shot-location redistribution.** Unresolved, carried over from Phase 7 (item 1 below).
3. **Team logos.** Current logos load from the NBA's CDN; former identities (e.g. Sonics, Grizzlies
   in Vancouver, New Jersey Nets) and, since Dec 2026, every current franchise's earlier primary logos
   (66 files for 71 eras, 1996-97 on) are copies of SportsLogos.net files stored in `public/logos/historical/`,
   credited and linked on /credits as SportsLogos.net asks.
   No licence to any of these marks has been granted; they're used to identify teams. *Options:*
   accept the risk with owner sign-off, ask for permission, or turn historical logos off (the
   card falls back to the plain team-colour field and team code) while keeping current-team logos.
   **Owner decision (Dec 29, 2026):** keep them. COURT DNA is an independent, noncommercial analytics and portfolio
   project and uses the logos solely to identify teams; the SportsLogos.net attribution on /credits and the footer's
   non-affiliation disclaimer stay. The permissions question itself remains unresolved; if asked to remove them, set
   `HISTORICAL_LOGOS=off` for Production and redeploy (no code change).
4. **Player photos.** NBA, ESPN and Basketball-Reference headshots are loaded from those sites
   without a licence; background-removal masks derived from Basketball-Reference photos are stored
   in `public/photos/masks/`. Wikimedia Commons photos are credited and marked as changed
   (cropped, background removed), as CC BY-SA requires. *Options:* owner sign-off, permission, or
   limit photos to Commons and the NBA CDN (others fall back to initials tiles).
5. **Next.js advisories: resolved.** Upgraded from 16.3.8 to 16.4.6, the latest 16.4 patch, which covers every
   advisory `npm audit` listed, including the two critical ones. `npm audit fix` (without `--force`) also patched dev
   tooling within its existing ranges. `npm audit` now reports 0 vulnerabilities.
   - Both builds pass, with route tables identical to 16.3.8.
   - In a same-machine test with the order alternated, load timing was unchanged.

## Historical: Phase 7 package guide

> Kept for reference. It describes the earlier ZIP-delivered build; sections 1–3 still work for a local preview, but the release steps above supersede it. Item 4 below (Chromium only) is out of date: see the release audit.

Nothing has been committed, pushed or deployed. This page is the exact procedure for when you decide to.

## 1. Assemble the project (two ZIPs → one folder)

The shot files are 11,635 small JSON files (56 MB on disk, 21 MB zipped), so the package is two ZIPs. **Both** contain the single top-level folder `court-dna-basketball-analytics/`; extracting both into the same parent directory merges them:

| ZIP | Contents |
|---|---|
| `court-dna-phase7-app.zip` | app, analysis code, tests, docs, screenshots, all other production data in `public/data/` (season, career, galaxy, `shot_baselines.json`, similarity pool) |
| `court-dna-phase7-shot-data.zip` | `court-dna-basketball-analytics/public/data/shots/` (per-player-season shot files + `manifest.json`) |

```bash
mkdir ~/work && cd ~/work
unzip /path/to/court-dna-phase7-app.zip
unzip /path/to/court-dna-phase7-shot-data.zip      # same folder; adds public/data/shots/
cd court-dna-basketball-analytics
npm ci
npm run verify:data                                # expects: 11635 player-season files ... Shot data OK
```

The shot files did not change in Phase 7 (they are byte-identical to the Phase 5 shot-data ZIP), so an existing extracted `public/data/shots/` folder can simply be kept. Windows: extract both ZIPs into the same folder with "Extract here" (merge/replace when asked) and run the same npm commands in PowerShell.

Excluded from the ZIPs on purpose: `node_modules/`, `.next/`, raw datasets (`raw/`, including the 64 MB Parquet), intermediate `data/*.csv|json` (git-ignored; the app only reads `public/data/`), caches, virtualenvs.

## 2. Local preview

```bash
npm run build          # production build (no environment variables needed)
npm run start          # http://localhost:3000   (or: npx next start -p 3100)
```

Open `/player/bryanko01/2009`, switch on **Show shots**, hover the court. Deep threes: `/player/doncilu01/2026`. Compare: `/compare?a=bryanko01_2009&b=doncilu01_2026`.

Checks before shipping (all were run for this package; see `docs/qa.md`):

```bash
python3 -m pytest tests -q            # needs: pip install -r requirements.txt
npx tsc --noEmit && npx eslint . && npx vitest run
python3 analysis/shot_band_validation.py
python3 docs/qa/shot_ui_qa.py         # Chromium browser checks; needs `pip install playwright`, a running `npm run start -- -p 3100`
```

## 3. Deploy (when you are ready)

The live site is a Vercel project fed from GitHub (`harjotsandhu24/court-dna-basketball-analytics`). From the assembled folder, on a new branch:

```bash
git checkout -b phase7-shot-locations
git add -A
git status                  # review: public/data/shots/ (~11.6k files) should be new/changed; raw/ and data/ must NOT appear
git commit -m "Shot locations for 1996-97 to 2025-26, deep threes, court refinement"
git push -u origin phase7-shot-locations      # Vercel builds a preview deployment of the branch
# inspect the preview, then merge to the production branch
```

Facts to check on the Vercel side (not verifiable from here):
- **Use the Git integration, not `vercel deploy` from the folder.** Vercel's documented CLI limits are 15,000 source files and 100 MB (Hobby) / 1 GB (Pro); this project is about 13,900 files and about 120 MB of source before `node_modules`, so a Hobby CLI upload is expected to fail on size and sits close to the file-count limit. Git-based builds are not subject to those CLI upload limits, but no preview build has been run for this package.
- No environment variables, databases or serverless functions are needed; everything is static JSON fetched at runtime. A player page loads the season file (about 0.9 MB for 2025-26) and, only after **Show shots** is switched on, one shot file (about 7 KB).
- Node 20 or newer (built and tested on Node 22).

## 4. Rolling back or shipping without shot locations

- Roll back: revert/redeploy the previous production deployment in Vercel.
- Ship without shot locations (for example if the redistribution question below is answered "no"): move `data/shot_location_summary.json` out of the way, rerun `python3 analysis/step6_export_frontend_data.py` (this removes every `locations` field and the located-shot baselines; verified), and delete `public/data/shots/`. The court then falls back to the five distance zones with estimated counts, and deep threes disappear. The similarity model is unaffected either way.

## 5. Unresolved blockers and open risks

1. **Data redistribution (unresolved; tests do not resolve it).** The shot data are stats.nba.com shot-chart records (collected by shufinskiy/nba_data) read from the Hugging Face mirror `cdechoch/nba-data-archive`, whose card states Apache-2.0 and argues statistics are not copyrightable. A mirror's repository licence does not settle NBA.com's terms of use or redistribution rights for serving these coordinates publicly from `public/data/shots/`. Someone with authority to decide must read and accept (or reject) those terms before the public deployment. Until then this package is deploy-**ready**, not deploy-**cleared**.
2. **Vercel plan limits** (above) were not tested with a real build.
3. Known data gaps carried forward (see `docs/limitations.md`): 2008-09 to 2016-17 have 23–186 shots missing league-wide (up to 114 players per season labelled "Recorded shots"); one identity (Vincent Edwards 2019) is unmapped; playoffs are not integrated; about a quarter of shots in many seasons sit exactly at the hoop centre (a source artifact).
4. Browser coverage: Chromium only. No Firefox/WebKit, real-device touch or screen-reader testing.
5. The 331 reviewed distribution exceptions were reviewed by the assistant and still need human sign-off (`analysis/reviewed_distribution_exceptions.json`).
