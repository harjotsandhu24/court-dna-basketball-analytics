# Design review: Charles Liu's guides and the original audit

The guides read were `charles-unslop`, `charles-polish`, `charles-ux-animation`,
`charles-color-analysis` and `charles-design-tips` from
[LemonFace0309/charles-skills](https://github.com/LemonFace0309/charles-skills) (main, Nov 2026).
No Instagram reels were viewed. Renders reviewed: preview at 1440 px, and 390 / 360 / 320 px
phones (screenshots in `docs/screenshots/court-dna-2/`).

**Direction.** Product: a daily NBA edition that leads into thirty seasons of player-style
analysis. Character: exact, nocturnal, a little loud. World: an arena after the game; dark court,
scoreboard numerals, slate court lines. Moment: real numbers drawn with care (the featured
player's season bars with this game lit; the DNA Timeline). Signature: the orange is reserved for
"this one": the selected game, the featured performance, player A.

## Fixed in this pass

| Guide rule | Finding | Fix |
|---|---|---|
| Unslop: sentence case, no tracked uppercase labels | `.text-eyebrow` was uppercase with 0.08em tracking on every historical page | Sentence case, no tracking, 13 px (one CSS change) |
| Unslop: emoji/glyphs become line icons from one set | ☆★ favorites and ⚠ warnings rendered as text glyphs (⚠ becomes emoji on some platforms) | One 16 px line icon set (`components/live/Icons.tsx`), `currentColor` |
| Unslop: no dotted or dashed lines unless the object is perforated | Dashed pregame-average line; dashed selected-game marker on the DNA Timeline | Solid lines, distinguished by color and label. The court's dashed distance guides were left alone: they're specified project behavior |
| UX-animation: hover only on real pointers | `.btn`, `.seg` and linked cards had plain `:hover`, so taps left a sticky hover on phones | Wrapped in `@media (hover: hover) and (pointer: fine)` |
| UX-animation: press scales to 0.97 on the input frame | Buttons nudged 1 px down; segmented controls had no press state | `scale(0.97)` with a 150 ms ease-out return, for `.btn` and `.seg` |
| Design tips #10: align mixed sizes on the baseline | Score rows centered the 18 px score against 14 px names | Baseline alignment, with stars self-centered |
| Design tips #19: empty states get a way forward | An off-day scoreboard said only "No NBA games are scheduled" | Link to the next game day, or the latest results |
| Color analysis: data marks meet 3:1 | "Other games" bars in the featured chart were 2.43:1 on the surface | `#64748b`, 3.83:1 |
| Polish: no layout shift | Player Evolution's follow button sat beside the name and jumped when Anton loaded (CLS 0.246) | Its own row (CLS 0.000) |
| Unslop: no dead band at the largest viewport | The historical home (shown when live data is off) left the right half of 1440 px empty | Two columns: search left, real example comparisons right |
| WCAG 2.2 target size | Player and game links in tables were 17 px tall | 4 px block padding, 25 px tall, same row height |

## Checked and kept

- **Typography.** Anton appears once per screen as the display line (page title, or one big
  number: the featured points, the final score). Body is Inter 14–16 px, labels ≥12–13 px, and
  every number is `tabular-nums`. Hierarchy comes from size and color, with weights 400–600 in
  interface text.
- **Color.**

  | Pair | Contrast |
  |---|---|
  | Ink on canvas | 17.4:1 |
  | Secondary text on canvas | 7.5:1 |
  | Secondary text on raised surface | 6.5:1 |
  | Orange text on canvas | 8.3:1 |
  | Series-B blue on canvas | 9.5:1 |
  | Court lines on court | 3.75:1 |
  | Made dots on court | 12.1:1 |
  | Missed marks on court | 7.9:1 |
  | Selected zone outline | 7.0:1 |
  | Timeline dots | 3.8:1 |

  Status always carries a shape and a word, never color alone.
- **Color-analysis caution.** The guide lists "near-black field with one vermilion accent" among
  the commonest looks of generated pages (Nov 2026). COURT DNA's dark canvas and orange predate
  this project, and the brief requires keeping them. The mitigation is restraint: orange only
  marks the selected or featured item and series A; everything else is neutral.
- **Motion.**

  | Motion | Behavior | Reduced motion |
  |---|---|---|
  | DNA Timeline window change | 200 ms ease-in-out from the drawn values; interruptible | Instant (measured) |
  | Compare bars | 220 ms on a shared axis, no entrance from zero | Instant (measured) |
  | Player Map zoom buttons and reset | 240–260 ms | Instant |
  | Keyboard and scrubbing | Never animated; the selection follows the input frame for frame | — |
  | Live pages on load | No entrance animations | — |

- **Mobile Compare.** Both names stay side by side in the header and in a pinned identity bar.
  There's one court with an A/B switch below 1024 px, and two courts side by side above it.
- **Player Map.** The canvas and coordinates are unchanged. 44 px zoom-in, zoom-out and reset
  controls sit inside the map. Secondary filters collapse on phones, and a list view is the
  non-visual path. The footnote says map distance is a projection and the Style Match score is
  the exact similarity.
- **Shot charts.** The historical court (`ShotDna`) is unchanged and its 111 browser checks pass.
  The current-season court reuses its geometry, colors, zone rule and marker shapes. It has no
  fills: only the active zone's outer boundary, hover-previewed and click-pinned, cleared with
  Escape. The zone list is the keyboard and touch path, and plotted-vs-box-score coverage is
  stated.

## Not changed (noted for later)

- Historical components still use Title Case in a few headings ("Shooting Profile", "Playing
  Style"), and the historical court says "Hover for stats" on touch devices too. They're outside
  this branch's redesign scope, and the existing browser suites assert some of that text.
- The audit's suggested consolidation of player-page honors into a quieter disclosure wasn't
  done; the player page header is unchanged apart from the current-season link.
