"""
Player DNA / Compare Players v2 research (Dec 30, 2026; research only, nothing in the site changes).

Question: does any of equal weights, correlation-aware distance, redundant-feature removal or soft compression make
Style Match find genuinely similar seasons more reliably than production, on data it was not tuned on?

Ground truth (as in research/full_audit/player_dna.py): a player's own next qualified season should rank near the top
among every OTHER player's season. Tuning = odd query seasons, test = even query seasons. The winner is chosen on the
tuning split by mean reciprocal rank (MRR) BEFORE the test split is read, then confirmed on test with a paired
bootstrap against production. A change must beat production on test by a margin whose 95% interval excludes zero,
without making any stratum (era, position, minutes, ordinary/exceptional) clearly worse; otherwise production stays.

Writes research/player_dna_v2/results/compare.json.
"""
import json, os, glob
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "research/player_dna_v2/results"); os.makedirs(OUT, exist_ok=True)
F = ["pts_per_100_poss", "usg_percent", "ts_percent", "f_tr", "avg_dist_fga", "percent_fga_from_x0_3_range",
     "percent_fga_from_x3p_range", "ast_percent", "tov_percent", "trb_percent", "stl_percent", "blk_percent"]
GROUPS = [(0.20, [0, 1]), (0.10, [2]), (0.25, [3, 4, 5, 6]), (0.20, [7, 8]), (0.10, [9]), (0.15, [10, 11])]
def weights(gw, drop=()):
    w = np.zeros(12)
    for g, (_, idx) in zip(gw, GROUPS):
        keep = [i for i in idx if i not in drop]
        for i in keep: w[i] = g / len(keep)
    return w / w.sum()
W_PROD = weights([g for g, _ in GROUPS])
DROP = (1, 4)  # usage (r .95 with scoring rate) and average shot distance (r -.90 / .90 with rim and three shares)

pool = json.load(open(os.path.join(ROOT, "public/data/similarity_pool.json")))
gm = json.load(open(os.path.join(ROOT, "lib/gameMatch/pool.json")))
raw_by = {(r[0], r[1]): r[6:] for r in gm["rows"]}
meta = {}
for f in glob.glob(os.path.join(ROOT, "public/data/seasons/*.json")):
    for r in json.load(open(f)):
        meta[(r["player_id"], r["season"])] = r
rows = [e for e in pool if all(isinstance(e["vector"].get(f), (int, float)) for f in F)]
N = len(rows)
Z = np.array([[e["vector"][f] for f in F] for e in rows])               # production: winsorized 1/99, season-standardized
pid = np.array([e["player_id"] for e in rows]); season = np.array([e["season"] for e in rows])
pos = np.array([e["pos_group"] for e in rows])
mp = np.array([meta[(p, s)]["mp"] for p, s in zip(pid, season)], float)
games = np.array([meta[(p, s)]["g"] for p, s in zip(pid, season)], float)
idx = {(p, s): i for i, (p, s) in enumerate(zip(pid, season))}

# uncapped season-standardized values, and soft compression beyond 2.5 SD (the Game DNA gsr-8 transform)
Zu = np.zeros_like(Z)
for s in np.unique(season):
    m = np.where(season == s)[0]
    R = np.array([[(raw_by.get((pid[i], season[i])) or [None] * 12)[gm["features"].index(f)] for f in F] for i in m], dtype=float)
    assert not np.isnan(R).any()
    Zu[m] = (R - R.mean(0)) / R.std(0)
soft = lambda z, c=2.5: np.where(np.abs(z) <= c, z, np.sign(z) * (c + np.log1p(np.abs(z) - c)))
Zs = soft(Zu)

def whiten(M, w):
    """Correlation-aware: Mahalanobis distance under the weighted covariance (Cholesky of its inverse)."""
    X = M * np.sqrt(w)
    L = np.linalg.cholesky(np.linalg.inv(np.cov(X.T)))
    return X @ L

VARIANTS = {
    "production": (Z, W_PROD),
    "equal weights": (Z, np.ones(12) / 12),
    "redundancy removed (no usage, no avg distance)": (Z, weights([g for g, _ in GROUPS], DROP)),
    "equal weights, redundancy removed": (Z, np.array([0 if i in DROP else 1 for i in range(12)]) / 10),
    "soft compression (production weights)": (Zs, W_PROD),
    "soft compression, equal weights": (Zs, np.ones(12) / 12),
    "soft compression, redundancy removed": (Zs, weights([g for g, _ in GROUPS], DROP)),
    "no cap (production weights)": (Zu, W_PROD),
    "correlation-aware (Mahalanobis, production weights)": (whiten(Z, W_PROD), np.ones(12)),
    "correlation-aware, soft compression": (whiten(Zs, W_PROD), np.ones(12)),
}

pairs_q = [(i, idx[(pid[i], season[i] + 1)]) for i in range(N) if (pid[i], season[i] + 1) in idx]
tune = [p for p in pairs_q if season[p[0]] % 2 == 1]; test = [p for p in pairs_q if season[p[0]] % 2 == 0]

def ranks(M, w, qs):
    out = np.empty(len(qs), int); best = np.empty(len(qs))
    for k, (qi, ti) in enumerate(qs):
        d = ((M - M[qi]) ** 2) @ w
        other = pid != pid[qi]
        out[k] = 1 + int(np.sum(d[other] < d[ti]))
        best[k] = d[other].min()
    return out, best
def summary(r):
    return {"n": int(len(r)), "top1pct": round(float(np.mean(r <= N * 0.01)), 3), "top5pct": round(float(np.mean(r <= N * 0.05)), 3), "median_rank": int(np.median(r)), "mrr": round(float(np.mean(1 / r)), 4)}

zmax = np.abs(Zu).max(1)
STRATA = {
    "ordinary (all |z| < 2)": lambda i: zmax[i] < 2, "exceptional (any |z| >= 3)": lambda i: zmax[i] >= 3,
    "1998-2004": lambda i: season[i] <= 2004, "2005-2014": lambda i: 2005 <= season[i] <= 2014, "2015-2024": lambda i: season[i] >= 2015,
    "Guard": lambda i: pos[i] == "Guard", "Wing": lambda i: pos[i] == "Wing", "Big": lambda i: pos[i] == "Big",
    "under 1000 min": lambda i: mp[i] < 1000, "2000+ min": lambda i: mp[i] >= 2000, "20-40 games": lambda i: games[i] <= 40,
}
res = {"n_seasons": N, "pairs": {"tune": len(tune), "test": len(test)}, "tune": {}, "test": {}, "strata_test": {}, "paired_vs_production_test": {}}
R_test = {}
for k, (M, w) in VARIANTS.items():
    rt, _ = ranks(M, w, tune); res["tune"][k] = summary(rt)
for k in VARIANTS: print("tune", k, res["tune"][k])
choice = max(res["tune"], key=lambda k: res["tune"][k]["mrr"])
res["chosen_on_tuning"] = choice
for k, (M, w) in VARIANTS.items():
    r, _ = ranks(M, w, test); R_test[k] = r; res["test"][k] = summary(r)
    res["strata_test"][k] = {s: summary(r[np.array([f(q) for q, _ in test])]) for s, f in STRATA.items()}
rng = np.random.default_rng(7)
base = 1 / R_test["production"]
for k in VARIANTS:
    if k == "production": continue
    diff = 1 / R_test[k] - base
    boots = [diff[rng.integers(0, len(diff), len(diff))].mean() for _ in range(2000)]
    t5 = (R_test[k] <= N * 0.05).astype(float) - (R_test["production"] <= N * 0.05)
    b5 = [t5[rng.integers(0, len(t5), len(t5))].mean() for _ in range(2000)]
    res["paired_vs_production_test"][k] = {"mrr_diff": round(float(diff.mean()), 4), "mrr_ci95": [round(float(np.percentile(boots, 2.5)), 4), round(float(np.percentile(boots, 97.5)), 4)],
                                            "top5_diff": round(float(t5.mean()), 3), "top5_ci95": [round(float(np.percentile(b5, 2.5)), 3), round(float(np.percentile(b5, 97.5)), 3)]}
json.dump(res, open(os.path.join(OUT, "compare.json"), "w"), indent=1)
print(json.dumps({k: res[k] for k in ["chosen_on_tuning", "test", "paired_vs_production_test"]}, indent=1))
