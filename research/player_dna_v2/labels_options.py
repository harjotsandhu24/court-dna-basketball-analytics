"""Label options for the top band (research only): share of closest matches, own next seasons and random pairs that
would be 'Very similar' if the bar were the p-th percentile of a player's distance to his own next season."""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compare_lib import Z, W_PROD, pid, season, idx, N, OUT
w = np.ones(12) / 12
own_t = [float(((Z[i] - Z[idx[(pid[i], season[i] + 1)]]) ** 2) @ w) for i in range(N) if season[i] % 2 and (pid[i], season[i] + 1) in idx]
best, second = [], []
for i in range(N):
    if season[i] % 2: continue
    d = ((Z - Z[i]) ** 2) @ w; d[pid == pid[i]] = np.inf
    s = np.sort(d); best.append(s[0])
best = np.array(best)
out = {}
for p in [10, 25, 50]:
    cut = np.percentile(own_t, p)
    out[f"own-season p{p}"] = {"score_at_or_above": round(float(100 - 20 * np.sqrt(cut)), 1), "closest_matches_very_similar": round(float(np.mean(best <= cut)), 3)}
q = np.percentile(best, [25, 50, 75])
out["closest-match quartiles (score)"] = [round(float(100 - 20 * np.sqrt(x)), 1) for x in q]
json.dump(out, open(os.path.join(OUT, "labels_options.json"), "w"), indent=1); print(json.dumps(out, indent=1))
