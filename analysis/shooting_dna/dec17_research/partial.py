"""Parts 2-3: season-to-date matches (partial season vs completed seasons) and equal-shot season starts.

Historical opening stretches can only be cut by SHOTS: the packed files keep chronological order (GAME_ID, GAME_EVENT_ID)
but carry no game boundaries or minutes. Minutes for a partial historical query are therefore estimated from the
player's full-season shooting rate (k shots x MP/FGA) -- a limitation stated in the report; real 2026-27 queries use
actual minutes. Held-out = players outside the Phase B tuning split. Nothing here changes the frozen model.
"""
import json, numpy as np
from common import *
S = load_hist()
keys = [tuple(k) for k in json.load(open('/tmp/sdna/d17_keys.json'))]; F = np.load('/tmp/sdna/d17_F.npy')
idx = {k: i for i, k in enumerate(keys)}
pid = np.array([k[0] for k in keys]); yr = np.array([k[1] for k in keys]); n = np.array([len(S[k]['x']) for k in keys])
K = [100, 200, 300, 400, 500, 600, 800]
def pfeat(k, m):
    s = S[k]; N = len(s['x'])
    return feat(s['x'][:m].astype(int), s['y'][:m].astype(int), s['t'][:m].astype(int), s['mp'] * m / N)
def dec(v):
    v = np.array(v); return [round(float(((v >= 100 - 10 * (d + 1)) & (v < 100 - 10 * d if d else v <= 100)).mean() * 100), 1) for d in range(10)]
def distinct_top(d, excl_pid, m):
    o, seen = [], set()
    for j in np.argsort(d, kind='stable'):
        if pid[j] == excl_pid or pid[j] in seen: continue
        seen.add(pid[j]); o.append(j)
        if len(o) == m: break
    return o
res = {'seasons': {}, 'starts': {}}
for k in K:
    Q = [i for i, key in enumerate(keys) if not tune_player(key[0]) and n[i] >= max(700, k + 200)]
    # ---------- Similar Seasons: first k shots vs completed seasons ----------
    agree1 = top3 = in5 = own1 = 0; pcts = []
    for i in Q:
        f = pfeat(keys[i], k)
        d = np.linalg.norm(F - f, axis=1)
        dfull = np.linalg.norm(F - F[i], axis=1)
        tp, tf = distinct_top(d, pid[i], 5), distinct_top(dfull, pid[i], 5)
        agree1 += pid[tp[0]] == pid[tf[0]]
        top3 += len({pid[j] for j in tp[:3]} & {pid[j] for j in tf[:3]}) / 3
        in5 += pid[tf[0]] in {pid[j] for j in tp}
        own1 += (d < d[i]).sum() < len(keys) * 0.01   # own full season inside the nearest 1% of all seasons
        pcts.append(float(pct(d[tp[0]])))
    # calibration: first-k query vs own ADJACENT completed season (the frozen F's definition), F_k from tuning players
    adj_t, adj_h = [], []
    for i, key in enumerate(keys):
        if n[i] < k + 200: continue
        for dd in (-1, 1):
            j = idx.get((key[0], key[1] + dd))
            if j is None: continue
            v = float(np.linalg.norm(pfeat(key, k) - F[j]))
            (adj_t if tune_player(key[0]) else adj_h).append(v)
    qk = np.percentile(adj_t, np.arange(101))
    res['seasons'][k] = dict(queries=len(Q), top1_same_as_full=round(agree1 / len(Q) * 100, 1), top3_overlap=round(top3 / len(Q), 2),
        full_top1_in_partial_top5=round(in5 / len(Q) * 100, 1), own_season_in_top1pct=round(own1 / len(Q) * 100, 1),
        median_top1_pct_frozenF=round(float(np.median(pcts)), 1),
        heldout_deciles_frozenF=dec([pct(v) for v in adj_h]), heldout_deciles_partialF=dec([pct_from(qk, v) for v in adj_h]), n_calib=(len(adj_t), len(adj_h)))
    # ---------- Similar Starts: first k shots vs other seasons' first k shots ----------
    C = [j for j in range(len(keys)) if n[j] >= k]
    FC = np.array([pfeat(keys[j], k) for j in C]); cid = pid[C]; cpos = {j: t for t, j in enumerate(C)}
    k2 = k + 100
    C2 = [j for j in range(len(keys)) if n[j] >= k2]
    FC2 = np.array([pfeat(keys[j], k2) for j in C2]); cid2 = pid[C2]
    persist = own = 0; tot = 0; adj_ts, adj_hs = [], []
    for i in Q:
        f = pfeat(keys[i], k); d = np.linalg.norm(FC - f, axis=1); d[cid == pid[i]] = np.inf
        f2 = pfeat(keys[i], k2); d2 = np.linalg.norm(FC2 - f2, axis=1); d2[cid2 == pid[i]] = np.inf
        a = cid[int(np.argmin(d))]; b = cid2[int(np.argmin(d2))]
        persist += a == b; tot += 1
        # own adjacent season's start among all starts (signal check)
        for dd in (-1, 1):
            j = idx.get((pid[i], yr[i] + dd))
            if j is not None and j in cpos:
                dall = np.linalg.norm(FC - f, axis=1)
                own += (dall < dall[cpos[j]]).sum() < len(C) * 0.01
                break
    for i, key in enumerate(keys):
        if n[i] < k: continue
        for dd in (-1, 1):
            j = idx.get((key[0], key[1] + dd))
            if j is None or n[j] < k: continue
            v = float(np.linalg.norm(pfeat(key, k) - pfeat(keys[j], k)))
            (adj_ts if tune_player(key[0]) else adj_hs).append(v)
    qs = np.percentile(adj_ts, np.arange(101))
    res['starts'][k] = dict(queries=tot, candidates=len(C), top1_same_after_100_more_shots=round(persist / tot * 100, 1), own_adjacent_start_in_top1pct=round(own / tot * 100, 1),
        heldout_deciles_frozenF=dec([pct(v) for v in adj_hs]), heldout_deciles_startF=dec([pct_from(qs, v) for v in adj_hs]))
    np.save(f'/tmp/sdna/d17_qk_{k}.npy', qk); np.save(f'/tmp/sdna/d17_qs_{k}.npy', qs)
    print(k, json.dumps(res['seasons'][k]), '\n   starts', json.dumps(res['starts'][k]), flush=True)
json.dump(res, open('/tmp/sdna/d17_partial.json', 'w'), indent=1)
