# COURT DNA — Basketball Player Style Explorer

![COURT DNA — LeBron James Player Profile page](docs/screenshots/player-dna.png)

> Independent basketball analytics project. Not affiliated with or endorsed
> by the NBA or any NBA team.

**Live app: [court-dna-basketball-analytics.vercel.app](https://court-dna-basketball-analytics.vercel.app/)**

COURT DNA is a basketball analytics site with two halves:

- **DNA Daily (the homepage):** today's NBA games, last night's results, the performance that
  broke furthest from a player's own pattern, standout and trending players, and links into
  Game DNA (box score, quarter scores, each player vs their pregame average) and Player
  Evolution (last 5/10/20/season windows, one metric at a time, a keyboard- and touch-driven DNA
  Timeline, current-season shot charts). Free data source, no API key, refreshed overnight. See
  [`docs/live-data.md`](docs/live-data.md).
- **The historical explorer:** an interactive NBA player comparison tool covering the
  advanced-stat era, 1996-97 to 2025-26, with one consistent 12-feature model. Search players,
  compare playing styles, find similar players, explore career changes, and build lineups.

## What it does

- See today's games and last night's results, with a verified featured story (DNA Daily).
- Open any game for its box score and how each player compared with their own average (Game DNA).
- Follow how a current player's scoring, efficiency, playmaking and shot selection change (Player Evolution).
- See a current player's closest historical player-seasons with the original Style Match, and how they change through the season (provisional; opens once 265 players qualify; see `docs/style-match-current.md`).
- Compare two current players on the same metrics and windows (Compare this season).
- Compare two NBA players side by side.
- Find players with similar playing styles.
- Explore how a player's game changed across their career.
- See shooting patterns and seven parts of a player's style.
- Explore players on an interactive map.
- Build a five-player lineup and see its combined style.

## How comparisons work

Every player-season is scored on how they score, shoot, pass, rebound, and
defend, using 12 statistical features. Two players' scores are compared to
produce a 0–100 Style Match — a similarity score, not a probability. Full
formula and methodology: [`docs/methodology.md`](docs/methodology.md).

## Data

1996-97 through 2025-26 (30 seasons) · 14,569 canonical player-seasons ·
2,093 players with profile pages · 10,121 comparison-eligible player-seasons.
1996-97 is the start of the historical advanced-stat coverage used by the
12-feature model; this is not all-time NBA history. Source:
Kaggle NBA Stats dataset (CC0). Full detail and reproduction steps:
[`docs/data.md`](docs/data.md).

## Routes

| Route | What it is |
|---|---|
| `/` | DNA Daily, today's edition (league date in US Eastern time) |
| `/daily/YYYY-MM-DD` | Any edition in the current season |
| `/game/[gameId]` | Game DNA (NBA game id, e.g. `0022600298`) |
| `/players/[nbaPlayerId]/current` | Player Evolution; `?metric=ts_pct&window=5&game=…` is shareable |
| `/compare/history?a=<nbaPlayerId>&b=<id>_<season>` | This season vs history: a current player's provisional profile against a historical player-season |
| `/compare/current?a=&b=` | Current-season comparison (NBA ids) |
| `/compare?a=jamesle01_2009&b=wadedw01_2009` | Historical comparison (unchanged) |
| `/galaxy`, `/career/[id]`, `/player/[id]/[season]`, `/build-a-five`, `/methodology`, `/credits` | Historical tools (unchanged URLs and query strings) |

## Tech

Next.js · React · TypeScript · D3 · Python · Pandas · NumPy · scikit-learn · hyparquet (current-season parquet reads, server-side)

No database, scheduler or paid service is used. Environment variables (all optional):

| Variable | Default | Effect |
|---|---|---|
| `LIVE_DATA_PROVIDER` | **Production (`VERCEL_ENV=production`): `off`.** Everywhere else: `llimllib` | `llimllib` turns on current-season pages (DNA Daily, Game DNA, Player Evolution, current comparisons); `off` turns them off and the site serves the historical tools only. Production stays off until the owner accepts the data-usage terms ([`docs/live-data.md#rights`](docs/live-data.md#rights)). |
| `LIVE_SHOTS` | on | `off` hides current-season shot charts only. |
| `LIVE_DATA_BASE_URL` | `https://basketball-data.billmill.org/nba` (llimllib/nba_data's published files) | Points current-season reads at a mirror. |
| `STYLE_CACHE_SECONDS` | 21600 (6 hours) | How long a current-season style profile is cached. |
| `SITE_URL` | `https://courtdna.harjotsandhu.com` | Absolute base for share cards and metadata. |
| `STYLE_REPLAY` | unset | Test-only replay date; ignored in production. |

`NEXT_PUBLIC_LIVE_ENABLED` is set by `next.config.ts` from the rule above — don't set it by hand.

## Run locally

From the delivered ZIPs (see [`docs/deployment.md`](docs/deployment.md) for the exact extraction steps and the deployment checklist):

```bash
cd court-dna-basketball-analytics     # must contain public/data/shots/manifest.json
npm ci                                # Node 20+ (built and tested on Node 22)
npm run build && npm run start        # production preview at http://localhost:3000
# or: npm run dev
```

or from a clone: `git clone https://github.com/harjotsandhu24/court-dna-basketball-analytics.git`, then the same commands (the shot files must be present, see below).

```bash
npm test
npm run lint
npm run build
```

## QA

Release audit (Dec 2026): 570 TypeScript tests, the Chromium browser suites in `docs/qa/` (including `release_qa.py`, which walks six complete user journeys at desktop and phone widths and sweeps 8 widths from 320 to 1920 px for overflow), a WebKit pass (`webkit_qa.py`), axe on desktop and phone, plus lint, typecheck, data verification and both production builds (current-season data on and off). Historical data is byte-identical (SHA-256 manifest in `docs/qa/court-dna-2/`). See [`docs/qa/court-dna-2/README.md`](docs/qa/court-dna-2/README.md) and, for the earlier phases, [`docs/qa.md`](docs/qa.md).

## Known limitations

- Box-score data cannot capture every part of basketball, especially
  off-ball impact and full defensive quality.
- The Player Map is a 2D view of a larger statistical model and is not
  used for the actual similarity ranking.
- Not every player has a photo; players without a verified one get a
  team-colour initials tile. Photo and logo sources and their permission
  status are listed on `/credits` and in [`docs/deployment.md`](docs/deployment.md#launch-concerns).

Full list: [`docs/limitations.md`](docs/limitations.md).

## Documentation

- [Current-season data, sources and rollback](docs/live-data.md)
- [Methodology](docs/methodology.md)
- [Data & reproduction](docs/data.md)
- [QA](docs/qa.md)
- [Deployment guide](docs/deployment.md)
- [Limitations](docs/limitations.md)
- [Photo attribution](docs/photo-attribution.md)


## Shooting Profile and supplementary data
The player and Compare pages show a clickable half-court. The court is a uniform dark slate (#111820) with subdued dashed distance guides (3, 10, 16 ft) and solid official markings. Hover a zone (mouse) or focus it (keyboard) for a temporary tooltip with its distance, makes / attempts and shooting % (zones: 0–3, 3–10, 10–16 ft, 16 ft–3PT, three-pointers under 30 ft, and **deep threes**, 30+ ft from the basket, heaves included, with a quiet dashed 30-ft guide); click (or tap on touch) to keep its details below the court. Only the zone's outer boundary is highlighted (hover #93C5FD, selected #60A5FA, keyboard focus dashed); the long-two and three-point bands both highlight the three-point line and deep threes highlight the 30-ft arc. The whole band area is the hover/click target and no fills change. **Show shots** (off by default) draws one dot per recorded attempt at its real location (made = filled circle, missed = ×) with All / Made / Missed controls that filter markers only. Real locations exist for **every regular season 1996-97 to 2025-26** (30 seasons) from `shotdetail.parquet`; playoffs are inventoried, not shown. A season without location data would show "Shot locations aren’t available for this season." with the five distance zones (three-pointers combined, no deep-three split) and labelled estimated counts. See `docs/data.md` ("Real shot locations"), `docs/shot_location_validation.md` (per-season coverage and reconciliation), `docs/limitations.md`.

```bash
pip install -r requirements.txt                                        # includes pyarrow for the Parquet source
python3 analysis/shot_import.py --parquet /path/to/shotdetail.parquet  # inspect, validate, crosswalk, stage, publish (resumable, idempotent)
python3 analysis/step6_export_frontend_data.py
python3 analysis/shot_band_validation.py                               # fails on unreviewed distribution exceptions
npm run build && npx next start -p 3100 &                              # then:
python3 docs/qa/shot_ui_qa.py                                          # Chromium UI checks (writes docs/screenshots/phase5/)
```

Source: `cdechoch/nba-data-archive` on Hugging Face (mirror of shufinskiy/nba_data; stats.nba.com shot-chart detail). Redistribution rights beyond the mirror's Apache-2.0 statement are unresolved (see `docs/data.md`).

```
python3 analysis/step2_build_canonical.py && python3 analysis/step3_features_traits.py && python3 analysis/step4_archetypes.py \
  && python3 analysis/step5_galaxy_pca.py && python3 analysis/step6_export_frontend_data.py
python3 analysis/shot_band_validation.py        # exit status 1 on any unexpected problem
```

**Supplementary NBA data is not in the app.** stats.nba.com (nba_api endpoints) and PBP Stats could not be reached from the build environment (its proxy refused the connection: `Tunnel connection failed: 403 Forbidden`), so no coordinates, hustle, play-type, defensive or on/off data were downloaded, and similarity scoring is unchanged (`similarity_pool.json` is byte-identical to before). A hardened, resumable downloader plus normalizers exist in `analysis/supplementary/` and are **mock-tested only**; `docs/data.md` has the exact Windows PowerShell first-probe commands, expected outputs and success criteria. Attribution: Basketball-Reference statistics via Kaggle; nba_api (MIT code; NBA data terms apply separately).
