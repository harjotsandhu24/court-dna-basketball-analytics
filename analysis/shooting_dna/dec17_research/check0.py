"""Sanity: the research features reproduce the published pool, quantiles and match percentiles."""
import json, numpy as np, os
from common import *
S = load_hist()
keys, F = build_pool(S)
print('pool', len(keys), 'published', META['pool'])
idx = {k: i for i, k in enumerate(keys)}
adj = []
for i, (p, y) in enumerate(keys):
    if not tune_player(p): continue
    for d in (-1, 1):
        j = idx.get((p, y + d))
        if j is not None: adj.append(np.linalg.norm(F[i] - F[j]))
q = np.percentile(adj, np.arange(101))
print('tuning pairs', len(adj), META['tuning_pairs'], 'max |q - published|', float(np.abs(q - Q).max()))
f = json.load(open(os.path.join(REPO, 'public/data/shot_patterns/2013/bryanko01.json')))
m = f['matches'][0]; i = idx[('bryanko01', 2013)]; j = idx[(m['id'], m['season'])]
print('Kobe->Booker published', m['pct'], 'recomputed', round(float(pct(np.linalg.norm(F[i] - F[j]))), 1))
np.save('/tmp/sdna/d17_F.npy', F); json.dump([list(k) for k in keys], open('/tmp/sdna/d17_keys.json', 'w'))
