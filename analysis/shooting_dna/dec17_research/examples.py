"""Part 4: real 2026-27 examples (data through the cutoff in d17_live.pkl). Research output only, never shown in the app."""
import json, pickle, numpy as np
from common import *
S = load_hist()
keys = [tuple(k) for k in json.load(open('/tmp/sdna/d17_keys.json'))]; F = np.load('/tmp/sdna/d17_F.npy')
pid = np.array([k[0] for k in keys]); n = np.array([len(S[k]['x']) for k in keys])
L = pickle.load(open('/tmp/sdna/d17_live.pkl', 'rb')); G = L['games']
nba2bbr = {}
for (p, y), d in S.items():
    if d.get('nba'): nba2bbr[int(d['nba'])] = p
KS = [100, 200, 300, 400, 500, 600, 800]
def qfile(prefix, N):
    k = max([k for k in KS if k <= N] or [100]); return np.load(f'/tmp/sdna/d17_{prefix}_{k}.npy'), k
def cat(rows, upto=None):
    rows = rows[:upto] if upto else rows
    return (np.concatenate([r['x'] for r in rows]).astype(int), np.concatenate([r['y'] for r in rows]).astype(int),
            np.concatenate([r['t'] for r in rows]).astype(int), np.concatenate([r['m'] for r in rows]).astype(int), float(np.nansum([r['min'] for r in rows])))
def top(d, excl, m=5):
    o, seen = [], set()
    for j in np.argsort(d, kind='stable'):
        if pid[j] == excl or pid[j] in seen or not np.isfinite(d[j]): continue
        seen.add(pid[j]); o.append(j)
        if len(o) == m: break
    return o
def zones(x, y, t, m):
    z, mk = site_profile(x, y, t, m); return z / z.sum(), z
def story(xa, za, zb, na, nb):
    gaps = sorted(range(7), key=lambda i: -abs(za[i] - zb[i])); big = max(range(7), key=lambda i: za[i] + zb[i])
    g = gaps[0]
    return dict(similar=f"Most common area for both: {SITE[big]} ({za[big]*100:.0f}% and {zb[big]*100:.0f}%)" if za.argmax() == zb.argmax() else f"Similar share {SITE[gaps[-1]]} ({za[gaps[-1]]*100:.0f}% and {zb[gaps[-1]]*100:.0f}%)",
                difference=f"{SITE[g]}: {za[g]*100:.0f}% vs {zb[g]*100:.0f}%")
TARGETS = [(1629029, 'Luka Doncic'), (201939, 'Stephen Curry'), (203999, 'Nikola Jokic'), (1628983, 'Shai Gilgeous-Alexander'), (1641705, 'Victor Wembanyama'),
           (1630162, 'Anthony Edwards'), (203507, 'Giannis Antetokounmpo'), (1628973, 'Jalen Brunson'), (1630595, 'Cade Cunningham'), (1630178, 'Tyrese Maxey'), (1628369, 'Jayson Tatum')]
FC = {}
def starts_feats(N):
    if N not in FC:
        C = [j for j in range(len(keys)) if n[j] >= N]
        FC[N] = (C, np.array([feat(S[keys[j]]['x'][:N].astype(int), S[keys[j]]['y'][:N].astype(int), S[keys[j]]['t'][:N].astype(int), S[keys[j]]['mp'] * N / n[j]) for j in C]))
    return FC[N]
out = dict(cutoff=L['cutoff'], players=[])
for nba, nm in TARGETS:
    rows = G.get(nba, [])
    if not rows: out['players'].append(dict(name=nm, note='no 2026-27 located shots')); continue
    me = nba2bbr.get(nba)
    x, y, t, m, mp = cat(rows); N = len(x)
    r = dict(name=nm, games=len(rows), minutes=round(mp), shots=N, per36=round(N * 36 / mp, 1), fg=round(m.mean() * 100, 1), fg3=round(m[t == 1].mean() * 100, 1) if (t == 1).any() else None)
    za, zc = zones(x, y, t, m); r['zone_share'] = {SITE[i]: round(za[i] * 100, 1) for i in range(7)}
    if N < 300:
        r['seasons'] = r['starts'] = 'Not enough shots yet to find a reliable match.'
        out['players'].append(r); continue
    f = feat(x, y, t, mp); d = np.linalg.norm(F - f, axis=1)
    qk, kk = qfile('qk', N)
    T = top(d, me)
    r['seasons'] = [dict(player=S[keys[j]]['name'], season=keys[j][1], pct_partialF=round(float(pct_from(qk, d[j])), 1), pct_frozenF=round(float(pct(d[j])), 1)) for j in T]
    r['seasons_calibration_k'] = kk
    tj = T[0]; s = S[keys[tj]]; zb, _ = zones(s['x'], s['y'], s['t'], s['m']); r['seasons_story'] = story(None, za, zb, N, len(s['x']))
    # stability over the season: closest player after each game from game 10 on (only checkpoints with 300+ shots)
    hist = []
    for gi in range(10, len(rows) + 1):
        xx, yy, tt, mm, mpp = cat(rows, gi)
        if len(xx) < 300: continue
        dd = np.linalg.norm(F - feat(xx, yy, tt, mpp), axis=1); tt5 = top(dd, me, 3)
        hist.append((gi, len(xx), [S[keys[j]]['name'] + ' ' + str(keys[j][1]) for j in tt5]))
    if hist:
        last = hist[-1][2]
        r['seasons_stability'] = dict(checkpoints=len(hist), top1_by_checkpoint=[(g, s_, h[0]) for g, s_, h in hist],
            top1_unchanged_last5=sum(h[2][0] == last[0] for h in hist[-5:]), top3_overlap_vs_5_games_ago=round(len(set(hist[-1][2]) & set(hist[max(0, len(hist) - 6)][2])) / 3, 2) if len(hist) > 5 else None)
    # Similar Starts: his first N shots vs other seasons' first N shots (equal shots)
    C, FCN = starts_feats(N); cid = pid[C]
    ds = np.linalg.norm(FCN - f, axis=1); ds[cid == me] = np.inf
    qs, ks = qfile('qs', N)
    o, seen = [], set()
    for t_ in np.argsort(ds):
        if cid[t_] in seen: continue
        seen.add(cid[t_]); o.append(t_)
        if len(o) == 5: break
    r['starts'] = [dict(player=S[keys[C[t_]]]['name'], season=keys[C[t_]][1], pct_startF=round(float(pct_from(qs, ds[t_])), 1)) for t_ in o]
    r['starts_candidates'] = len(C)
    out['players'].append(r)
    print(nm, N, 'shots |', r['seasons'][0], '| start:', r['starts'][0], flush=True)
json.dump(out, open('/tmp/sdna/d17_examples.json', 'w'), indent=1, default=str)
