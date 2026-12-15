#!/usr/bin/env python3
"""
Shooting DNA benchmarks (Shot Profiles, V1): for each season, the shot-selection shares of every player with at least
MIN_FGA located regular-season attempts, so a player can be ranked against the same NBA season (era-relative).

Input:  public/data/shots/<season>/<player>.json (the packed located-shot files; nothing else is read)
Output: public/data/shooting_dna/<season>.json

Groups are unions of the existing court zones, so nothing is counted twice:
  close  = 0-3 ft + 3-10 ft two-pointers          (zones x0_3, x3_10)
  mid    = 10-16 ft + 16 ft-to-the-line two-pointers (zones x10_16, x16_3p)
  three  = every three-point attempt                (zones x3p, x3d; the recorded shot type decides, as on the court)
  corner = corner threes as a share of his threes: a three recorded at most CORNER_Y_MAX tenths of a foot above the
           hoop (below the break, where the line is straight). Checked against Basketball-Reference's corner share.
Rebuild: python3 scripts/build_shooting_dna_benchmarks.py  (deterministic; mirrored by lib/shootingDna.ts)
"""
import glob
import json
import os

ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "data")
MIN_FGA = 300
MIN_THREES = 50
CORNER_Y_MAX = 92


def decode(s):
    for i in range(0, len(s), 5):
        x = int(s[i:i + 2], 36) - 250
        y = int(s[i + 2:i + 4], 36) - 100
        flag = ord(s[i + 4]) - 48
        yield x, y, flag & 1 == 1, flag & 2 == 2


def profile(f):
    n = close = mid = three = corner = 0
    for x, y, _made, is3 in decode(f["s"]):
        n += 1
        if is3:
            three += 1
            if y <= CORNER_Y_MAX:
                corner += 1
        elif x * x + y * y < 10000:
            close += 1
        else:
            mid += 1
    return n, close, mid, three, corner


def main():
    out_dir = os.path.join(ROOT, "shooting_dna")
    os.makedirs(out_dir, exist_ok=True)
    seasons = sorted(d for d in os.listdir(os.path.join(ROOT, "shots")) if d.isdigit())
    for season in seasons:
        cols = {"close": [], "mid": [], "three": [], "corner": []}
        for path in sorted(glob.glob(os.path.join(ROOT, "shots", season, "*.json"))):
            if path.endswith("manifest.json"):
                continue
            with open(path) as fh:
                f = json.load(fh)
            n, close, mid, three, corner = profile(f)
            if n < MIN_FGA:
                continue
            cols["close"].append(close / n)
            cols["mid"].append(mid / n)
            cols["three"].append(three / n)
            if three >= MIN_THREES:
                cols["corner"].append(corner / three)
        doc = {
            "v": 1,
            "season": int(season),
            "min_fga": MIN_FGA,
            "min_threes": MIN_THREES,
            "corner_y_max": CORNER_Y_MAX,
            "players": len(cols["close"]),
            "corner_players": len(cols["corner"]),
            # sorted shares (4 decimals): a percentile is the share of these strictly below (or above) the player's value
            **{k: sorted(round(v, 4) for v in vals) for k, vals in cols.items()},
        }
        with open(os.path.join(out_dir, f"{season}.json"), "w") as fh:
            json.dump(doc, fh, separators=(",", ":"))
        print(season, doc["players"], doc["corner_players"])


if __name__ == "__main__":
    main()
