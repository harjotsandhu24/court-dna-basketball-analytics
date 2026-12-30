"""
Player Map audit (research only): how faithfully the 2-D PCA map shows the 12-feature similarity it sits on.

  * variance explained (unweighted PCA, as shipped) and the share of the WEIGHTED similarity distance the 2 axes keep
  * neighbourhood preservation: of a player's 10 nearest neighbours on the map, how many are among his 10 / 50 nearest
    by the real Style Match distance (and vice versa); trustworthiness and continuity (Venna & Kaski)
  * false closeness: pairs drawn near each other on the map (within the closest 1% of map distances) whose real Style
    Match score is below the median pair
Per season (the default map) and for the shared all-seasons basis.
Usage: python3 research/full_audit/player_map.py
"""
import json, os, glob
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "research/full_audit/results")
F = ["pts_per_100_poss", "usg_percent", "ts_percent", "f_tr", "avg_dist_fga", "percent_fga_from_x0_3_range", "percent_fga_from_x3p_range", "ast_percent", "tov_percent", "trb_percent", "stl_percent", "blk_percent"]
W = np.array([0.1, 0.1, 0.1, 0.0625, 0.0625, 0.0625, 0.0625, 0.1, 0.1, 0.1, 0.075, 0.075])
pool = json.load(open(os.path.join(ROOT, "public/data/similarity_pool.json")))
rows = [e for e in pool if all(isinstance(e["vector"].get(f), (int, float)) for f in F)]
Z = np.array([[e["vector"][f] for f in F] for e in rows]); season = np.array([e["season"] for e in rows]); pid = np.array([e["player_id"] for e in rows])
names = np.array([f'{e["player"]} {e["season_label"]}' for e in rows])

def knn(D, k):
    D = D.copy(); np.fill_diagonal(D, np.inf); return np.argsort(D, 1)[:, :k]
def trust_cont(Dh, Dl, k=10):
    n = len(Dh); Rh = np.argsort(np.argsort(np.where(np.eye(n, dtype=bool), -1, Dh), 1), 1); Rl = np.argsort(np.argsort(np.where(np.eye(n, dtype=bool), -1, Dl), 1), 1)
    Nh, Nl = knn(Dh, k), knn(Dl, k); t = c = 0
    for i in range(n):
        for j in set(Nl[i]) - set(Nh[i]): t += Rh[i, j] - k
        for j in set(Nh[i]) - set(Nl[i]): c += Rl[i, j] - k
    norm = 2 / (n * k * (2 * n - 3 * k - 1))
    return 1 - norm * t, 1 - norm * c
def evaluate(Zs, P2):
    Dh = np.sqrt(((Zs[:, None, :] - Zs[None, :, :]) ** 2 * W).sum(-1)); Dl = np.sqrt(((P2[:, None, :] - P2[None, :, :]) ** 2).sum(-1))
    k10h, k50h, k10l = knn(Dh, 10), knn(Dh, 50), knn(Dl, 10)
    o10 = np.mean([len(set(a) & set(b)) / 10 for a, b in zip(k10l, k10h)]); in50 = np.mean([len(set(a) & set(b)) / 10 for a, b in zip(k10l, k50h)])
    t, c = trust_cont(Dh, Dl)
    iu = np.triu_indices(len(Zs), 1); dl, dh = Dl[iu], Dh[iu]
    near = dl <= np.percentile(dl, 1); score = np.maximum(0, 100 - 20 * dh / np.sqrt(W.sum()))
    false_close = float(np.mean(score[near] < np.median(score)))
    return dict(map10_in_true10=round(float(o10), 3), map10_in_true50=round(float(in50), 3), trustworthiness=round(float(t), 3), continuity=round(float(c), 3), map_close_pairs_below_median_similarity=round(false_close, 3))
res = {"per_season": {}}
for s in [1997, 2005, 2012, 2019, 2026]:
    m = season == s; Zs = Z[m]
    g = json.load(open(os.path.join(ROOT, f"public/data/galaxy/{s}.json")))
    pts = {p["player_id"]: (p["x"], p["y"]) for p in g["points"]} if "player_id" in g["points"][0] else None
    if pts is None: raise SystemExit("galaxy format changed")
    keep = np.array([p in pts for p in pid[m]]); Zs = Zs[keep]; P2 = np.array([pts[p] for p in pid[m][keep]])
    Zc = Zs - Zs.mean(0); ev = np.linalg.eigvalsh(np.cov(Zc.T))[::-1]
    Zwc = Zc * np.sqrt(W); evw = np.linalg.eigvalsh(np.cov(Zwc.T))[::-1]
    res["per_season"][s] = dict(n=int(len(Zs)), shipped_variance_explained=g.get("variance_explained"), unweighted_2pc=round(float(ev[:2].sum() / ev.sum()), 3), best_possible_weighted_2pc=round(float(evw[:2].sum() / evw.sum()), 3), **evaluate(Zs, P2))
# shared basis (multi-season windows), sampled
Zc = Z - Z.mean(0); _, _, Vt = np.linalg.svd(Zc, full_matrices=False); P = Zc @ Vt[:2].T
rng = np.random.default_rng(3); samp = rng.choice(len(Z), 1500, replace=False)
res["shared_all_seasons_sample1500"] = evaluate(Z[samp], P[samp])
# examples of misleading closeness: map neighbours with low real similarity (2026 season)
m = season == 2026; g = json.load(open(os.path.join(ROOT, "public/data/galaxy/2026.json"))); pts = {p["player_id"]: (p["x"], p["y"]) for p in g["points"]}
keep = np.array([p in pts for p in pid[m]]); Zs = Z[m][keep]; P2 = np.array([pts[p] for p in pid[m][keep]]); nm = names[m][keep]
Dh = np.sqrt(((Zs[:, None] - Zs[None]) ** 2 * W).sum(-1)); Dl = np.sqrt(((P2[:, None] - P2[None]) ** 2).sum(-1)); np.fill_diagonal(Dl, np.inf)
ex = []
for i in np.argsort(Dl.min(1))[:400]:
    j = int(np.argmin(Dl[i])); sc = max(0, 100 - 20 * Dh[i, j] / np.sqrt(W.sum()))
    if sc < 74: ex.append((nm[i], nm[j], round(float(sc), 1)))
res["examples_2026_map_neighbours_with_below_typical_style_match"] = ex[:8]
res["share_2026_nearest_map_neighbour_below_typical"] = round(float(np.mean([max(0, 100 - 20 * Dh[i, int(np.argmin(Dl[i]))] / np.sqrt(W.sum())) < 74 for i in range(len(Zs))])), 3)
json.dump(res, open(os.path.join(OUT, "player_map.json"), "w"), indent=1, default=str)
print(json.dumps(res, indent=1, default=str))
