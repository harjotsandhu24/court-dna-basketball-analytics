"""
Independent check of every eligible-player average and rank the site shows (owner, Phase 2 final review, Dec 10).

Recomputes, straight from the pipeline's raw source CSVs (sumitrodatta/bball-reference-datasets at the commit recorded
in public/data/meta.json) and with its own code (pandas, not scripts/build_*.py):
  - each season's eligible players: 500+ minutes and 20+ games, NBA, traded players counted once by their 2TM/3TM row;
  - the arithmetic mean of every measured statistic over them (public/data/season_averages.json);
  - the average PPG behind Career Explorer's markers (public/data/season_benchmarks.json, mean_ppg);
  - every eligible player's value and rank (public/data/career_explain/*.json), ties shared, turnover rate fewest-first.
Also confirms the benchmark is a mean and differs from the median where they differ.

Usage: python3 docs/qa/verify_stats.py /path/to/Data
"""
import json, sys
from pathlib import Path
import pandas as pd

SRC = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "public" / "data"
COLS = {
    "pts100": ("Per 100 Poss.csv", "pts_per_100_poss"), "usg": ("Advanced.csv", "usg_percent"), "ts": ("Advanced.csv", "ts_percent"),
    "ast_pct": ("Advanced.csv", "ast_percent"), "tov_pct": ("Advanced.csv", "tov_percent"), "trb_pct": ("Advanced.csv", "trb_percent"),
    "stl_pct": ("Advanced.csv", "stl_percent"), "blk_pct": ("Advanced.csv", "blk_percent"), "ftr": ("Advanced.csv", "f_tr"),
    "rim": ("Player Shooting.csv", "percent_fga_from_x0_3_range"), "three": ("Player Shooting.csv", "percent_fga_from_x3p_range"),
    "dist": ("Player Shooting.csv", "avg_dist_fga"),
    "pts": ("Player Per Game.csv", "pts_per_game"), "ast": ("Player Per Game.csv", "ast_per_game"), "trb": ("Player Per Game.csv", "trb_per_game"),
    "stl": ("Player Per Game.csv", "stl_per_game"), "blk": ("Player Per Game.csv", "blk_per_game"),
}
LOWER = {"tov_pct"}
n, fails = 0, []


def ok(name, cond, detail=""):
    global n
    n += 1
    if not cond:
        fails.append(f"{name} -- {detail}")


def canonical(df):
    df = df[df["lg"] == "NBA"].copy()
    agg = df["team"].astype(str).str.match(r"^\d+TM$")
    multi = df.groupby(["player_id", "season"])["team"].transform("count") > 1
    return df[agg | ~multi].drop_duplicates(["player_id", "season"]).set_index(["player_id", "season"])


tables = {f: canonical(pd.read_csv(SRC / f, low_memory=False)) for f in {f for f, _ in COLS.values()}}
tot = canonical(pd.read_csv(SRC / "Player Totals.csv", low_memory=False))  # minutes and games: who is eligible
avgs = json.loads((DATA / "season_averages.json").read_text())
bm = json.loads((DATA / "season_benchmarks.json").read_text())
explain = {p.stem: json.loads(p.read_text()) for p in (DATA / "career_explain").glob("*.json")}

for season in range(1997, 2027):
    recs = json.loads((DATA / "seasons" / f"{season}.json").read_text())
    ids = [r["player_id"] for r in recs]
    t = tot.reindex([(i, season) for i in ids])
    elig = [i for i, (mp, g) in zip(ids, zip(t["mp"], t["g"])) if mp >= 500 and g >= 20]
    site_elig = [r["player_id"] for r in recs if r["mp"] >= 500 and r["g"] >= 20]
    ok(f"{season}: eligible players match the source totals", sorted(elig) == sorted(site_elig), (len(elig), len(site_elig)))
    ok(f"{season}: averages file counts the same group", avgs[str(season)]["n"] == len(elig))
    for key, (f, col) in COLS.items():
        tab = tables[f]
        vals = {i: float(tab.at[(i, season), col]) for i in elig if (i, season) in tab.index and pd.notna(tab.at[(i, season), col])}
        mean = sum(vals.values()) / len(vals)
        ok(f"{season} {key}: arithmetic mean of {len(vals)} eligible players", abs(avgs[str(season)][key] - mean) < 1e-5, (avgs[str(season)][key], mean))
        if key == "pts":
            ok(f"{season}: Career Explorer's average PPG is the mean, rounded", abs(bm[str(season)]["mean_ppg_exact"] - mean) < 1e-5 and abs(bm[str(season)]["mean_ppg"] - round(mean + 1e-9, 1)) < 0.051, (bm[str(season)], mean))
        for i, v in vals.items():
            st = explain[i][str(season)].get(key)
            better = sum(1 for x in vals.values() if (x < v - 1e-9 if key in LOWER else x > v + 1e-9))
            tied = sum(1 for x in vals.values() if abs(x - v) <= 1e-9) > 1
            ok(f"{season} {key} {i}: value and rank", st is not None and abs(st[0] - v) < 1e-6 and st[1] == better + 1 and st[2] == len(vals) and st[3] == tied, (st, v, better + 1, len(vals), tied))
    # the mean is not the median relabelled
    pts = sorted(float(tables["Player Per Game.csv"].at[(i, season), "pts_per_game"]) for i in elig)
    med = (pts[len(pts) // 2] + pts[(len(pts) - 1) // 2]) / 2
    ok(f"{season}: benchmark is not the median ({med:.2f})", abs(bm[str(season)]["mean_ppg_exact"] - med) > 0.05)

print(f"{n - len(fails)}/{n} checks passed")
for f in fails[:20]:
    print("FAIL", f)
sys.exit(1 if fails else 0)
