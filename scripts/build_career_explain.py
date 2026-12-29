"""
Measured statistics behind the archetype explanations (Phase 2 statistical-accuracy review, Dec 10).

Each archetype condition is a Playing Style rating built from measured inputs (analysis/step3_features_traits.py):
  Scoring            points per 100 possessions + usage rate
  Efficiency         true shooting %
  Playmaking         assist rate (75%) and turnover rate (25%, lower is better)
  Rebounding         total rebound rate
  Defensive Activity steal rate + block rate
  Rim Pressure       share of shots within 3 ft + free-throw rate
  Perimeter Profile  share of shots from three + average shot distance
The card states those inputs themselves, each with its rank among the same season's eligible players, so a rank always
belongs to the metric it is printed next to. Per-game box-score numbers are kept only as labelled context.

For every player-season in public/data/seasons/*.json this writes public/data/career_explain/{player_id}.json:
  { "<season>": { "<stat>": [value, rank, of, tied], ... } }
  rank: among that season's eligible players (500+ minutes and 20+ games -- the Playing Style reference group), highest
  value first (turnover rate: lowest first, since fewer is better), ties share a rank; rank/of/tied are null for a
  player outside that group (he is never ranked). A stat with no measured value is omitted.

It also writes public/data/season_averages.json: {"<season>": {"n": eligible players, "<stat>": mean, ...}}, the
ARITHMETIC MEAN of each stat over that season's eligible players (each player counts once, unweighted by minutes or
attempts; a traded player's full-season row). This is the "eligible-player average" the site shows: not a median,
not the 50th percentile, and not a league-wide aggregate (league totals would weight players by playing time).

Sources are the pipeline's own CSVs (sumitrodatta/bball-reference-datasets at the commit recorded in meta.json), joined
with the pipeline's traded-player rule (the 2TM/3TM/... aggregate row when present). Advanced.csv and Player
Shooting.csv are checked against meta.json's checksums; every input is also checked by tests/archetypeFan.test.ts,
which re-standardizes it and requires it to reproduce the stored feature vector for every player-season.
The analytics, percentiles and archetypes are not touched.

Usage: python3 scripts/build_career_explain.py /path/to/Data   (folder holding Advanced.csv, Per 100 Poss.csv,
       Player Shooting.csv)
"""
import csv
import hashlib
import json
import os
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")
MIN_MP, MIN_G = 500, 20

# stat key -> (source file, column)
SOURCE = {
    "pts100": ("Per 100 Poss.csv", "pts_per_100_poss"),
    "usg": ("Advanced.csv", "usg_percent"),
    "ts": ("Advanced.csv", "ts_percent"),
    "ast_pct": ("Advanced.csv", "ast_percent"),
    "tov_pct": ("Advanced.csv", "tov_percent"),
    "trb_pct": ("Advanced.csv", "trb_percent"),
    "stl_pct": ("Advanced.csv", "stl_percent"),
    "blk_pct": ("Advanced.csv", "blk_percent"),
    "ftr": ("Advanced.csv", "f_tr"),
    "rim": ("Player Shooting.csv", "percent_fga_from_x0_3_range"),
    "three": ("Player Shooting.csv", "percent_fga_from_x3p_range"),
    "dist": ("Player Shooting.csv", "avg_dist_fga"),
}
LOWER_IS_BETTER = {"tov_pct"}
# per-game context from the exported record
BOX = {"pts": "pts", "ast": "ast", "trb": "trb", "stl": "stl", "blk": "blk"}


def num(v):
    try:
        return None if v in ("", "NA", None) else float(v)
    except ValueError:
        return None


def canonical_rows(path):
    rows = defaultdict(list)
    for r in csv.DictReader(open(path)):
        if r["lg"] == "NBA":
            rows[(r["player_id"], int(r["season"]))].append(r)
    out = {}
    for k, rs in rows.items():
        agg = [r for r in rs if r["team"][:1].isdigit() and r["team"].endswith("TM")]
        if agg or len(rs) == 1:
            out[k] = (agg or rs)[0]
    return out


def main(src):
    sums = json.load(open(os.path.join(DATA, "meta.json")))["source_checksums"]
    tables = {}
    for f in sorted({f for f, _ in SOURCE.values()}):
        p = os.path.join(src, f)
        if f in sums and hashlib.sha256(open(p, "rb").read()).hexdigest() != sums[f]:
            sys.exit(f"{f} doesn't match the pipeline source checksum in meta.json")
        tables[f] = canonical_rows(p)

    per_player = defaultdict(dict)
    averages = {}
    seasons = sorted(int(f[:-5]) for f in os.listdir(os.path.join(DATA, "seasons")) if f.endswith(".json"))
    for season in seasons:
        recs = json.load(open(os.path.join(DATA, "seasons", f"{season}.json")))
        vals = {}
        for r in recs:
            v = {}
            for k, (f, col) in SOURCE.items():
                row = tables[f].get((r["player_id"], season))
                x = num(row[col]) if row else None
                if x is not None:
                    v[k] = x
            for k, col in BOX.items():
                if r["basic"].get(col) is not None:
                    v[k] = r["basic"][col]
            vals[r["player_id"]] = v
        elig = [r["player_id"] for r in recs if (r.get("mp") or 0) >= MIN_MP and (r.get("g") or 0) >= MIN_G]
        pools = {k: sorted((vals[e][k] for e in elig if k in vals[e]), reverse=True) for k in list(SOURCE) + list(BOX)}
        eligible = set(elig)
        averages[str(season)] = {"n": len(elig), **{k: round(sum(v) / len(v), 6) for k, v in pools.items() if v}}
        for r in recs:
            pid = r["player_id"]
            row = {}
            for k, x in vals[pid].items():
                if pid in eligible:
                    pool = pools[k]
                    rank = 1 + sum(1 for y in pool if (y < x - 1e-9 if k in LOWER_IS_BETTER else y > x + 1e-9))
                    tied = sum(1 for y in pool if abs(y - x) <= 1e-9) > 1
                    row[k] = [x, rank, len(pool), tied]
                else:
                    row[k] = [x, None, None, None]
            per_player[pid][str(season)] = row

    d = os.path.join(DATA, "career_explain")
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):
        os.remove(os.path.join(d, f))
    for pid, rows in per_player.items():
        json.dump(rows, open(os.path.join(d, f"{pid}.json"), "w"), separators=(",", ":"))
    json.dump(averages, open(os.path.join(DATA, "season_averages.json"), "w"), separators=(",", ":"))
    print(f"{sum(len(v) for v in per_player.values())} player-seasons, {len(per_player)} players")


if __name__ == "__main__":
    main(sys.argv[1])
