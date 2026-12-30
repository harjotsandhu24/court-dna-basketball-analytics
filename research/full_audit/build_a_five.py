"""
Build a Five audit (research only). The six lineup scores are averages of the selected players' style percentiles.
Question: do they carry information about how real lineups perform? Test on real team-seasons: take each team's five
highest-minute players (a proxy for its main lineup), compute the six shipped lineup scores, and see how well they
predict team win percentage on held-out seasons, against simple baselines. Also checks the "balance" assumptions the
observations make (spacing, multiple ball-dominant creators).
Tuning (fit) = odd seasons, test = even seasons.
Usage: python3 research/full_audit/build_a_five.py
"""
import glob, json, math, os
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "research/full_audit/results")
meta = {}
for f in glob.glob(os.path.join(ROOT, "public/data/seasons/*.json")):
    for r in json.load(open(f)): meta[(r["player_id"], r["season"])] = r
def ncdf(z): return 50 * (1 + math.erf(z / math.sqrt(2)))
DIMS = ["Playmaking", "Perimeter Profile", "Rim Pressure", "Rebounding", "Defensive Activity"]
X, y, S, Xb, Xmin, Xeff = [], [], [], [], [], []
for f in sorted(glob.glob(os.path.join(ROOT, "public/data/sim/teams/*.json"))):
    d = json.load(open(f)); s = d["season"]
    for t in d["teams"]:
        if not t.get("ok"): continue
        five = [meta.get((p, s)) for p, _ in t["players"][:5]]
        if any(m is None or not m.get("traits") for m in five): continue
        row = [np.mean([m["traits"][k] for m in five]) for k in DIMS] + [np.mean([ncdf(m["vector"]["usg_percent"]) for m in five])]
        X.append(row); y.append(t["w"] / (t["w"] + t["l"])); S.append(s)
        Xb.append([np.mean([m["traits"]["Scoring"] for m in five]), np.mean([m["traits"]["Efficiency"] for m in five])])
        # spread-aware features the averages ignore: the weakest shooter and the number of high-usage creators
        Xmin.append([min(m["traits"]["Perimeter Profile"] for m in five), sum(1 for m in five if m["traits"]["Playmaking"] >= 70 and ncdf(m["vector"]["usg_percent"]) >= 70)])
        Xeff.append([np.mean([m["traits"]["Efficiency"] for m in five])])
X, y, S, Xb, Xmin, Xeff = map(np.array, (X, y, S, Xb, Xmin, Xeff))
tr, te = S % 2 == 1, S % 2 == 0
def fit_r2(F):
    A = np.c_[np.ones(len(F)), F]
    b = np.linalg.lstsq(A[tr], y[tr], rcond=None)[0]
    pred = A[te] @ b; ss = ((y[te] - pred) ** 2).sum(); st = ((y[te] - y[tr].mean()) ** 2).sum()
    return round(float(1 - ss / st), 3), [round(float(v), 4) for v in b]
res = {"teams": int(len(y)), "test_teams": int(te.sum())}
res["heldout_r2_win_pct"] = {
    "six lineup scores": fit_r2(X)[0],
    "baseline: avg Scoring + Efficiency percentiles": fit_r2(Xb)[0],
    "baseline: avg Efficiency percentile only": fit_r2(Xeff)[0],
    "six lineup scores + Scoring + Efficiency": fit_r2(np.c_[X, Xb])[0],
    "six lineup scores + weakest shooter + creator count": fit_r2(np.c_[X, Xmin])[0],
}
res["single_score_correlation_with_win_pct"] = {k: round(float(np.corrcoef(X[:, i], y)[0, 1]), 3) for i, k in enumerate(DIMS + ["Ball handling"])}
res["note"] = "Top-5-minute players are a proxy for a team's main lineup; team wins also reflect bench, coaching, health and opponents."
# Observation thresholds: how often each fires on real top-fives (an observation that fires on most teams says little)
obs = {"lots of threes (Perimeter avg >= 65)": np.mean(X[:, 1] >= 65), "fewer rebounds (Rebounding avg < 40)": np.mean(X[:, 3] < 40), "many steals and blocks (Defense avg >= 65)": np.mean(X[:, 4] >= 65), "attacks the basket (Rim avg >= 65)": np.mean(X[:, 2] >= 65), "2+ ball-dominant creators": np.mean(Xmin[:, 1] >= 2)}
res["observation_fire_rate_on_real_top5"] = {k: round(float(v), 3) for k, v in obs.items()}
# does having 2+ ball-dominant creators relate to winning (the observation implies a fit concern)?
res["win_pct_by_creator_count"] = {int(k): round(float(y[Xmin[:, 1] == k].mean()), 3) for k in sorted(set(Xmin[:, 1].astype(int))) if (Xmin[:, 1] == k).sum() >= 10}
json.dump(res, open(os.path.join(OUT, "build_a_five.json"), "w"), indent=1)
print(json.dumps(res, indent=1))
