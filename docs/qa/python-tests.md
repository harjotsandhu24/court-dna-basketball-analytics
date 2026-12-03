# Python tests: what they need and how to run them fully

Release audit, Dec 3 2026.

## Result in this checkout

`python3 -m pytest -q`: **190 passed, 23 skipped, 13 failed, 18 errors**.

- The 31 failures and errors are all `FileNotFoundError` for source files kept out of git.
  Unchanged `main` fails the same 31 tests (the set was compared name by name).
- The 23 skips are tests that skip themselves when the same inputs are absent.
- `python3 scripts/check_pipeline_inputs.py` lists each input, whether it's present, and whether it's the
  exact file the shipped data was built from (SHA-256).

**The production site doesn't depend on any of these files.** `app/`, `lib/` and `components/` read no local
files at runtime; pages read `public/data/` (committed, unchanged vs `main`) and the live source.

## The missing inputs

| Input | Where it comes from | Exact version | Tests |
|---|---|---|---|
| `raw/*.csv` (22 CSVs) | Kaggle, Sumitro Datta, "NBA Stats (1947-present)", CC0 | archive sha256 `5be35c28…4917f`; per-file sha256 of the 12 used in `public/data/meta.json` | `test_pipeline`, `test_honors_stage` (17 skips), `test_sim_model` (4 skips, 1 failure), `test_shot_bands` |
| `data/*.csv, *.json` | Rebuilt from the CSVs by `analysis/step1`–`step5` | — | `test_pipeline`, `test_shot_bands` |
| `raw/shots/shotdetail.parquet` | Hugging Face `cdechoch/nba-data-archive` | sha256 `da631036…a376`, 64,300,730 bytes | `test_shot_locations` |
| `raw/sim/download/*` | GitHub (shufinskiy/nba_data and others) | sha256 per file in `docs/model/source_log.json` | `test_sim_model` |

### What was tried during the audit

- **Sim downloads:** reproduced. All 85 files were re-downloaded from GitHub, all 85 match their logged
  checksums, and the checksum test now passes instead of skipping.
- **Kaggle and Hugging Face:** both are blocked by the audit environment's network proxy (HTTP 403).
- **Public GitHub copies of the Kaggle CSVs:** found, but none match.
  - The only copy that includes 2025-26 (`nickth3man/nba_hub`) is a different export: `Player Season Info.csv`
    sha256 `56a3e306…` vs the validated `2191b45b…`.
  - Running the pipeline on it would test numbers the site doesn't ship, so it wasn't used.

## Running the full suite (any machine with Kaggle access)

```bash
# 1. Kaggle archive, the version with sha256 5be35c28...4917f
python3 scripts/prepare_raw.py /path/to/archive.zip --verify-checksum

# 2. Rebuild the intermediates. Steps 1-5 write only data/; don't run step 6 here (it writes public/data/).
cd analysis && for s in 1_validate_source 2_build_canonical 3_features_traits 4_archetypes 5_galaxy_pca; do python3 step$s.py; done && cd ..

# 3. Shot Parquet (sha256 da631036...a376). shot_import also exports, so check public/data stays unchanged.
python3 analysis/shot_import.py --parquet /path/to/shotdetail.parquet
git diff --quiet -- public/data || echo "public/data changed: stop and investigate"

# 4. Check, then test
python3 scripts/check_pipeline_inputs.py && python3 -m pytest -q
```

If `check_pipeline_inputs.py` reports **DIFFERENT FILE**, the inputs are from another export. Don't treat
results from that run as release evidence.
