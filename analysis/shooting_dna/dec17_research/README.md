# Dec 17 research: custom pairs, season-to-date matches and season starts (not part of the app)

Owner brief of Dec 17, Part C and §6. Research only: nothing here changes the frozen Shot Patterns model or the app.

Run in order (scratch outputs go to /tmp/sdna; nothing is written to public/):

1. `python3 ../phase_b/load.py` — decodes every historical shot file into `/tmp/sdna/seasons.pkl`.
2. Download the 2026-27 llimllib files used by the app:
   `curl -o /tmp/live27/game_events.parquet https://basketball-data.billmill.org/nba/stats/game_events/season=2027/data.parquet`
   and the same for `player_game_logs`.
3. `python3 check0.py` — proves the research features reproduce the published pool (8,990), the 101 quantiles (max
   difference 5e-7) and a published match (Kobe 2012-13 → Booker 97.9).
4. `python3 pairwise.py` — any-pair scoring: held-out calibration by era and across the 2013-14 recording change, random
   pairs, named custom pairs, and an era-aware random-pair reference (not part of the frozen model).
5. `python3 partial.py` — season-to-date (first k shots vs completed seasons) and equal-shot season starts, k = 100…800,
   held-out players; writes partial-season quantiles `/tmp/sdna/d17_qk_<k>.npy` (seasons) and `d17_qs_<k>.npy` (starts).
6. `python3 live27.py` then `python3 examples.py` — real 2026-27 examples through the data cutoff.
7. `python3 render.py` — shot-chart sheets for the report.

Limitations built into the data: historical shot files keep chronological order (GAME_ID, GAME_EVENT_ID) but carry no
game boundaries or minutes, so historical opening stretches can only be cut by shots; partial-season minutes are
estimated from the full-season shooting rate. Equal-games and equal-minutes starts need the raw source re-imported with
game ids (raw/shots is not in this workspace; huggingface.co is not reachable from it). Results: `docs/shooting-dna-dec17-research.md`.
