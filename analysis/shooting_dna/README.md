# Shooting DNA research scripts (not part of the app)

Kept so every number in the decision records can be reproduced. The app's frozen method lives in
`scripts/build_shot_patterns.py`; these scripts are the research that led to it and later checks.

- `phase_b/`: Dec 15 scratch pipeline. `load.py` decodes every shot file into `/tmp/sdna/seasons.pkl`; `prep.py` builds
  the pool (qualified, 200+ shots) and split halves; `feat.py`/`methods.py` the candidate representations; `t8.py` the
  tuning/held-out split (crc32("phaseB"+id) % 10 < 6) and frozen weights; `t9.py` calibration; `t13.py` extra spatial
  features and assisted shares; `t15.py` explanation prototype; `games27.py` the 2026-27 per-game shots (needs the
  current-season parquet); `blind2.py` the blinded review packet.
- `game_shooting/`: Game Shooting DNA calibration (kappa chosen on half the players, checked on the other half).
- `star_search/`: Dec 16 star-to-star search with the frozen engine (`search.py`, `shortlist.py`), shot-chart sheets
  (`render.py`) and the shortlist page (`page.py`). Star status picks which results to look at; it never enters a
  calculation.
- `dec17_research/`: Dec 17 custom-pair scoring, season-to-date matches and equal-shot season starts (see its README).
- `dec16_research/r.py`: last 5/10/20-game windows, assisted-share validation (paired bootstrap), Across Eras at 600+.

Paths point at `/tmp/sdna` scratch files; rerun `phase_b/load.py` and `phase_b/prep.py` first. See
`docs/shooting-dna-phase-c.md` for the frozen method and results.
