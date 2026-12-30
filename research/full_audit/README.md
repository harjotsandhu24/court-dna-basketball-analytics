# COURT DNA full statistical audit (research only)

Reproducible scripts behind the consolidated audit report. Nothing here changes the site, its data or its models.
Results land in `results/`.

| Script | Feature | Run |
| --- | --- | --- |
| player_dna.py | Player DNA, Compare Players, traits, archetypes | `python3 research/full_audit/player_dna.py` |
| shooting_dna.py | Shooting DNA / Shot Patterns, shot data geometry | `python3 research/full_audit/shooting_dna.py` |
| daily.audit.ts | DNA Daily featured performances, Standouts | `npx vitest run --config research/game_match_audit/vitest.config.ts research/full_audit/daily.audit.ts` |
| player_map.py, player_map_alternatives.py | Player Map | `python3 research/full_audit/player_map.py` |
| career.py | Career Explorer | `python3 research/full_audit/career.py` |
| build_a_five.py | Build a Five | `python3 research/full_audit/build_a_five.py` |
| integrity_static.py, integrity_live.audit.ts, selfmatch.audit.ts | Data integrity | see each file's header |

Game DNA has its own harness in `research/game_match_audit/`. Held-out designs: tuning on odd seasons (or the frozen
tuning players) and testing on even seasons / other players; retrieval targets never contain the item being matched.
