"""
Shooting DNA / Shot Profiles audit (research only). Reuses the frozen feature code from scripts/build_shot_patterns.py
so the production method is reproduced exactly, then varies one choice at a time.

Held-out ground truth: the player's own adjacent season. Evaluation uses only players OUTSIDE the frozen tuning group
(crc32("phaseB"+id) % 10 >= 6), so nothing here was used to fit the shipped percentile table.

Usage: python3 research/full_audit/shooting_dna.py
"""
import glob, json, os, sys, zlib
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import build_shot_patterns as B
OUT = os.path.join(ROOT, "research/full_audit/results")
D = os.path.join(ROOT, "public/data")

meta, shots = {}, {}
for yr in B.SEASONS:
    for r in json.load(open(os.path.join(D, "seasons", f"{yr}.json"))):
        meta[(r["player_id"], yr)] = dict(name=r["player"], g=r["g"], mp=r["mp"], q=bool(r["qualified"]), sd=r.get("shot_dna") or {})
    for p in glob.glob(os.path.join(D, "shots", str(yr), "*.json")):
        if p.endswith("manifest.json"): continue
        f = json.load(open(p))
        if not f.get("s"): continue
        x, y, m, t = B.decode(f["s"])
        rim = (x * x + y * y) < 1600
        # left/right kept separate (x sign) for the side test
        hL = np.histogram2d(np.clip(x[~rim] / 10, -26.9, 26.9), np.clip(y[~rim] / 10, -5.4, 31.9), bins=[np.arange(-27.0, 27.6, 3.0), B.GY])[0]
        d = np.sqrt(x * x + y * y) / 10
        shots[(f["player_id"], yr)] = dict(n=len(x), zc=np.bincount(B.model_zones(x, y, t), minlength=7), gr=B.grid(x, y), grLR=np.r_[rim.sum(), hL.ravel()],
            sz=np.bincount(B.site_zones(x, y, t), minlength=7), left=int(np.sum((x < -30) & ~rim)), right=int(np.sum((x > 30) & ~rim)),
            three_d=d[t == 1], two_d=d[t == 0], at_centre=f.get("at_hoop_centre", 0), coverage=f.get("coverage"), status=f.get("status"),
            attempts=f.get("attempts"), trusted=f.get("trusted_fga"))
res = {}
# ---------------- data quality: geometry and three-point line ----------------
geo = {}
for yr in [1997, 1998, 2001, 2005, 2010, 2014, 2020, 2026]:
    td = np.concatenate([s["three_d"] for (p, y), s in shots.items() if y == yr and len(s["three_d"])])
    tw = np.concatenate([s["two_d"] for (p, y), s in shots.items() if y == yr and len(s["two_d"])])
    geo[yr] = {"threes": int(len(td)), "threes_under_22ft": round(float(np.mean(td < 21.5)), 4), "threes_median_ft": round(float(np.median(td)), 1),
               "twos_beyond_24ft": round(float(np.mean(tw > 24.0)), 4), "deep_share_of_threes": round(float(np.mean(td >= 30)), 4)}
res["geometry"] = geo
cov = {}
for yr in B.SEASONS:
    ss = [s for (p, y), s in shots.items() if y == yr]
    cov[yr] = {"files": len(ss), "median_coverage": round(float(np.median([s["coverage"] or 0 for s in ss])), 4),
               "share_coverage_below_98pct": round(float(np.mean([(s["coverage"] or 0) < 0.98 for s in ss])), 3),
               "rim_at_hoop_centre_share": round(float(sum(s["at_centre"] or 0 for s in ss) / max(1, sum(s["n"] for s in ss))), 4)}
res["coverage"] = cov

# ---------------- reproduce the frozen features ----------------
keys = sorted(k for k, s in shots.items() if meta.get(k, {}).get("q") and s["n"] >= B.POOL_MIN)
idx = {k: i for i, k in enumerate(keys)}
ZC = np.array([shots[k]["zc"] for k in keys], float); GR = np.array([shots[k]["gr"] for k in keys], float)
GRLR = np.array([shots[k]["grLR"] for k in keys], float); MP = np.array([meta[k]["mp"] for k in keys], float)
pids = np.array([k[0] for k in keys]); yrs = np.array([k[1] for k in keys])
tune = np.array([zlib.crc32(("phaseB" + p).encode()) % 10 < 6 for p in pids])
N = len(keys); res["pool"] = N
def feat(gr, alpha=B.GRID_ALPHA, sqrt=True, vol=B.VOLUME_WEIGHT, zc=ZC):
    sh = B.shares(gr, alpha); g = np.sqrt(sh) if sqrt else sh
    v = (np.sqrt(zc * 36 / MP[:, None]) if sqrt else zc * 36 / MP[:, None] / 10) * vol
    return np.c_[g, v]
F_PROD = feat(GR)
assert np.allclose(F_PROD, B.features(GR, ZC, MP))
# era-relative variant: each season's cell shares divided by that season's league average shares (log ratio)
def era_rel(gr):
    sh = B.shares(gr, B.GRID_ALPHA); out = np.zeros_like(sh)
    for y in np.unique(yrs):
        m = yrs == y; out[m] = np.sqrt(sh[m]) - np.sqrt(sh[m].mean(0))
    return np.c_[out, np.sqrt(ZC * 36 / MP[:, None]) * B.VOLUME_WEIGHT]
zones7 = np.array([shots[k]["sz"] for k in keys], float)
br5 = np.array([[meta[k]["sd"].get(c) or 0 for c in ["percent_fga_from_x0_3_range", "percent_fga_from_x3_10_range", "percent_fga_from_x10_16_range", "percent_fga_from_x16_3p_range", "percent_fga_from_x3p_range"]] for k in keys], float)
VARIANTS = {
    "production (frozen Phase B)": F_PROD,
    "no square root": feat(GR, sqrt=False),
    "no smoothing (alpha 0)": feat(GR, alpha=1e-9),
    "left and right kept separate": feat(GRLR),
    "locations only (no volume)": feat(GR, vol=0),
    "volume weight doubled (0.7)": feat(GR, vol=0.7),
    "era-relative locations": era_rel(GR),
    "7 site zones only (shares + volume)": np.c_[np.sqrt(zones7 / zones7.sum(1, keepdims=True)), np.sqrt(ZC * 36 / MP[:, None]) * B.VOLUME_WEIGHT],
    "baseline: 5 Basketball-Reference distance ranges": np.sqrt(br5),
    "baseline: three-point share only": br5[:, [4]],
}
pairs = [(i, idx[(pids[i], yrs[i] + 1)]) for i in range(N) if (pids[i], yrs[i] + 1) in idx and not tune[i]]
def evaluate(Fm):
    r = []
    for qi, ti in pairs:
        d = np.sqrt(((Fm - Fm[qi]) ** 2).sum(1)); other = pids != pids[qi]
        r.append(1 + int(np.sum(d[other] < d[ti])))
    r = np.array(r)
    return {"n": len(r), "top1": round(float(np.mean(r <= N * 0.01)), 3), "top5": round(float(np.mean(r <= N * 0.05)), 3), "median_rank": int(np.median(r)), "mrr": round(float(np.mean(1 / r)), 4)}
res["retrieval_heldout"] = {k: evaluate(v) for k, v in VARIANTS.items()}
# strata by shooting style (production)
def style_strata():
    corner = np.array([ (shots[k]["sz"][4] / max(1, shots[k]["sz"][4] + shots[k]["sz"][5] + shots[k]["sz"][6])) for k in keys])
    mid = (zones7[:, 2] + zones7[:, 3]) / zones7.sum(1); rim = zones7[:, 0] / zones7.sum(1)
    out = {}
    for name, v in [("corner-heavy threes (top 10%)", corner), ("mid-range heavy (top 10%)", mid), ("rim heavy (top 10%)", rim)]:
        thr = np.percentile(v, 90); sel = [p for p in pairs if v[p[0]] >= thr]
        r = []
        for qi, ti in sel:
            d = np.sqrt(((F_PROD - F_PROD[qi]) ** 2).sum(1)); other = pids != pids[qi]; r.append(1 + int(np.sum(d[other] < d[ti])))
        r = np.array(r); out[name] = {"n": len(r), "top5": round(float(np.mean(r <= N * 0.05)), 3), "median_rank": int(np.median(r))}
    return out
res["retrieval_by_style"] = style_strata()
# era of top match (production features are absolute locations)
gap = []; rng = np.random.default_rng(1)
for i in range(0, N, 4):
    d = np.sqrt(((F_PROD - F_PROD[i]) ** 2).sum(1)); d[pids == pids[i]] = np.inf; j = int(np.argmin(d)); gap.append(abs(int(yrs[j]) - int(yrs[i])))
rg = [abs(int(yrs[a]) - int(yrs[b])) for a, b in zip(rng.integers(0, N, 20000), rng.integers(0, N, 20000))]
res["era_of_top_match"] = {"production_share_within_3": round(float(np.mean(np.array(gap) <= 3)), 3), "random_share_within_3": round(float(np.mean(np.array(rg) <= 3)), 3), "median_gap": float(np.median(gap))}
gap2 = []
Fe = VARIANTS["era-relative locations"]
for i in range(0, N, 4):
    d = np.sqrt(((Fe - Fe[i]) ** 2).sum(1)); d[pids == pids[i]] = np.inf; j = int(np.argmin(d)); gap2.append(abs(int(yrs[j]) - int(yrs[i])))
res["era_of_top_match"]["era_relative_share_within_3"] = round(float(np.mean(np.array(gap2) <= 3)), 3)
# side asymmetry: how much do players differ left vs right (non-rim shots)?
asym = np.array([abs(shots[k]["left"] - shots[k]["right"]) / max(1, shots[k]["left"] + shots[k]["right"]) for k in keys])
res["side_asymmetry"] = {"median_abs_left_right_share_gap": round(float(np.median(asym)), 3), "share_over_20pct_gap": round(float(np.mean(asym > 0.2)), 3),
    "most_one_sided": sorted([(meta[k]["name"], k[1], round(float(a), 3)) for k, a in zip(keys, asym)], key=lambda t: -t[2])[:6]}
# percentile table check: rebuild from tuning players and compare with shipped meta
q = []
for i in range(N):
    if not tune[i]: continue
    for dd in (-1, 1):
        j = idx.get((pids[i], yrs[i] + dd))
        if j is not None: q.append(float(np.linalg.norm(F_PROD[i] - F_PROD[j])))
qs = np.percentile(q, np.arange(101))
shipped = json.load(open(os.path.join(D, "shot_patterns/meta.json")))
sq = shipped.get("quantiles") or shipped.get("q")
res["percentile_table"] = {"max_abs_diff_vs_shipped": round(float(np.max(np.abs(np.array(sq) - qs))), 6) if sq else "not found"}
# calibration on held-out players: own adjacent season percentile should be ~uniform
ad = [float(np.linalg.norm(F_PROD[qi] - F_PROD[ti])) for qi, ti in pairs]
pc = [100 * (1 - float(np.interp(x, qs, np.arange(101) / 100))) for x in ad]
res["calibration_heldout_deciles"] = [round(float(np.mean((np.array(pc) >= 10 * b) & (np.array(pc) < 10 * b + 10))), 3) for b in range(10)]
# share of #1 matches in each band
top_pct = []
for i in range(0, N, 3):
    if shots[keys[i]]["n"] < 300: continue
    d = np.sqrt(((F_PROD - F_PROD[i]) ** 2).sum(1)); d[pids == pids[i]] = np.inf; top_pct.append(100 * (1 - float(np.interp(float(d.min()), qs, np.arange(101) / 100))))
tp = np.array(top_pct)
res["number1_match_bands"] = {"very_similar_90plus": round(float(np.mean(tp >= 90)), 3), "similar_75_89": round(float(np.mean((tp >= 75) & (tp < 90))), 3), "loose_50_74": round(float(np.mean((tp >= 50) & (tp < 75))), 3), "no_close_under_50": round(float(np.mean(tp < 50)), 3), "median": round(float(np.median(tp)), 1)}
json.dump(res, open(os.path.join(OUT, "shooting_dna.json"), "w"), indent=1, default=str)
for k in ["pool", "retrieval_heldout", "retrieval_by_style", "era_of_top_match", "side_asymmetry", "percentile_table", "calibration_heldout_deciles", "number1_match_bands", "geometry"]:
    print(k, json.dumps(res[k], default=str))
print("coverage sample", {y: res["coverage"][y] for y in [1997, 2001, 2008, 2013, 2014, 2026]})
