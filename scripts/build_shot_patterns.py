#!/usr/bin/env python3
"""
Season Shooting DNA (Phase C, owner-approved Dec 15, 2026): Shot Patterns matches, Shooting Identity measures and
Shooting Evolution histories, all from the packed located-shot files and the season files. Deterministic.

Shot Patterns is the method frozen and validated in Phase B (docs/shooting-dna-similarity.md). Do not change its
constants without a new validation round:
  * pool: qualified seasons (500+ minutes, 20+ games) with POOL_MIN located shots, 1996-97 to 2025-26
  * where he shot: 3 ft cells on the half court, left and right merged, every shot under 4 ft in one rim cell
    (before 2013-14 many rim shots are stored at the hoop centre); shares smoothed by GRID_ALPHA, square-rooted
  * how often: attempts per 36 minutes in seven model zones, square-rooted, times VOLUME_WEIGHT
  * distance: Euclidean; matches are other players only
  * shooting percentile: 100 x (1 - F(d)), F = the distribution of each tuning player's distance to his own adjacent
    season (tuning players: crc32("phaseB" + player_id) % 10 < 6), as 101 quantiles, linearly interpolated
The model's seven zones (corner three at most 8.7 ft above the hoop) are internal to the frozen method. Everything shown
to fans (identity, evolution, explanations) uses the site's court zones: rim 0-3 ft, short 3-10 ft, mid 10-16 ft, long
two 16 ft to the line, corner three (at most 9.2 ft above the hoop, as in Shooting DNA V1), above-the-break three, deep
three (30+ ft).

Output:
  public/data/shot_patterns/<season>/<player>.json   one file per qualified season with QUERY_MIN located shots
  public/data/shot_patterns/players/<player>.json    every season with a shot file (Shooting Evolution)
  public/data/shot_patterns/meta.json                constants, quantiles and pool size (also used by the tests)
Rebuild: python3 scripts/build_shot_patterns.py
"""
import glob
import json
import os
import zlib

import numpy as np

ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "data")
OUT = os.path.join(ROOT, "shot_patterns")
SEASONS = range(1997, 2027)

POOL_MIN = 200          # frozen pool (Phase B)
QUERY_MIN = 300         # approved minimum for comparisons (Shooting DNA V1, MIN_COMPARE_FGA)
GRID_ALPHA = 0.2
VOLUME_WEIGHT = 0.35
GX = np.arange(0, 27.6, 3.0)
GY = np.arange(-5.5, 33, 3.0)
NEXT = 2                # next-closest matches shown
MIN_THREES = 50         # deep and corner shares of threes need this many threes (as V1)
CORNER_Y_MAX = 92       # site corner rule (tenths of a foot above the hoop)

SITE_ZONES = ["rim", "short", "mid", "long2", "corner3", "ab3", "deep3"]


def decode(s):
    n = len(s) // 5
    a = np.frombuffer(s.encode(), dtype=np.uint8).reshape(n, 5).astype(np.int32)
    b36 = lambda c: np.where(c >= 97, c - 87, c - 48)
    x = b36(a[:, 0]) * 36 + b36(a[:, 1]) - 250
    y = b36(a[:, 2]) * 36 + b36(a[:, 3]) - 100
    f = a[:, 4] - 48
    return x, y, (f & 1), (f & 2) >> 1


def model_zones(x, y, t):
    d2 = x * x + y * y
    z = np.where(d2 < 900, 0, np.where(d2 < 10000, 1, np.where(d2 < 25600, 2, 3)))
    return np.where(t == 1, np.where(d2 >= 90000, 6, np.where(y <= 87, 4, 5)), z)


def site_zones(x, y, t):
    d2 = x * x + y * y
    z = np.where(d2 < 900, 0, np.where(d2 < 10000, 1, np.where(d2 < 25600, 2, 3)))
    return np.where(t == 1, np.where(d2 >= 90000, 6, np.where(y <= CORNER_Y_MAX, 4, 5)), z)


def grid(x, y):
    rim = (x * x + y * y) < 1600
    h = np.histogram2d(np.clip(np.abs(x[~rim]) / 10, 0, 26.9), np.clip(y[~rim] / 10, -5.4, 31.9), bins=[GX, GY])[0]
    return np.r_[rim.sum(), h.ravel()]


def shares(c, alpha):
    c = c + alpha
    return c / c.sum(1, keepdims=True)


def features(gr, zc, mp):
    return np.c_[np.sqrt(shares(gr, GRID_ALPHA)), np.sqrt(zc * 36 / mp[:, None]) * VOLUME_WEIGHT]


def r1(v):
    return round(float(v), 1)


def main():
    meta, shots = {}, {}
    for yr in SEASONS:
        with open(os.path.join(ROOT, "seasons", f"{yr}.json")) as fh:
            for r in json.load(fh):
                sd = r.get("shot_dna") or {}
                meta[(r["player_id"], yr)] = dict(name=r["player"], team=r["team"], stints=r.get("team_stints") or [],
                                                  g=r["g"], mp=r["mp"], q=bool(r["qualified"]),
                                                  a2=sd.get("percent_assisted_x2p_fg"))
        for p in sorted(glob.glob(os.path.join(ROOT, "shots", str(yr), "*.json"))):
            if p.endswith("manifest.json"):
                continue
            with open(p) as fh:
                f = json.load(fh)
            if not f.get("s"):
                continue
            x, y, m, t = decode(f["s"])
            sz = site_zones(x, y, t)
            shots[(f["player_id"], yr)] = dict(
                n=len(x), zc=np.bincount(model_zones(x, y, t), minlength=7), gr=grid(x, y),
                sz=np.bincount(sz, minlength=7), sm=np.bincount(sz, weights=m, minlength=7).astype(int),
                status=f.get("status"), coverage=f.get("coverage"))

    # ---- Frozen Shot Patterns pool and features ----
    keys = sorted(k for k, s in shots.items() if meta.get(k, {}).get("q") and s["n"] >= POOL_MIN)
    idx = {k: i for i, k in enumerate(keys)}
    ZC = np.array([shots[k]["zc"] for k in keys], float)
    GR = np.array([shots[k]["gr"] for k in keys], float)
    MP = np.array([meta[k]["mp"] for k in keys], float)
    F = features(GR, ZC, MP)
    pids = np.array([k[0] for k in keys])
    yrs = np.array([k[1] for k in keys])
    tune = np.array([zlib.crc32(("phaseB" + p).encode()) % 10 < 6 for p in pids])
    adj = []
    for i, (p, y) in enumerate(keys):
        if not tune[i]:
            continue
        for d in (-1, 1):
            j = idx.get((p, y + d))
            if j is not None:
                adj.append(float(np.linalg.norm(F[i] - F[j])))
    q = np.percentile(np.array(adj), np.arange(101))
    pct = lambda d: 100.0 * (1.0 - float(np.interp(d, q, np.arange(101) / 100.0)))

    os.makedirs(os.path.join(OUT, "players"), exist_ok=True)

    # ---- Same-season cohorts for Shooting Identity (players with QUERY_MIN located shots, like V1) ----
    def measures(k):
        s, mt = shots[k], meta.get(k)
        n = s["n"]
        z = s["sz"]
        threes = int(z[4:].sum())
        out = {f"z_{name}": z[i] / n for i, name in enumerate(SITE_ZONES)}
        out["three"] = threes / n
        out["midall"] = (z[2] + z[3]) / n
        out["per36"] = n * 36 / mt["mp"] if mt and mt["mp"] else None
        out["deep_of3"] = z[6] / threes if threes >= MIN_THREES else None
        out["corner_of3"] = z[4] / threes if threes >= MIN_THREES else None
        out["unast2"] = (1 - mt["a2"]) if mt and mt["a2"] is not None else None
        return out

    cohorts = {}
    for yr in SEASONS:
        ks = [k for k in shots if k[1] == yr and shots[k]["n"] >= QUERY_MIN and k in meta]
        ms = {k: measures(k) for k in ks}
        cohorts[yr] = ms

    def rank(yr, k, name):
        v = cohorts[yr][k][name]
        if v is None:
            return None
        vals = [m[name] for m in cohorts[yr].values() if m[name] is not None]
        below = sum(1 for w in vals if w < v - 1e-12)
        above = sum(1 for w in vals if w > v + 1e-12)
        return [round(v, 4), below, above, len(vals)]

    def profile(k):
        s, mt = shots[k], meta[k]
        return dict(id=k[0], season=k[1], name=mt["name"], team=mt["team"], stints=mt["stints"], n=int(s["n"]),
                    per36=r1(s["n"] * 36 / mt["mp"]), z=[int(v) for v in s["sz"]], m=[int(v) for v in s["sm"]],
                    unast2=None if mt["a2"] is None else round(1 - mt["a2"], 3))

    league = {}
    for yr in SEASONS:
        tot = np.zeros(7)
        for k, s in shots.items():
            if k[1] == yr:
                tot += s["sz"]
        league[yr] = [round(float(v), 4) for v in tot / tot.sum()]

    written = 0
    for k in keys:
        s = shots[k]
        if s["n"] < QUERY_MIN:
            continue
        i = idx[k]
        d = np.linalg.norm(F - F[i], axis=1)
        d[pids == k[0]] = np.inf
        # The closest season, then the closest seasons of other players (one per player), so the list names different
        # shooters; the distances and percentiles are the frozen method's.
        ms, seen = [], set()
        for j in np.argsort(d, kind="stable"):
            if len(ms) > NEXT or not np.isfinite(d[j]):
                break
            if keys[j][0] in seen:
                continue
            seen.add(keys[j][0])
            prof = profile(keys[j])
            prof["pct"] = r1(pct(d[j]))
            prof["league"] = league[keys[j][1]]
            ms.append(prof)
        me = profile(k)
        me["league"] = league[k[1]]
        identity = {name: rank(k[1], k, name) for name in
                    ["per36", "three", "midall", "deep_of3", "corner_of3", "unast2"] + [f"z_{z}" for z in SITE_ZONES]}
        doc = dict(v=1, season=k[1], player=me, pct=ms[0]["pct"], matches=ms, identity=identity,
                   cohort=len(cohorts[k[1]]))
        os.makedirs(os.path.join(OUT, str(k[1])), exist_ok=True)
        with open(os.path.join(OUT, str(k[1]), f"{k[0]}.json"), "w") as fh:
            json.dump(doc, fh, separators=(",", ":"), ensure_ascii=False)
        written += 1

    # ---- Shooting Evolution: every season with a shot file ----
    by_player = {}
    for k in sorted(shots):
        mt = meta.get(k)
        if not mt:
            continue
        s = shots[k]
        by_player.setdefault(k[0], []).append(dict(
            season=k[1], team=mt["team"], g=mt["g"], mp=round(mt["mp"]), q=mt["q"], n=int(s["n"]),
            z=[int(v) for v in s["sz"]], status=s["status"], match=bool(s["n"] >= QUERY_MIN and k in idx)))
    # Seasons he played that COURT DNA holds only as a basic box score (no season record, so no shot file): listed with
    # their games so the history never skips a season without saying why.
    for p, rows in by_player.items():
        bp = os.path.join(ROOT, "career_basic", f"{p}.json")
        if os.path.exists(bp):
            with open(bp) as fh:
                have = {r["season"] for r in rows}
                for b in json.load(fh):
                    if b["season"] not in have and b["season"] in SEASONS:
                        rows.append(dict(season=b["season"], team=b["team"], g=b["g"], n=None, basic=True))
            rows.sort(key=lambda r: r["season"])
    for p, rows in by_player.items():
        with open(os.path.join(OUT, "players", f"{p}.json"), "w") as fh:
            json.dump(dict(v=1, id=p, name=next(meta[(p, r["season"])]["name"] for r in reversed(rows) if (p, r["season"]) in meta), seasons=rows,
                                league={str(r["season"]): league[r["season"]] for r in rows if r.get("n")}), fh,
                      separators=(",", ":"), ensure_ascii=False)

    with open(os.path.join(OUT, "meta.json"), "w") as fh:
        json.dump(dict(v=1, method="Shot Patterns (Phase B frozen)", pool=len(keys), pool_min=POOL_MIN,
                       query_min=QUERY_MIN, grid_alpha=GRID_ALPHA, volume_weight=VOLUME_WEIGHT,
                       tuning_pairs=len(adj), quantiles=[round(float(v), 6) for v in q], files=written,
                       zones=SITE_ZONES, corner_y_max=CORNER_Y_MAX, min_threes=MIN_THREES), fh, indent=1)
    print(f"pool {len(keys)} seasons; {written} match files; {len(by_player)} evolution files")


if __name__ == "__main__":
    main()
