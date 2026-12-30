"""
Player DNA / Compare Players audit (research only; reads the shipped data, changes nothing).

Ground truth for held-out validation: a player's style persists from one season to the next, so a good similarity
measure should rank the SAME player's adjacent season (S+1) near the top among every other player's seasons.
The query season S and target S+1 are both qualified (500+ min, 20+ g). Tuning = odd query seasons; test = even.
Methods are compared on identical candidates.

Usage: python3 research/full_audit/player_dna.py   (writes research/full_audit/results/player_dna.json)
"""
import json, os, glob, random
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "research/full_audit/results"); os.makedirs(OUT, exist_ok=True)
F = ["pts_per_100_poss", "usg_percent", "ts_percent", "f_tr", "avg_dist_fga", "percent_fga_from_x0_3_range",
     "percent_fga_from_x3p_range", "ast_percent", "tov_percent", "trb_percent", "stl_percent", "blk_percent"]
GROUPS = [(0.20, [0, 1]), (0.10, [2]), (0.25, [3, 4, 5, 6]), (0.20, [7, 8]), (0.10, [9]), (0.15, [10, 11])]
def weights(gw):
    w = np.zeros(12)
    for g, (_, idx) in zip(gw, GROUPS):
        for i in idx: w[i] = g / len(idx)
    return w
W_PROD = weights([g for g, _ in GROUPS])

pool = json.load(open(os.path.join(ROOT, "public/data/similarity_pool.json")))
gm = json.load(open(os.path.join(ROOT, "lib/gameMatch/pool.json")))
raw_by = {(r[0], r[1]): r[6:] for r in gm["rows"]}
meta = {}
for f in glob.glob(os.path.join(ROOT, "public/data/seasons/*.json")):
    for r in json.load(open(f)):
        meta[(r["player_id"], r["season"])] = r
rows = [e for e in pool if all(isinstance(e["vector"].get(f), (int, float)) for f in F)]
N = len(rows)
Z = np.array([[e["vector"][f] for f in F] for e in rows])
pid = np.array([e["player_id"] for e in rows]); season = np.array([e["season"] for e in rows])
pos = np.array([e["pos_group"] for e in rows])
mp = np.array([meta.get((e["player_id"], e["season"]), {}).get("mp") or np.nan for e in rows], float)
games = np.array([meta.get((e["player_id"], e["season"]), {}).get("g") or np.nan for e in rows], float)
idx = {(p, s): i for i, (p, s) in enumerate(zip(pid, season))}
res = {"n_seasons": N}

# ---------------- 1. capping (winsorization at 1/99 per season) ----------------
cap = {}
for j, f in enumerate(F):
    jj = gm["features"].index(f); hi = lo = 0; n = 0
    for e in rows:
        r = raw_by.get((e["player_id"], e["season"]))
        if r is None or r[jj] is None: continue
        st = gm["seasons"][str(e["season"])]; n += 1
        if r[jj] > st["hi"][jj]: hi += 1
        if r[jj] < st["lo"][jj]: lo += 1
    cap[f] = {"high": round(hi / n, 4), "low": round(lo / n, 4)}
# top-end collapse: how many seasons share the exact capped value (ties created) and examples
ex = []
for f in ["pts_per_100_poss", "usg_percent", "ast_percent", "trb_percent", "blk_percent"]:
    jj = gm["features"].index(f)
    for s in [2017, 2019, 2024, 2026]:
        st = gm["seasons"][str(s)]
        capped = sorted([(r[jj], e["player"]) for e in rows if e["season"] == s for r in [raw_by.get((e["player_id"], s))] if r and r[jj] is not None and r[jj] > st["hi"][jj]], reverse=True)
        if capped: ex.append({"feature": f, "season": s, "cap": st["hi"][jj], "capped_players": [(p, v) for v, p in capped]})
res["capping"] = {"share_capped_by_feature": cap, "examples": ex[:12]}

# ---------------- 2. correlation / double counting ----------------
C = np.corrcoef(Z.T)
pairs = sorted([(F[a], F[b], round(float(C[a, b]), 3)) for a in range(12) for b in range(a + 1, 12) if abs(C[a, b]) >= 0.5], key=lambda x: -abs(x[2]))
# effective share of the distance carried by each principal direction, under production weights
Wh = np.diag(np.sqrt(W_PROD / W_PROD.sum()))
ev = np.linalg.eigvalsh(np.cov((Z @ Wh).T))[::-1]
res["correlation"] = {"pairs_abs_ge_0.5": pairs, "weighted_eigen_share": [round(float(x / ev.sum()), 3) for x in ev]}
# shot-location trio: avg distance, rim share, 3P share
res["correlation"]["shot_location_block"] = {"avgdist_rim": round(float(C[4, 5]), 3), "avgdist_3p": round(float(C[4, 6]), 3), "rim_3p": round(float(C[5, 6]), 3)}

# ---------------- 3. retrieval: own next season ----------------
pairs_q = [(i, idx[(pid[i], season[i] + 1)]) for i in range(N) if (pid[i], season[i] + 1) in idx]
def rank_eval(D_func, qs):
    ranks = []
    for qi, ti in qs:
        d = D_func(qi)
        other = pid != pid[qi]
        r = 1 + int(np.sum(d[other] < d[ti]))
        ranks.append(r)
    r = np.array(ranks)
    return {"n": len(r), "top1": round(float(np.mean(r <= N * 0.01)), 3), "top5": round(float(np.mean(r <= N * 0.05)), 3), "median_rank": int(np.median(r)), "mrr": round(float(np.mean(1 / r)), 4)}
def wdist(w, M=Z):
    return lambda qi: ((M - M[qi]) ** 2 @ w)
# baselines
basic = np.array([[ (meta[(pid[i], season[i])]["basic"].get(k) or 0) for k in ["pts", "trb", "ast", "stl", "blk"]] for i in range(N)], float)
basic36 = basic / np.maximum(1e-6, np.array([meta[(pid[i], season[i])]["mp"] / meta[(pid[i], season[i])]["g"] for i in range(N)]))[:, None] * 36
B = np.zeros_like(basic36)
for s in np.unique(season):
    m = season == s; mu = basic36[m].mean(0); sd = basic36[m].std(0) + 1e-9; B[m] = (basic36[m] - mu) / sd
Cinv = np.linalg.inv(np.cov(Z.T))
L = np.linalg.cholesky(Cinv); Zw = Z @ L
from numpy.linalg import svd
Zc = Z - Z.mean(0); _, _, Vt = svd(Zc, full_matrices=False); P2 = Zc @ Vt[:2].T
# uncapped z (re-standardize raw within season without winsorizing)
Zu = Z.copy(); ok_u = np.ones(N, bool)
for s in np.unique(season):
    m = np.where(season == s)[0]
    R = np.array([[ (raw_by.get((pid[i], season[i])) or [None] * 12)[gm["features"].index(f)] for f in F] for i in m], dtype=float)
    if np.isnan(R).any():
        bad = np.isnan(R).any(1); ok_u[m[bad]] = False; R[bad] = np.nanmean(R, 0)
    Zu[m] = (R - R.mean(0)) / R.std(0)
METHODS = {
    "production (12 features, group weights, 1/99 cap)": wdist(W_PROD),
    "equal weights, same features": wdist(np.ones(12) / 12),
    "production weights, no cap": wdist(W_PROD, Zu),
    "decorrelated (Mahalanobis)": wdist(np.ones(12), Zw),
    "box-score baseline (pts/reb/ast/stl/blk per 36)": wdist(np.ones(5), B),
    "Player Map 2D (PCA) distance": wdist(np.ones(2), P2),
}
tune = [p for p in pairs_q if season[p[0]] % 2 == 1]; test = [p for p in pairs_q if season[p[0]] % 2 == 0]
res["retrieval"] = {"definition": "rank of own next season among all other players' seasons", "test": {}, "tune": {}}
for k, fn in METHODS.items():
    res["retrieval"]["test"][k] = rank_eval(fn, test)
    res["retrieval"]["tune"][k] = rank_eval(fn, tune)
# strata (production, test)
prod = METHODS["production (12 features, group weights, 1/99 cap)"]
def stratum(cond):
    return rank_eval(prod, [p for p in test if cond(p[0])])
z_ext = np.abs(Z).max(1)
res["retrieval"]["strata_production_test"] = {
    "under 1000 min": stratum(lambda i: mp[i] < 1000), "1000-2000 min": stratum(lambda i: 1000 <= mp[i] < 2000), "2000+ min": stratum(lambda i: mp[i] >= 2000),
    "20-40 games": stratum(lambda i: games[i] < 41), "Guard": stratum(lambda i: pos[i] == "Guard"), "Wing": stratum(lambda i: pos[i] == "Wing"), "Big": stratum(lambda i: pos[i] == "Big"),
    "1998-2004": stratum(lambda i: season[i] <= 2004), "2005-2014": stratum(lambda i: 2005 <= season[i] <= 2014), "2015-2025": stratum(lambda i: season[i] >= 2015),
    "exceptional (any |z| >= 2.5)": stratum(lambda i: z_ext[i] >= 2.5), "ordinary (all |z| < 2)": stratum(lambda i: z_ext[i] < 2),
}

# ---------------- 4. weight sensitivity ----------------
rng = np.random.default_rng(42); sens = []
sub = test[::4]
base_top = {}
for qi, _ in sub[:400]:
    d = prod(qi); d[pid == pid[qi]] = np.inf; base_top[qi] = set(np.argsort(d)[:5])
for t in range(30):
    gw = rng.dirichlet(np.array([g for g, _ in GROUPS]) * 20)
    fn = wdist(weights(gw)); r = rank_eval(fn, sub)
    jac = []
    for qi in list(base_top)[:400]:
        d = fn(qi); d[pid == pid[qi]] = np.inf; s2 = set(np.argsort(d)[:5]); jac.append(len(s2 & base_top[qi]) / len(s2 | base_top[qi]))
    sens.append({"weights": [round(float(x), 3) for x in gw], "top5": r["top5"], "top5_overlap_jaccard": round(float(np.mean(jac)), 3)})
res["weight_sensitivity"] = {"draws": len(sens), "top5_range": [min(s["top5"] for s in sens), max(s["top5"] for s in sens)], "mean_top5_jaccard_vs_production": round(float(np.mean([s["top5_overlap_jaccard"] for s in sens])), 3), "production_top5_on_same_queries": rank_eval(prod, sub)["top5"]}

# ---------------- 5. hubness, era and position of top matches (all-seasons search, one per player) ----------------
k = 10; occ = np.zeros(N, int); era_gap = []; same_pos = {"Guard": [], "Wing": [], "Big": []}; top1_score = []
sample = list(range(0, N, 3))
for qi in sample:
    d = prod(qi); d[pid == pid[qi]] = np.inf
    order = np.argsort(d); seen = set(); top = []
    for j in order:
        if pid[j] in seen: continue
        seen.add(pid[j]); top.append(j)
        if len(top) == k: break
    occ[top] += 1
    era_gap.append(abs(int(season[top[0]]) - int(season[qi])))
    same_pos[pos[qi]].append(pos[top[0]] == pos[qi])
    top1_score.append(max(0, 100 - 20 * np.sqrt(d[top[0]] / W_PROD.sum())))
rand_gap = [abs(int(season[a]) - int(season[b])) for a, b in zip(rng.integers(0, N, 20000), rng.integers(0, N, 20000))]
nrm = np.sqrt((Z ** 2) @ W_PROD)
hub_order = np.argsort(-occ)[:10]
res["hubness"] = {"k": k, "queries": len(sample), "expected_occurrences": round(k * len(sample) / N, 2), "max_occurrences": int(occ.max()), "share_never_in_any_top10": round(float(np.mean(occ == 0)), 3), "skew": round(float(((occ - occ.mean()) ** 3).mean() / occ.std() ** 3), 2),
    "corr_occurrence_vs_distance_from_average": round(float(np.corrcoef(occ, nrm)[0, 1]), 3), "top_hubs": [(rows[i]["player"], rows[i]["season_label"], int(occ[i])) for i in hub_order]}
res["era_of_top_match"] = {"median_gap_seasons": float(np.median(era_gap)), "share_within_5": round(float(np.mean(np.array(era_gap) <= 5)), 3), "random_pair_share_within_5": round(float(np.mean(np.array(rand_gap) <= 5)), 3)}
res["position_of_top_match"] = {g: round(float(np.mean(v)), 3) for g, v in same_pos.items()}
# ---------------- 6. Style Match scale and labels for a #1 match ----------------
pct_table = [34, 50.3, 52.9, 54.7, 56, 57.1, 58.1, 58.9, 59.7, 60.4, 61, 61.6, 62.1, 62.6, 63.1, 63.6, 64, 64.5, 64.9, 65.3, 65.7, 66, 66.4, 66.7, 67.1, 67.4, 67.7, 68, 68.3, 68.6, 68.9, 69.2, 69.5, 69.8, 70.1, 70.3, 70.6, 70.9, 71.1, 71.4, 71.6, 71.9, 72.1, 72.4, 72.6, 72.8, 73.1, 73.3, 73.5, 73.8, 74, 74.2, 74.5, 74.7, 74.9, 75.1, 75.3, 75.6, 75.8, 76, 76.2, 76.5, 76.7, 76.9, 77.1, 77.4, 77.6, 77.8, 78, 78.3, 78.5, 78.7, 79, 79.2, 79.4, 79.7, 79.9, 80.2, 80.4, 80.7, 80.9, 81.2, 81.5, 81.7, 82, 82.3, 82.6, 82.9, 83.2, 83.6, 83.9, 84.3, 84.7, 85.1, 85.6, 86.1, 86.7, 87.4, 88.3, 89.6, 96.3]
a = rng.integers(0, N, 300000); b = rng.integers(0, N, 300000); keep = pid[a] != pid[b]
sc = np.maximum(0, 100 - 20 * np.sqrt(((Z[a[keep]] - Z[b[keep]]) ** 2 @ W_PROD) / W_PROD.sum()))
res["style_match_scale"] = {"table_p50": pct_table[50], "recomputed_p50": round(float(np.percentile(sc, 50)), 2), "table_p90": pct_table[90], "recomputed_p90": round(float(np.percentile(sc, 90)), 2),
    "number1_match_score_median": round(float(np.median(top1_score)), 1), "share_number1_labelled_very_similar": round(float(np.mean(np.array(top1_score) >= pct_table[90])), 3)}
# ---------------- 7. traits and archetypes ----------------
TR = ["Scoring", "Efficiency", "Playmaking", "Rebounding", "Defensive Activity", "Rim Pressure", "Perimeter Profile"]
T = np.array([[meta[(pid[i], season[i])]["traits"][t] for t in TR] for i in range(N)])
Ct = np.corrcoef(T.T)
arch = [meta[(pid[i], season[i])]["archetype"] for i in range(N)]
from collections import Counter
cnt = Counter(arch)
stay = [arch[i] == arch[j] for i, j in pairs_q]
res["traits"] = {"trait_pairs_abs_ge_0.5": sorted([(TR[x], TR[y], round(float(Ct[x, y]), 3)) for x in range(7) for y in range(x + 1, 7) if abs(Ct[x, y]) >= 0.5], key=lambda t: -abs(t[2])),
    "uniformity_check_mean_percentile": round(float(T.mean()), 2)}
res["archetypes"] = {"distribution": cnt.most_common(), "same_archetype_next_season": round(float(np.mean(stay)), 3), "n_types": len(cnt)}
json.dump(res, open(os.path.join(OUT, "player_dna.json"), "w"), indent=1, default=str)
print(json.dumps({k: res[k] for k in ["capping", "correlation"]}, default=str)[:3000])
print(json.dumps(res["retrieval"], default=str))
print(json.dumps({k: res[k] for k in ["weight_sensitivity", "hubness", "era_of_top_match", "position_of_top_match", "style_match_scale", "traits", "archetypes"]}, default=str)[:4000])
