# Player photos

One component draws every player picture on the site: `components/PlayerPhoto.tsx` (and `ResponsivePhoto`, which
sizes it per breakpoint). It asks one resolver, `resolvePhoto()` in `lib/photoManifest.ts`, for an ordered list of
image addresses and always draws the team-color fallback tile underneath.

## Source order

| # | Source | How the player is matched | When it is used |
|---|---|---|---|
| 1 | NBA headshot CDN (`cdn.nba.com/headshots/nba/latest/260x190` or `1040x760` for boxes over 130 px) | NBA person id. Current players carry it (`nba-{id}`); historical players map Basketball-Reference id -> NBA id through `public/photos/nba_ids.json` (llimllib's reviewed map, then COURT DNA's identity bridge, then exact same-season full-name joins that are unique on both sides; one-to-one, tested) | Only ids listed in `public/photos/nba_headshots.json` |
| 2 | ESPN headshot (`a.espncdn.com/i/headshots/nba/players/full/{id}.png`) | Basketball-Reference id -> ESPN id from the Basketball-GM community map (alexnoob/BasketBall-GM-Rosters `player-photos.json`), kept only when ESPN's own athlete record for that id has the same name | 77 players, `public/photos/historical_headshots.json` |
| 3 | Basketball-Reference headshot (`images/headshots/{bbrefId}.jpg`) | The player's own Basketball-Reference id: the id is the identity | 461 players whose image was checked to load |
| 4 | Wikimedia Commons manifest (`public/data/photo_manifest.json`) | Verified entries only, standard thumbnail widths (250/330/500) | Credited on /credits |
| 5 | Team-color tile with initials | — | Everyone else, and whenever an image fails |

There is no name matching at display time, so a photo cannot attach to the wrong person.

## Verification (2026-11-29)

* **NBA CDN.** The CDN answers HTTP 200 for every id and serves a generic silhouette (4,937 bytes, SHA-1 prefix
  `cc415afba014`) for ids it has no photo for, so a status check is not enough. `app/api/qa/headshots` (preview only;
  404 in production) fetched each id server-side and recorded size and hash. 2,724 ids checked: 640 current-season
  players (608 real headshots) and 2,590 mapped historical ids (1,732 real). Only real headshots are listed.
* **ESPN.** 81 pairs from the community map; ESPN's athlete API returned the same normalized name for 77. The four
  that differed (e.g. "D.J. Mbenga" vs "Didier Ilunga-Mbenga") were dropped rather than judged by hand. No ESPN id is
  used without this check, so ESPN is not used for anyone else.
* **Basketball-Reference.** Each of the 753 historical players without an NBA headshot was loaded once in a browser,
  one request every ~2.6 seconds; 461 loaded. A missing id returns an error (no placeholder image), checked with an
  invalid id.

## Display rules

* The tile is always there; an image fades in over it (200 ms, none with reduced motion) only after it has loaded.
  Slow, failed or missing images never move the layout or show a broken-image icon.
* On error the next candidate is tried once; when the list runs out the tile stays. No retry loop (tested: each
  address is requested at most twice across page navigations).
* Photos are shown in their own color everywhere (an earlier version greyed historical ones out). The team, season and
  color field always come from the data, never from the photo, and matchup pages say so under the portraits.
* Era rules (`public/photos/photo_eras.json`, `rankCandidates` in `lib/photoManifest.ts`), reviewed by eye 2026-11-29:
  * Every retired player with a verified NBA headshot (890) was reviewed: 27 "latest" images are coach or staff
    portraits (Steve Nash, Chauncey Billups, JJ Redick...). They are never used. Their reviewed ESPN or
    Basketball-Reference playing-career photos take over; with none, the team tile shows (Lionel Chalmers).
  * All 461 Basketball-Reference headshots in use were reviewed: all playing-career except one generic silhouette
    (dropped). Three Basketball-Reference staff portraits (Splitter, Brewer, Temple) are blocked too.
  * Among playing-career images, one whose jersey (reviewed) matches the season's own team comes first: Nash 2004-05 →
    Phoenix Suns photo; Jason Kidd 2001-02 → New Jersey Nets photo; Olajuwon 1996-97 → Houston photo. Otherwise the
    sharpest source stays first. No name matching; ESPN ids were added only with an exact name and a debut year no later
    than the player's first season, then reviewed by eye.
* Full-bleed portraits (Basketball-Reference 120×180, Wikimedia) are never stretched to cover a wide or large frame: they
  stand as a 2:3 portrait card at the bottom of the frame, at most 300 px tall (about 1.7× the source), so a face is not
  blown up or cut off (the old Jason Kidd matchup crop).
* Two frames: `square` (small tiles) and `wide`, the 1040×760 headshot frame used for matchups, featured stories and
  page headers. The NBA and ESPN cut-outs stand on the team-color field.
* `alt` is "Photo of {name}"; decorative uses (name written next to it) are hidden from assistive technology.

## Coverage

Generated by `python3 scripts/photos/coverage.py current_ids.json`:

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

The 32 current players without a photo are mostly new signings the NBA CDN has not published yet; they show the tile
and pick up a photo when `nba_headshots.json` is regenerated. The resolver order means Wikimedia's five verified
photos are all shadowed by an NBA headshot.

## Refreshing

1. Deploy a preview, then call `/api/qa/headshots?ids=...` (max 400 per call) for new NBA ids and keep those whose
   hash is not the silhouette's.
2. Add them to `public/photos/nba_headshots.json`; run `npx vitest run tests/photos.test.ts` and the coverage script.

## Tests

`tests/photos.test.ts`, `tests/photoResolver.test.ts` (source order, unverified ids skipped, offline index) and
`docs/qa/photo_qa.py` (browser: image served, 404, connection refused, slow response; size never changes; tile while
loading; no visible broken images; similar names never share an NBA id).
