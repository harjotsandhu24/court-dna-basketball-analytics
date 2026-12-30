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

