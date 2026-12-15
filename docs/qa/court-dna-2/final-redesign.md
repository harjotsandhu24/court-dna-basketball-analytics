# Final redesign and headshots: QA (2026-11-29)

Screenshots: `docs/screenshots/court-dna-2/final/` (taken on the protected preview with real data and real images;
desktop at 1440 px, phones at 390 px; `sheet-desktop.jpg` and `sheet-mobile.jpg` are contact sheets).

## Results

| Check | Result |
|---|---|
| Vitest | 475 / 475 (11 new: photo id map, verified lists, resolver order, last-10 record) |
| ESLint, `tsc --noEmit`, `next build` | pass |
| `docs/qa/photo_qa.py` (image served / 404 / connection refused / 4 s slow; 4 pages) | 57 / 57 |
| reliability 83/83, axe + performance 24/24, lineup 155/155, shot charts 111/111, simulation (all pass) | pass |
| Horizontal overflow, local build: 12 pages x 320/360/390/768/1024/1280/1440/1920 | 0 of 96 |
| Horizontal overflow, preview (real data): 11 pages x the same 8 widths | 0 of 88 |
| Historical data (`public/data`, `analysis/`, `raw/`) vs `main` | unchanged |

## Image failure behavior

* 404, refused connection: every page falls back to the team tile at the same size; no broken-image icon.
* Slow (4 s): the tile shows while loading; the photo fades in over it; box size unchanged.
* Each image address is requested at most twice across a run (no retry loop).
* Similar names (LeBron vs Mike James; Anthony Davis vs Antonio Davis) never share an NBA id; the id map is
  one-to-one (unit test).
* Unknown NBA id: not in the verified list, so it is never requested (the CDN would return a silhouette).

## Motion

Photo fade 200 ms, Build a Five spot add/swap/remove 200 ms, map side panel arrival 220 ms. All are disabled under
`prefers-reduced-motion`.

## Not verified

Safari/WebKit and real phones, a screen reader, Lighthouse on the protected preview.
