# COURT DNA — Photo Attribution

## How resolution works

`scripts/resolve_photos.py` resolves player photos from Wikidata/Wikimedia
Commons:

1. Query Wikidata for an entity matching the player's name, confirmed by a
   "basketball" description match. Zero or multiple matches are left
   `unresolved`/`ambiguous`, never guessed.
2. Read the entity's Commons image claim, then query Commons for author,
   license, and thumbnail URL.
3. Only marked `usable` when identity and license are both unambiguous.

This is a development-time-only workflow — the production app
(`lib/photoManifest.ts`, `components/PlayerPhoto.tsx`) only reads the
committed `public/data/photo_manifest.json` and never calls Wikidata or
Commons at runtime. No Python or internet access is required to run the
deployed app.

## Coverage in this build

This build environment cannot reach Wikidata or Commons, so the resolver
could not be run at scale here. **5 players were resolved manually**
instead, using the same verification standard:

| Player | Source file | Photographer | License |
|---|---|---|---|
| LeBron James | `LeBron James - 51959723161.jpg` | Erik Drost | CC BY 2.0 |
| Stephen Curry | `Steph Curry.jpg` | Erik Drost | CC BY 2.0 |
| Kevin Durant | `Kevin Durant, Paris 2024 (cropped).jpg` | Clément Bardot | CC BY-SA 4.0 |
| Giannis Antetokounmpo | `Giannis Antetokounmpo (51915264514).jpg` | Erik Drost | CC BY 2.0 |
| Luka Dončić | `Luka Doncic.jpg` | Erik Drost | CC BY 2.0 |

**Coverage: 5 of 2,093 players (0.24%).** Every other player uses the
fallback graphic.

## Fallback behavior

`components/PlayerPhoto.tsx` never assumes a photo will load: no manifest
entry (or a non-`usable` status) renders the fallback directly, and a
`usable` entry whose image fails to load falls back via `onError`. The
fallback is a COURT DNA graphic (initials over a position-group gradient)
at the same fixed size as a real photo, so layout never shifts. An in-app
attribution toggle shows photographer, license, and source link — only on
real photos, never fabricated for a fallback.

## Running the resolver

```bash
pip install requests
python3 scripts/resolve_photos.py --all       # every player in players_index.json
python3 scripts/resolve_photos.py --all --refresh   # re-check existing entries
```

Requires real internet access to Wikidata and Commons. Existing entries
are preserved unless `--refresh` is passed.

## Credits page

Every `usable` entry is listed and searchable on the in-app
[Photo Credits](/credits) page, with license and source link — this stays
accurate automatically as more players are resolved.

## License notice

No blanket "Wikimedia images are free to use" claim is made. Each entry's
specific license (CC BY 2.0, CC BY-SA 4.0, etc.) is preserved individually.

## Era photos (Dec 2026)

`public/photos/era_photos.json` adds dated Wikimedia Commons photos of featured players in a specific team's uniform,
each checked by eye (player, jersey, date from the file's description/EXIF). The resolver ranks them first for any
season with that team, so the season's own era is shown instead of a later-career headshot; other seasons keep their
image. Exception: side-by-side cut-out groups (homepage five, matchups) keep cut-outs so the set reads as one.

| Player | Seasons it is used for | File | Taken | Credit |
|---|---|---|---|---|
| LeBron James | CLE (2003-10, 2014-18) | LeBron James 3408968580.jpg | 2 Apr 2009, Cavaliers | Keith Allison, CC BY-SA 2.0 |
| Derrick Rose | CHI (2008-16) | Derrick Rose 2.jpg | 28 Feb 2011, Bulls | Keith Allison, CC BY-SA 2.0 |
| Kevin Durant | OKC (2008-16) | Kevin Durant Feb 2014.jpg | Feb 2014, Thunder | Keith Allison, CC BY-SA 2.0 |
| Chris Paul | NOH / NOK (2005-11) | Chris Paul 02.jpg | 11 Mar 2009, Hornets | Keith Allison, CC BY-SA 2.0 |
| Richard Hamilton | DET (2002-11) | Rip Hamilton pregame.jpg | 9 Dec 2008, Pistons | Keith Allison, CC BY-SA 2.0 |
| Jason Kidd | NJN (2002-08), large frames | KiddFTline.jpg | 8 Jan 2006, Nets | The CJM (Flickr), CC BY 2.0; kept with its background, cropped |
| Kevin Durant | SEA (2007-08), same franchise | Kevin Durant Feb 2014.jpg | Feb 2014, Thunder | Keith Allison, CC BY-SA 2.0 |

Retained after review (already a playing-career photo with the right team, or nothing better verified): Jason Kidd
(Basketball-Reference, Nets; now used for cards only), Steve Nash (Basketball-Reference, Suns), Dwyane Wade (NBA, Heat), Glen Rice
(Basketball-Reference, Hornets-era jersey; Commons only has post-career and college photos of him).

## Release audit (Dec 3 2026): hierarchy, resolution and Media Day photos

**Order of preference** (lib/photoManifest.ts `rankCandidates`, the owner's hierarchy):
1. The season's own team.
2. The same franchise under another name (lib/teamLogos.ts `franchiseKey`: SEA→OKC, NJN→BRK, VAN→MEM, WSB→WAS,
   NOH/NOK→NOP, CHH/CHA→CHO).
3. A clear playing-era studio headshot (NBA or ESPN cut-out) with another team.
4. Only then, a same-team photo whose face would be drawn larger than its own pixels at that frame size (a 120×180
   Basketball-Reference headshot in a 320px hero).

An era photo is never pushed onto another team's season.

**Resolution.**
- Each candidate's face height in its own pixels is known from its source: NBA 1040×760 or 260×190, ESPN 600×436,
  Basketball-Reference 120×180, or Commons (face box × thumbnail size).
- It's compared with the face size the frame draws.
- Commons thumbnails are requested at the width the face needs, never wider than the original (original sizes are
  recorded in `era_photos.json` and `photo_manifest.json`). When even the largest standard thumbnail falls short, the
  original file is used.

**NBA Media Day portraits.** Researched for Jason Kidd's Nets seasons (e.g. the Oct 3 2005 Nets Media Day portraits) and
not used.
- They are NBAE photographs licensed through Getty Images as rights-managed editorial images.
- Getty marks them "user is not permitted to download or use image without prior approval".
- Using them needs a paid licence agreed with NBAE/Getty for this use. Adding a credit doesn't make them usable.

**Seasons where no suitable photo of that team exists** (checked on Commons, Dec 3 2026). These show a clear
playing-era headshot in large frames and the same-team photo, where one exists, in cards:
- Tracy McGrady: Raptors 1997-2000 and Magic 2000-04. Commons has no Raptors or Magic photo, so the Rockets headshot is shown.
- Steve Nash: Suns. Commons' Suns photos are distant full-body game shots (faces about 30–60 px), so the hero shows his
  ESPN Lakers headshot and cards keep the Basketball-Reference Suns photo.
- Deron Williams: Jazz. The only Jazz photo has his head tilted as he leans toward a child at a school event, so the
  Cavaliers headshot is shown.
- Shareef Abdur-Rahim: Grizzlies and Hawks. Commons has only small Kings photos, so the Kings headshot is shown.
- Rip Hamilton: Wizards. No Commons photo exists, so the Basketball-Reference photo stays.

**Mask review.**
- Two contact sheets were drawn on the live preview with the real photos, using the site's own placement at card size:
  the 96 most-played masked seasons, and every action-photo and older-format Basketball-Reference mask (129).
- Seven outlines failed: background left around raised arms, or the player never separated. These are Corliss
  Williamson, Robert Horry, Lindsey Hunter, Rick Fox, Jeff McInnis, Ron Mercer and Tony Delk.
- Those seven are now marked `keep_background` in `portrait_masks.json`. They're shown uncut and cropped around the face,
  like Kidd's Nets photo.
- The rest read as clean cut-outs: same head size, shoulders to the bottom edge. They're unchanged.

## Consistency rule (Dec 3 2026, evening)

Owner's rule: **visual consistency within a component matters more than absolute photo accuracy.**
`rankCandidates` now ranks by portrait class first (`portraitClass`):
1. **preferred:** an NBA or ESPN studio cut-out;
2. **acceptable:** a Basketball-Reference studio headshot drawn through its reviewed mask;
3. **fallback:** any game photo (every Commons photo, Basketball-Reference action shots), a photo kept with its
   background, or an unmasked photo.

Within a class, the order is: the season's own team, then the same franchise, then an unknown team, then another team.
A photo too small for its frame goes after a sharp one of the same rank.

**Effects:**
- A player shows the same class in heroes and cards.
- Every featured homepage season (both matchup pairs and the five) gets a studio cut-out. So do LeBron, Chris Paul,
  Derrick Rose, Kevin Durant and Jason Kidd.
- The era photos above stay available as fallbacks for players with no studio portrait.

**Pairs.** In Compare and the homepage matchups, if either side ends up with a fallback photo, both sides switch to
matching framed cards.

**Jerseys.** The jersey can now be from another season (LeBron's Cavaliers seasons show his current headshot). The
team and season on screen always come from the data.
