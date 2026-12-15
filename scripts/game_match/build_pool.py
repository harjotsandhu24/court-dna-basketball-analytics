"""
Builds lib/gameMatch/pool.json: the raw (unstandardized) season values of the 12 COURT DNA style features for every
qualified historical player-season (the same 10,121 rows as public/data/similarity_pool.json), plus each season's
mean and standard deviation over that pool.

Why raw values: the game-to-season resemblance (lib/gameMatch/) has to put one game and a season on the same scale,
and a single game's rates must be standardized against an era's distribution. The frontend data only carries the
z-scores, so the raw values are re-read from the same Basketball-Reference export the historical model was built from
(Sumitro Datta's dataset; Advanced, Per 100 Poss and Player Shooting tables) and checked against the stored z-scores:
the rebuilt season standardization (winsorized at the 1st/99th percentile, as analysis/step3 does) must reproduce
the stored z-scores (99th percentile |dz| <= 0.02), or the build fails.

Usage: python3 scripts/game_match/build_pool.py /path/to/bball-reference-datasets/Data
"""
import csv, json, math, os, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = sys.argv[1]
FEATURES = ["pts_per_100_poss", "usg_percent", "ts_percent", "f_tr", "avg_dist_fga", "percent_fga_from_x0_3_range",
            "percent_fga_from_x3p_range", "ast_percent", "tov_percent", "trb_percent", "stl_percent", "blk_percent"]
TABLE = {"pts_per_100_poss": "Per 100 Poss.csv", "avg_dist_fga": "Player Shooting.csv",
         "percent_fga_from_x0_3_range": "Player Shooting.csv", "percent_fga_from_x3p_range": "Player Shooting.csv"}

def read(name):
    rows = defaultdict(list)
    with open(os.path.join(SRC, name), newline="") as f:
        for r in csv.DictReader(f):
            if r["lg"] != "NBA":
                continue
            rows[(r["player_id"], int(r["season"]))].append(r)
    return rows

def canonical(rows):
    agg = [r for r in rows if r["team"] in ("TOT",) or (len(r["team"]) == 3 and r["team"][0].isdigit() and r["team"].endswith("TM"))]
    return agg[0] if agg else (rows[0] if len(rows) == 1 else None)

tables = {n: read(n) for n in ["Advanced.csv", "Per 100 Poss.csv", "Player Shooting.csv"]}
pool = json.load(open(os.path.join(ROOT, "public/data/similarity_pool.json")))
teams = {}
for season in range(1997, 2027):
    for r in json.load(open(os.path.join(ROOT, f"public/data/seasons/{season}.json"))):
        teams[(r["player_id"], season)] = r["team"]

out, missing = [], []
for e in pool:
    key = (e["player_id"], e["season"])
    vals = []
    for feat in FEATURES:
        rows = tables[TABLE.get(feat, "Advanced.csv")].get(key)
        r = canonical(rows) if rows else None
        v = r.get(feat) if r else None
        vals.append(float(v) if v not in (None, "", "NA") else None)
    if any(v is None for v in vals):
        missing.append(key)
    out.append((e, vals))

# Rebuild the historical standardization exactly as analysis/step3 does it (per season, reference = the qualified pool:
# winsorize at the 1st/99th percentile, then mean and population standard deviation of the clipped values) and check
# the rebuilt z-scores against the stored ones.
import numpy as np
WL, WU = 0.01, 0.99
by_season = defaultdict(list)
for e, vals in out:
    by_season[e["season"]].append((e, vals))
stats, worst, diffs = {}, 0.0, []
for season, items in sorted(by_season.items()):
    lo_l, hi_l, means, sds = [], [], [], []
    for j, feat in enumerate(FEATURES):
        xs = np.array([v[j] for _, v in items if v[j] is not None], dtype=float)
        lo, hi = np.quantile(xs, WL), np.quantile(xs, WU)
        c = np.clip(xs, lo, hi)
        m, sd = c.mean(), c.std(ddof=0)
        lo_l.append(round(float(lo), 6)); hi_l.append(round(float(hi), 6)); means.append(round(float(m), 6)); sds.append(round(float(sd), 6))
        for e, v in items:
            if v[j] is None or e["vector"].get(feat) is None:
                continue
            z = (min(max(v[j], lo), hi) - m) / sd
            d = abs(z - e["vector"][feat])
            diffs.append(d)
            worst = max(worst, d)
    stats[season] = {"lo": lo_l, "hi": hi_l, "mean": means, "sd": sds, "n": len(items)}
diffs = np.array(diffs)
p99 = float(np.quantile(diffs, 0.99))
if p99 > 0.02:
    sys.exit(f"rebuilt z-scores differ from the stored ones: 99th percentile |dz| = {p99:.4f} > 0.02")
rows = [[e["player_id"], e["season"], teams.get((e["player_id"], e["season"]), ""), e["player"], e["pos_group"], e["archetype"], *[None if v is None else round(v, 4) for v in vals]] for e, vals in out]
os.makedirs(os.path.join(ROOT, "lib/gameMatch"), exist_ok=True)
json.dump({
    "note": "Raw season values of the 12 style features for the qualified historical pool, re-read from the Basketball-Reference export the historical model was built on and verified against the stored z-scores (built by scripts/game_match/build_pool.py).",
    "features": FEATURES,
    "verification": {"median_abs_dz": round(float(np.median(diffs)), 6), "p99_abs_dz": round(p99, 6), "max_abs_dz": round(worst, 6), "rows": len(rows), "rows_missing_a_value": len(missing)},
    "seasons": stats,
    "rows": rows,
}, open(os.path.join(ROOT, "lib/gameMatch/pool.json"), "w"), separators=(",", ":"))
print("rows", len(rows), "missing", len(missing), missing[:5], "median dz", float(np.median(diffs)), "p99", p99, "max", worst)
