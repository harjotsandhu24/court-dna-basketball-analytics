"""Part 1: can the frozen model score ANY two completed seasons? (calibration by era, recording boundary, random pairs)."""
import json, numpy as np
from common import *
S = load_hist()
keys = [tuple(k) for k in json.load(open('/tmp/sdna/d17_keys.json'))]; F = np.load('/tmp/sdna/d17_F.npy')
idx = {k: i for i, k in enumerate(keys)}
n = np.array([len(S[k]['x']) for k in keys]); yr = np.array([k[1] for k in keys]); pid = np.array([k[0] for k in keys])
held = np.array([not tune_player(p) for p in pid])
q300 = n >= bsp.QUERY_MIN
def era(y): return 0 if y <= 2003 else 1 if y <= 2013 else 2 if y <= 2019 else 3
ERA = ['1996-97..2002-03', '2003-04..2012-13', '2013-14..2018-19', '2019-20..2025-26']
out = {}
# (a) held-out adjacent pairs: percentile should be uniform (10% per decile) -- overall, by era, and across the 2013-14
#     recording change (before 2013-14 many rim shots are stored at the hoop centre).
P = []
for i, (p, y) in enumerate(keys):
    if tune_player(p): continue
    j = idx.get((p, y + 1))
    if j is None: continue
    P.append((era(y), era(y + 1), y + 1 == 2014, float(pct(np.linalg.norm(F[i] - F[j])))))
def dec(v):
    v = np.array(v); return [round(float(((v >= 100 - 10 * (d + 1)) & (v < 100 - 10 * d if d else v <= 100)).mean() * 100), 1) for d in range(10)]
out['heldout_adjacent'] = dict(n=len(P), deciles_top_first=dec([x[3] for x in P]))
out['by_era'] = {ERA[e]: dict(n=sum(1 for x in P if x[0] == e and x[1] == e), deciles=dec([x[3] for x in P if x[0] == e and x[1] == e])) for e in range(4)}
b = [x[3] for x in P if x[2]]; nb = [x[3] for x in P if not x[2]]
out['across_2013_14'] = dict(n=len(b), median=round(float(np.median(b)), 1), others_median=round(float(np.median(nb)), 1), deciles=dec(b))
# (b) random arbitrary pairs of different players (both 300+ shots), same era vs across eras
rng = np.random.default_rng(17)
H = np.where(held & q300)[0]
res = {'same_era': [], 'cross_era': [], 'same_season': []}
for _ in range(60000):
    i, j = rng.choice(H, 2, replace=False)
    if pid[i] == pid[j]: continue
    v = float(pct(np.linalg.norm(F[i] - F[j])))
    res['same_season' if yr[i] == yr[j] else 'same_era' if era(yr[i]) == era(yr[j]) else 'cross_era'].append(v)
out['random_pairs'] = {k: dict(n=len(v), median=round(float(np.median(v)), 1), share_90plus=round(float(np.mean(np.array(v) >= 90)) * 100, 2), share_75plus=round(float(np.mean(np.array(v) >= 75)) * 100, 2), share_50plus=round(float(np.mean(np.array(v) >= 50)) * 100, 1)) for k, v in res.items()}
# (c) the closest-match percentile for every 300+ season vs a typical pair: how unusual a 90+ is
# (d) named custom pairs (descriptive numbers from site zones)
def prof(k):
    s = S[k]; z, mk = site_profile(s['x'], s['y'], s['t'], s['m']); N = len(s['x'])
    three = s['t'] == 1
    return dict(season=k[1], name=s.get('name'), shots=int(N), per36=round(N * 36 / s['mp'], 1), fg=round(float(s['m'].mean()) * 100, 1),
                fg3=round(float(s['m'][three].mean()) * 100, 1) if three.sum() else None,
                share={SITE[i]: round(float(z[i] / N) * 100, 1) for i in range(7)},
                zone_fg={SITE[i]: (round(float(mk[i] / z[i]) * 100, 1) if z[i] >= 25 else None) for i in range(7)})
pairs = [(('bryanko01', 2006), ('jordami01', 1998)), (('curryst01', 2016), ('lillada01', 2020)), (('duranke01', 2014), ('nowitdi01', 2007)),
         (('tatumja01', 2025), ('edwaran01', 2025)), (('tatumja01', 2020), ('irvinky01', 2018))]
out['named'] = []
for a, b in pairs:
    if a not in idx or b not in idx:
        out['named'].append(dict(a=a, b=b, note='not in pool', a_in=a in S, b_in=b in S)); continue
    d = float(np.linalg.norm(F[idx[a]] - F[idx[b]]))
    out['named'].append(dict(a=prof(a), b=prof(b), pct=round(float(pct(d)), 1), cross_era=era(a[1]) != era(b[1]), both_300=bool(n[idx[a]] >= 300 and n[idx[b]] >= 300)))
json.dump(out, open('/tmp/sdna/d17_pairwise.json', 'w'), indent=1)
print(json.dumps({k: v for k, v in out.items() if k != 'named'}, indent=1))
for r in out['named']: print(r.get('a', {}).get('name'), r.get('a', {}).get('season'), '|', r.get('b', {}).get('name'), r.get('b', {}).get('season'), '| pct', r.get('pct'), r.get('note',''))
# (e) an alternative reference for custom pairs (NOT part of the frozen model; would need approval): how many random pairs
#     of different players' 300+ seasons are farther apart, using the same distance. Era-aware: same-era vs cross-era.
D = {'same': [], 'cross': []}
rng = np.random.default_rng(23)
for _ in range(80000):
    i, j = rng.choice(H, 2, replace=False)
    if pid[i] == pid[j]: continue
    D['same' if era(yr[i]) == era(yr[j]) else 'cross'].append(float(np.linalg.norm(F[i] - F[j])))
for k in D: D[k] = np.sort(D[k])
for r in out['named']:
    a = (r['a']['name'], r['a']['season']); ka = [k for k in keys if S[k].get('name') == a[0] and k[1] == a[1]][0]
    kb = [k for k in keys if S[k].get('name') == r['b']['name'] and k[1] == r['b']['season']][0]
    d = float(np.linalg.norm(F[idx[ka]] - F[idx[kb]]))
    ref = D['cross' if r['cross_era'] else 'same']
    r['closer_than_random_pairs'] = round(float(1 - np.searchsorted(ref, d) / len(ref)) * 100, 1)
    print(r['a']['name'], r['b']['name'], 'frozen pct', r['pct'], '| closer than', r['closer_than_random_pairs'], '% of random', 'cross-era' if r['cross_era'] else 'same-era', 'pairs')
json.dump(out, open('/tmp/sdna/d17_pairwise.json', 'w'), indent=1)
