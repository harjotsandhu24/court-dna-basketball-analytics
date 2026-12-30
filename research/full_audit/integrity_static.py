"""
Data integrity audit, historical files (research only).
  * one row per (player, season); canonical traded-season rows; qualification flags agree with minutes and games
  * missing values: per feature, and whether a missing feature was silently treated as average (0) in a percentile
  * standardized vectors reproduce from raw values (1st/99th winsorize, season mean/sd)
  * located-shot files: attempts vs official FGA, duplicates, files for seasons without a season record
  * player identities: one name per id, ids shared by two names
Usage: python3 research/full_audit/integrity_static.py
"""
import glob, json, os
from collections import Counter, defaultdict
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "research/full_audit/results")
F = ["pts_per_100_poss", "usg_percent", "ts_percent", "f_tr", "avg_dist_fga", "percent_fga_from_x0_3_range", "percent_fga_from_x3p_range", "ast_percent", "tov_percent", "trb_percent", "stl_percent", "blk_percent"]
TRAIT_INPUTS = {"Scoring": ["pts_per_100_poss", "usg_percent"], "Efficiency": ["ts_percent"], "Playmaking": ["ast_percent", "tov_percent"], "Rebounding": ["trb_percent"], "Defensive Activity": ["stl_percent", "blk_percent"], "Rim Pressure": ["percent_fga_from_x0_3_range", "f_tr"], "Perimeter Profile": ["percent_fga_from_x3p_range", "avg_dist_fga"]}
res = {}; rows = []
for f in sorted(glob.glob(os.path.join(ROOT, "public/data/seasons/*.json"))):
    rows += json.load(open(f))
res["season_rows"] = len(rows)
keys = Counter((r["player_id"], r["season"]) for r in rows)
res["duplicate_player_seasons"] = sum(1 for v in keys.values() if v > 1)
bad_q = [(r["player"], r["season"], r["mp"], r["g"], r["qualified"]) for r in rows if bool(r["qualified"]) != (r["mp"] >= 500 and r["g"] >= 20)]
res["qualified_flag_disagreements"] = {"n": len(bad_q), "examples": bad_q[:5]}
res["rows_under_250_minutes"] = sum(1 for r in rows if r["mp"] < 250)
teams = Counter(r["team"] for r in rows)
res["multi_team_rows"] = {k: v for k, v in teams.items() if k.endswith("TM") or k == "TOT"}
# missing features
miss = Counter(); miss_q = Counter(); trait_with_missing = Counter()
for r in rows:
    v = r.get("vector") or {}
    for f in F:
        if not isinstance(v.get(f), (int, float)):
            miss[f] += 1
            if r["qualified"]: miss_q[f] += 1
    for t, ins in TRAIT_INPUTS.items():
        if any(not isinstance(v.get(f), (int, float)) for f in ins) and isinstance((r.get("traits") or {}).get(t), (int, float)):
            trait_with_missing[t] += 1
res["missing_features_all_rows"] = dict(miss); res["missing_features_qualified"] = dict(miss_q)
res["trait_percentile_shown_although_an_input_is_missing"] = dict(trait_with_missing)
ex = [(r["player"], r["season_label"], [f for f in F if not isinstance((r.get("vector") or {}).get(f), (int, float))]) for r in rows if r["qualified"] and any(not isinstance((r.get("vector") or {}).get(f), (int, float)) for f in F)]
res["qualified_rows_with_missing_feature_examples"] = ex[:6]
# reproduce standardized vectors from raw (game-match pool holds the raw values of qualified rows)
gm = json.load(open(os.path.join(ROOT, "lib/gameMatch/pool.json")))
raw = {(r[0], r[1]): r[6:] for r in gm["rows"]}
worst = 0.0; n = 0
for r in rows:
    if not r["qualified"]: continue
    rv = raw.get((r["player_id"], r["season"]))
    if rv is None: continue
    st = gm["seasons"][str(r["season"])]
    for f in F:
        j = gm["features"].index(f); x = rv[j]; z = (r.get("vector") or {}).get(f)
        if x is None or z is None: continue
        zz = (min(max(x, st["lo"][j]), st["hi"][j]) - st["mean"][j]) / st["sd"][j]
        worst = max(worst, abs(zz - z)); n += 1
res["vector_reproduction"] = {"values_checked": n, "max_abs_error": round(worst, 5)}
# names / identities
names = defaultdict(set)
for r in rows: names[r["player_id"]].add(r["player"])
res["ids_with_more_than_one_name"] = [(k, sorted(v)) for k, v in names.items() if len(v) > 1][:10]
byname = defaultdict(set)
for r in rows: byname[r["player"]].add(r["player_id"])
res["names_shared_by_different_ids"] = [(k, sorted(v)) for k, v in byname.items() if len(v) > 1][:12]
# shot files vs official totals
cov = []; orphan = 0; gaps = []
rowkeys = set(keys)
for p in glob.glob(os.path.join(ROOT, "public/data/shots/*/*.json")):
    if p.endswith("manifest.json"): continue
    s = json.load(open(p))
    if (s["player_id"], s["season"]) not in rowkeys: orphan += 1
    if s.get("trusted_fga"):
        g = abs((s.get("attempts") or 0) - s["trusted_fga"]) / s["trusted_fga"]
        cov.append(g)
        if g > 0.02: gaps.append((s["player_id"], s["season"], s.get("attempts"), s["trusted_fga"]))
cov = np.array(cov)
res["shot_files"] = {"files": int(len(cov)), "median_gap": round(float(np.median(cov)), 4), "share_gap_over_2pct": round(float(np.mean(cov > 0.02)), 4), "examples_over_2pct": gaps[:6], "files_without_season_row": orphan}
# FGA in shot_dna vs located attempts (sanity)
json.dump(res, open(os.path.join(OUT, "integrity_static.json"), "w"), indent=1, default=str)
print(json.dumps(res, indent=1, default=str))
