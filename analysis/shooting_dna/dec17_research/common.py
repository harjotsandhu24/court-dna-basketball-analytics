"""Shared loaders for the Dec 17 research (not part of the app).

Frozen Shot Patterns pieces are imported from scripts/build_shot_patterns.py so nothing is re-implemented: the same
grid, zones, smoothing, volume weight, distance and the published quantiles in public/data/shot_patterns/meta.json.

Inputs (scratch, outside the repo):
  /tmp/sdna/seasons.pkl          analysis/shooting_dna/phase_b/load.py (historical packed shots, chronological order:
                                 the importer sorts each player-season by GAME_ID, GAME_EVENT_ID; no game boundaries)
  /tmp/live27/*.parquet          2026-27 game_events and player_game_logs from basketball-data.billmill.org (llimllib)
"""
import importlib.util
import json
import os
import pickle
import zlib

import numpy as np

REPO = os.path.join(os.path.dirname(__file__), "..", "..", "..")
spec = importlib.util.spec_from_file_location("bsp", os.path.join(REPO, "scripts", "build_shot_patterns.py"))
bsp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bsp)

META = json.load(open(os.path.join(REPO, "public", "data", "shot_patterns", "meta.json")))
Q = np.array(json.loads(META["quantiles"]) if isinstance(META["quantiles"], str) else META["quantiles"], float)
SITE = bsp.SITE_ZONES


def pct_from(q, d):
    return 100.0 * (1.0 - np.interp(d, q, np.arange(len(q)) / (len(q) - 1)))


def pct(d):
    """The frozen shooting percentile (completed seasons)."""
    return pct_from(Q, d)


def tune_player(pid):
    return zlib.crc32(("phaseB" + pid).encode()) % 10 < 6


def feat(x, y, t, mp, n_scale=1.0):
    """Frozen features for any set of shots. mp = minutes those shots were taken in (per-36 volume)."""
    gr = bsp.grid(x, y).astype(float)[None, :]
    zc = np.bincount(bsp.model_zones(x, y, t), minlength=7).astype(float)[None, :]
    return bsp.features(gr, zc, np.array([mp], float))[0]


def load_hist():
    S = pickle.load(open("/tmp/sdna/seasons.pkl", "rb"))
    return S


def build_pool(S):
    keys = sorted(k for k, s in S.items() if s.get("qualified") and len(s["x"]) >= bsp.POOL_MIN and s.get("mp"))
    F = np.array([feat(S[k]["x"].astype(int), S[k]["y"].astype(int), S[k]["t"].astype(int), S[k]["mp"]) for k in keys])
    return keys, F


def site_profile(x, y, t, m):
    sz = bsp.site_zones(x.astype(int), y.astype(int), t.astype(int))
    z = np.bincount(sz, minlength=7)
    mk = np.bincount(sz, weights=m.astype(float), minlength=7)
    return z, mk
