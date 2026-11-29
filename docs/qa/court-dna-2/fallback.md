# Fallback, recovery and reduced-motion tests

The data host isn't reachable from this build environment, so these run a production build
against a **test-only synthetic source** in the same layout and schema (`fallback/`: generator,
range-capable server with `ok` / `down` switches, scenario script). The numbers are invented and
never used by the app. For the run, page `revalidate` was shortened from 900 s to 20 s and the
in-memory memo from 5 min to 5 s, so regenerations could happen within the test. That's the only
change. "New instance" means a new `next start` process: in-memory state is gone, but the Data
Cache and page cache persist, as Vercel's shared caches do.

| Step | Situation | Result |
|---|---|---|
| 1 | Source OK (data through Nov 26) | Daily and Game DNA show it |
| 2 | Source publishes new data (through Nov 28) | First request regenerates in the background; the next shows Nov 28 |
| 3 | **Source down (503)**, same instance | Data through Nov 28 still shown, plus "The latest update failed; this is the last verified data" |
| 3 | Source down, page never rendered before | Rendered from the last good files, with the notice |
| 4 | **New instance, source still down** | Daily, a never-rendered Game DNA page and a never-rendered Player Evolution page all render from the shared last-good files, with the notice |
| 4 | Shots API, new instance, source down | 503 (play-by-play range reads aren't cached); the page shows "couldn't load, try again" and everything else works |
| 5 | New instance, **no cached files at all**, source down | "Scores are temporarily unavailable" (HTTP 200, historical links); no error page, no blanks |
| 6 | Source recovers | Next regeneration shows current data; notice gone |
| 7 | **Upstream schema change** (a required column removed), same instance | Last validated season kept in memory, shown with the notice |
| 8 | Schema change, new instance | "Scores are paused for a data check". The bad file replaced the cached one (it downloaded fine), so the pages pause rather than show wrong numbers |
| 9 | Schema restored | Recovers on the next regeneration |

Before the fix, step 4 fell to "temporarily unavailable". Next.js returns the failed 503 instead
of its cached copy, and the cache key includes the `cache` option. The fallback now re-reads the
same key with revalidation turned off (`lib/live/sources/llimllib.ts`, `fetchSourceFile`).

**Known limit:** a schema change on a fresh instance pauses the pages (step 8). Keeping the last
validated copy across instances would need a store COURT DNA controls (e.g. Vercel Blob or KV),
which is new infrastructure and wasn't added.

## Reduced motion and phone (same build, Chromium 390×844, `motion_check.py`)

| | Default | `prefers-reduced-motion: reduce` |
|---|---|---|
| DNA Timeline after a window change | Line moves through 15 distinct frames over ~200 ms | Final line on the next frame (2 distinct states: before, after) |
| Compare bars | `transition: 0.22s` (transform) | `1e-06s` (global reduced-motion rule) |
| Horizontal overflow on `/`, `/daily/…`, `/game/…`, `/players/…/current`, `/compare/current` | 0 px | 0 px |
