"""
Style Match labels (Dec 30, 2026; research only). Today's bands come from RANDOM pairs (top 10% of random pairs = "Very
similar"), and every player's closest match clears that bar. This anchors the top bands on a yardstick a fan can read:
how alike one player is to HIMSELF from one season to the next.
  Very similar  closer than the median distance between a player's consecutive qualified seasons
  Similar       closer than the 90th percentile of those own-season distances
  Some similarities / Different: the existing random-pair landmark (median pair), unchanged
Calibrated on odd seasons, reported on even seasons, for production weights and equal weights.
Writes research/player_dna_v2/results/labels.json.
"""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compare_lib import Z, W_PROD, pid, season, idx, N, OUT

def score(d2):  # Style Match = 100 - 20 x weighted RMS distance (weights sum to 1)
    return 100 - 20 * np.sqrt(d2)
rng = np.random.default_rng(11)
res = {}
for name, w in [("production weights", W_PROD), ("equal weights", np.ones(12) / 12)]:
    own = {"tune": [], "test": []}
    for i in range(N):
        j = idx.get((pid[i], season[i] + 1))
        if j is None: continue
        own["tune" if season[i] % 2 else "test"].append(float(((Z[i] - Z[j]) ** 2) @ w))
    a, b = rng.integers(0, N, 400000), rng.integers(0, N, 400000)
    ok = pid[a] != pid[b]
    rp = ((Z[a[ok]] - Z[b[ok]]) ** 2) @ w
    cut_very, cut_sim = np.percentile(own["tune"], 50), np.percentile(own["tune"], 90)
    cut_some = np.percentile(rp, 50)
    # closest other-player season for every test query
    best = []
    for i in range(N):
        if season[i] % 2: continue
        d = ((Z - Z[i]) ** 2) @ w; d[pid == pid[i]] = np.inf
        best.append(float(d.min()))
    best = np.array(best)
    band = lambda d: np.where(d <= cut_very, "very", np.where(d <= cut_sim, "similar", np.where(d <= cut_some, "some", "different")))
    from collections import Counter
    def shares(ds):
        c = Counter(band(np.asarray(ds))); n = len(ds)
        return {k: round(c.get(k, 0) / n, 3) for k in ["very", "similar", "some", "different"]}
    old_p90 = np.percentile(rp, 10)  # production "Very similar" = top 10% of random pairs (smallest 10% of distances)
    res[name] = {
        "cuts_score": {"very_similar_at_or_above": round(float(score(cut_very)), 1), "similar_at_or_above": round(float(score(cut_sim)), 1), "some_at_or_above": round(float(score(cut_some)), 1), "today_very_similar_at_or_above": round(float(score(old_p90)), 1)},
        "closest_match_test": shares(best), "own_next_season_test": shares(own["test"]), "random_pairs": shares(rp[:50000]),
        "closest_match_today_labelled_very_similar": round(float(np.mean(best <= old_p90)), 3),
        "own_next_season_median_score_test": round(float(score(np.median(own["test"]))), 1),
        "closest_match_median_score_test": round(float(score(np.median(best))), 1),
    }
json.dump(res, open(os.path.join(OUT, "labels.json"), "w"), indent=1)
print(json.dumps(res, indent=1))
