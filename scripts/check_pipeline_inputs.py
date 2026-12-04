"""Report which inputs the Python test suite needs, whether they are present, and whether they are the
exact files the shipped data was built from.

The production site reads only public/data/ and the live source; none of these inputs ships. They are kept
out of git (see .gitignore and docs/qa/python-tests.md). Without them, 31 pipeline tests fail with
FileNotFoundError and 23 skip (on main and on this branch alike; 24 without the sim download cache).

Usage:  python3 scripts/check_pipeline_inputs.py          (exit 0 when every input is present and verified)
"""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    meta = json.loads((ROOT / "public/data/meta.json").read_text())
    rows = []  # (group, path, expected sha or None, needed by)

    # 1. Kaggle CSVs (scripts/prepare_raw.py archive.zip --verify-checksum, archive sha256 5be35c28...).
    for name, want in meta["source_checksums"].items():
        rows.append(("Kaggle archive", f"raw/{name}", want, "test_pipeline, test_honors_stage, test_sim_model, test_shot_bands"))
    rows.append(("Kaggle archive", "raw/Team Summaries.csv", None, "test_sim_model, test_pipeline"))

    # 2. Pipeline intermediates, rebuilt from 1 by analysis/step1..step5 (never written to public/data by those steps).
    for name in ["source_manifest.json", "canonical_player_seasons.csv", "with_archetypes.csv", "galaxy_coords.json"]:
        rows.append(("analysis/step1-5", f"data/{name}", None, "test_pipeline, test_shot_bands"))

    # 3. Shot Parquet and its summary (analysis/shot_import.py --parquet ...).
    rows.append(("Shot Parquet", "raw/shots/shotdetail.parquet", "da631036eeaa78d9854f67c900139cfd45735eb5c97534ebfe34c895beb8a376", "test_shot_locations"))
    rows.append(("Shot Parquet", "data/shot_location_summary.json", None, "test_shot_locations, test_pipeline"))

    # 4. Sim download cache (GitHub; fetch and verify against docs/model/source_log.json).
    log = json.loads((ROOT / "docs/model/source_log.json").read_text())
    for s in log["sources"]:
        rows.append(("Sim downloads", f"raw/sim/download/{s['file']}", s["sha256"], "test_sim_model"))

    missing = mismatched = 0
    by_group = {}
    for group, rel, want, needed in rows:
        p = ROOT / rel
        if not p.exists():
            status = "missing"; missing += 1
        elif want and sha256(p) != want:
            status = "DIFFERENT FILE"; mismatched += 1
        else:
            status = "ok" if want else "present"
        by_group.setdefault(group, []).append((rel, status, needed))

    for group, items in by_group.items():
        ok = sum(s in ("ok", "present") for _, s, _ in items)
        print(f"\n{group}: {ok}/{len(items)} present")
        for rel, status, needed in items:
            if status not in ("ok", "present") or len(items) <= 14:
                print(f"  {status:15} {rel}  ({needed})")
    print(f"\n{missing} missing, {mismatched} not the validated file.")
    if mismatched:
        print("A different file means a different source export: tests would check numbers the site does not ship.")
    return 0 if not (missing or mismatched) else 1


if __name__ == "__main__":
    sys.exit(main())
