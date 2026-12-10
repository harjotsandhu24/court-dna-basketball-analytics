"""
Measured statistics behind the archetype explanations (Phase 2 factual audit, Dec 9).

The archetype card states real numbers under each plain-language reason. Some of those numbers are not in the
exported season records (free-throw rate, true shooting), and every comparison the card makes ("9th of 377 eligible
players") must be computed against the same season's eligible group. This script computes them once, at build time,
so the browser never infers a raw statistic from a standardized value.

For every player-season in public/data/seasons/*.json it writes public/data/career_explain/{player_id}.json:
  { "<season>": { "<stat>": [value, rank, of, tied] , ... } }
  - value: the measured statistic (per-game box score, shot share, or source Advanced.csv value)
  - rank / of / tied: rank among that season's eligible players (500+ minutes and 20+ games, the same group as the
    Playing Style percentiles and the PPG median), highest first; tied = another eligible player has the same value.
    rank/of/tied are null for a player outside the eligible group, so the card never ranks him.
  - a stat with no measured value is omitted, so the card never makes a claim without data.

Free-throw rate and true shooting come from the pipeline's own source, Advanced.csv, verified against the checksum in
public/data/meta.json and joined with the pipeline's traded-player rule (aggregate 2TM/3TM/... row if present).
The analytics, percentiles and archetypes are not touched.

Usage: python3 scripts/build_career_explain.py /path/to/Advanced.csv
"""
import csv
import hashlib
import json
import os
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")
MIN_MP, MIN_G = 500, 20

# stat key -> how to read it from a season record (None = from Advanced.csv)
STATS = {
    "pts": lambda r: r["basic"].get("pts"),
    "ast": lambda r: r["basic"].get("ast"),
    "trb": lambda r: r["basic"].get("trb"),
    "stl": lambda r: r["basic"].get("stl"),
    "blk": lambda r: r["basic"].get("blk"),
    "rim": lambda r: (r.get("shot_dna") or {}).get("percent_fga_from_x0_3_range"),
    "three": lambda r: (r.get("shot_dna") or {}).get("percent_fga_from_x3p_range"),
}
ADV = {"ftr": "f_tr", "ts": "ts_percent"}


def num(v):
    try:
        return None if v in ("", "NA", None) else float(v)
    except ValueError:
        return None


def advanced(path):
    want = json.load(open(os.path.join(DATA, "meta.json")))["source_checksums"]["Advanced.csv"]
    got = hashlib.sha256(open(path, "rb").read()).hexdigest()
    if got != want:
        sys.exit(f"Advanced.csv checksum {got} doesn't match the pipeline source {want}")
    rows = defaultdict(list)
    for r in csv.DictReader(open(path)):
        if r["lg"] == "NBA":
            rows[(r["player_id"], int(r["season"]))].append(r)
    out = {}
    for k, rs in rows.items():
        agg = [r for r in rs if r["team"][:1].isdigit() and r["team"].endswith("TM")]
        if agg or len(rs) == 1:
            out[k] = (agg or rs)[0]
    return out


def main(path):
    adv = advanced(path)
    per_player = defaultdict(dict)
    seasons = sorted(int(f[:-5]) for f in os.listdir(os.path.join(DATA, "seasons")) if f.endswith(".json"))
    for season in seasons:
        recs = json.load(open(os.path.join(DATA, "seasons", f"{season}.json")))
        vals = {}
        for r in recs:
            a = adv.get((r["player_id"], season))
            v = {k: f(r) for k, f in STATS.items()}
            v.update({k: num(a[c]) if a else None for k, c in ADV.items()})
            vals[r["player_id"]] = {k: x for k, x in v.items() if x is not None}
        elig = [r["player_id"] for r in recs if (r.get("mp") or 0) >= MIN_MP and (r.get("g") or 0) >= MIN_G]
        for r in recs:
            pid = r["player_id"]
            row = {}
            for k, x in vals[pid].items():
                if pid in elig:
                    pool = [vals[e][k] for e in elig if k in vals[e]]
                    rank = 1 + sum(1 for y in pool if y > x + 1e-9)
                    tied = sum(1 for y in pool if abs(y - x) <= 1e-9) > 1
                    row[k] = [x, rank, len(pool), tied]
                else:
                    row[k] = [x, None, None, None]
            per_player[pid][str(season)] = row
    d = os.path.join(DATA, "career_explain")
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):
        os.remove(os.path.join(d, f))
    for pid, rows in per_player.items():
        json.dump(rows, open(os.path.join(d, f"{pid}.json"), "w"), separators=(",", ":"))
    print(f"{sum(len(v) for v in per_player.values())} player-seasons, {len(per_player)} players")


if __name__ == "__main__":
    main(sys.argv[1])
