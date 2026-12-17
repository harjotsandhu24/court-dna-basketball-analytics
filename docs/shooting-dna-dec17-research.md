# Shooting DNA research, Dec 17 2026: custom pairs, season-to-date matches, season starts

Research only, awaiting the owner's review. Nothing here is implemented, and the frozen Shot Patterns model is
unchanged. Reproduce with `analysis/shooting_dna/dec17_research/` (see its README). Held-out players are those outside
the Phase B tuning split (`crc32("phaseB"+id) % 10 >= 6`). Current-season examples are in the owner's review packet,
not in the repository.

## 1. Scoring any two completed seasons with the frozen model
- **Reproduction:** the research code rebuilds the published pool (8,990 seasons), the 101 quantiles (largest
  difference 5e-7) and a published match (Kobe 2012-13 → Booker, 97.9).
- **What the percentile means:** a season pair is scored against how far players usually move from one season to their
  next (F = held-out-checked distribution of adjacent-season distances). That definition does not depend on how the pair
  was chosen, so any two pool seasons can be scored without changing weights, features or calibration.
- **Calibration on held-out adjacent pairs:** n = 2,792; deciles 9.0–10.9%, which passes the 8–12% bar.
  - **By era:** most deciles are 7.3–13.5% (about 540–790 pairs per era), so some eras fall outside the bar.
  - **Across the 2013-14 recording change:** n = 97; median 54.8 against 47.6 for other pairs. The sample is small and
    the result is inconclusive.
- **The problem for custom pairs:** random pairs of different players' 300+ shot seasons score near zero.
  - Medians: same season 0.8, same era 0.7, across eras 0.4.
  - Pairs scoring 90 or more: 0.05% same era, 0.01% across eras.
  - Named examples: Kobe 2005-06 vs Jordan 1997-98 scores 1.6; Curry 2015-16 vs Lillard 2019-20 7.2; Durant 2013-14 vs
    Nowitzki 2006-07 1.6; Tatum vs Edwards 2024-25 54.2.

  A frozen percentile is defined for these pairs, but shown to fans it reads as "almost nothing alike" for nearly every
  comparison. The frozen scale is built to grade closest matches, not arbitrary pairs.
- **Alternative reference** (not frozen; would need approval): place the same distance among random pairs.
  - Same era: Tatum–Edwards 2024-25 is closer than 99.3% of random pairs.
  - Across eras: Curry–Lillard 94.8%, Kobe–Jordan 83.0%, Durant–Nowitzki 82.8%.
  - Cross-era pairs are systematically farther apart, so this reference must be era-aware. That is the same era-drift
    issue that keeps Across Eras deferred.

**Recommendation:** custom comparisons should be descriptive (where, how often, how well). Show the frozen shooting
percentile only when one season is the other's listed closest or next-closest match. Any new score for custom pairs
needs its own validated reference and owner approval.

## 2. Season-to-date matches ("Who has he shot like this season?")
- **Method:** a player's first k shots are compared with every completed pool season (other players only), using frozen
  features. Partial-season minutes come from the full-season shooting rate.
- **Measured against the season's final answer** (held-out, 1,166 queries; 857 at 600 shots, 491 at 800):

| shots so far | top-1 = final top-1 | top-3 overlap | final top-1 inside top-5 | median top-1 percentile (frozen F) |
|---|---|---|---|---|
| 100 | 10.8% | 0.19 | 32.5% | 20.3 |
| 200 | 21.2% | 0.31 | 53.6% | 41.3 |
| 300 | 31.0% | 0.41 | 68.4% | 56.7 |
| 400 | 39.4% | 0.51 | 77.9% | 64.8 |
| 500 | 48.3% | 0.58 | 86.6% | 70.5 |
| 600 | 52.5% | 0.64 | 90.4% | 75.0 |
| 800 | 61.7% | 0.70 | 95.3% | 80.3 |

- **Calibration:** the completed-season F mis-states partial seasons. At 100–300 shots the frozen percentiles are far
  too low (61.7% of held-out pairs land in the bottom decile at 100 shots); at 800 they run too high.
- **A separate partial-season calibration** (F_k, built from tuning players' first-k shots against their own adjacent
  season) passes on held-out players: deciles 8.3–12.4% at 100–500 shots, and 7.4–12.2% at 600–800 with smaller samples.
- **Conclusion:** completed and partial seasons need different calibration.
- **Reliability:** a single closest season is unstable until late in the season; it matches the final answer about half
  the time at 500 shots. The final closest season is inside a top-5 list 87% of the time at 500 shots and 90% at 600.
- **Recommendation for review:** minimum 500 located shots; show a short list (top 3–5) rather than a single answer; use
  the partial-season calibration; label it "So far this season". Under 500 shots, show "Not enough shots yet to find a
  reliable match." Shooting-only comparisons need no Style Match qualification gate (the 265-player gate is untouched),
  so rookies can be queried once identity access exists.

## 3. Season starts ("Who started a season like him?")
- **What was possible:** only equal-shot starts (his first k shots against other seasons' first k shots). Historical
  files keep chronological order but have no game boundaries or minutes, so equal-games and equal-minutes starts cannot
  be built or validated here.
- **Stability:** the closest start stays the same after 100 more shots only 34.5% of the time at 300 shots, 50.0% at 500
  and 61.9% at 800.
- **Signal:** a player's own adjacent-season start is inside the nearest 1% only 62–69% of the time at 300–800 shots,
  against 99%+ for full seasons.
- **Calibration:** a start-specific calibration passes (deciles 8.0–12.0% at 100–600 shots); the frozen F does not.
- **Recommendation:** do not ship season starts yet. The signal is weak and the closest start keeps changing. Revisit
  after re-importing the raw shot file with game ids, which would allow equal-games and equal-minutes tests and
  injury/trade checks.

## 4. Real-data notes (data through Dec 16, 2026)
Located shots for 487 players. Of the requested players, Curry (235 shots, 14 games), Edwards (104, 4 games) and
Cunningham (274) are under 300 shots. Under the recommended 500-shot rule, Jokić (419), Giannis (423), Maxey (445) and
Tatum (487) are also not ready; Dončić (559), Gilgeous-Alexander (590), Wembanyama (577) and Brunson (567) are. Several
closest seasons are weak (Dončić's best is about the 17th percentile on the partial-season scale), which is reported as
it is, never forced. Full tables and shot charts: the owner's review packet.
