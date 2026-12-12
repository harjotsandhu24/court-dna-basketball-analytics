"""Seasons a player actually played that COURT DNA's analytics don't cover (owner, Phase 2 review: Curry played five
games in 2019-20, so Career Explorer shouldn't treat that year as if he didn't play).

The analytics keep their own rule: a season needs 250+ minutes for a profile, Playing Style, archetype and similarity
(analysis/config.py CAREER_DISPLAY_MIN_MINUTES). This script adds, for every player in the players index, the NBA
seasons from 1996-97 to 2025-26 that exist in the source's per-game table but not in his career file: per-game box
score numbers only (no percentiles, no archetype), marked coverage "basic".

Source: Basketball-Reference via Sumitro Datta's dataset, "Player Per Game.csv", the exact export the site was built
from (its SHA-256 must equal public/data/meta.json source_checksums; a different export is refused). A traded player's
season uses the multi-team row (2TM, 3TM...), as the canonical pipeline does.

Writes public/data/career_basic/<player_id>.json and public/data/career_basic/index.json (the player ids that have any).
Usage: python3 scripts/build_career_basic.py "/path/to/Player Per Game.csv"
"""
import hashlib, json, math, os, re, sys
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")
SEASON_MIN, SEASON_MAX = 1997, 2026


def label(y):
    return f"{y - 1}-{str(y)[2:]}"


def num(v, nd=1):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else round(float(v), nd)


def main(src):
    want = json.load(open(os.path.join(DATA, "meta.json")))["source_checksums"]["Player Per Game.csv"]
    got = hashlib.sha256(open(src, "rb").read()).hexdigest()
    if got != want:
        sys.exit(f"Refusing: {src} is not the export the site was built from (sha256 {got[:12]} != {want[:12]}).")
    idx = json.load(open(os.path.join(DATA, "players_index.json")))
    have = {(pid, s) for pid, e in idx.items() for s in e["seasons"]}
    p = pd.read_csv(src)
    p = p[(p.lg == "NBA") & p.season.between(SEASON_MIN, SEASON_MAX) & p.player_id.isin(idx.keys())].copy()
    p["is_multi"] = p.team.astype(str).str.match(r"^(\dTM|TOT)$")
    out = {}
    for (pid, season), g in p.groupby(["player_id", "season"]):
        if (pid, season) in have:
            continue
        multi = g[g.is_multi]
        row = (multi if len(multi) else g).iloc[0]
        teams = [t for t in g[~g.is_multi].team.astype(str).tolist()]
        out.setdefault(pid, []).append({
            "season": int(season), "season_label": label(int(season)), "team": str(row.team), "teams": teams or [str(row.team)],
            "g": int(row.g), "mpg": num(row.mp_per_game),
            "basic": {"pts": num(row.pts_per_game), "trb": num(row.trb_per_game), "ast": num(row.ast_per_game), "stl": num(row.stl_per_game),
                      "blk": num(row.blk_per_game), "fg_percent": num(row.fg_percent, 3), "x3p_percent": num(row.x3p_percent, 3), "ft_percent": num(row.ft_percent, 3)},
            "coverage": "basic",
        })
    d = os.path.join(DATA, "career_basic")
    os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):
        os.remove(os.path.join(d, f))
    for pid, rows in out.items():
        json.dump(sorted(rows, key=lambda r: r["season"]), open(os.path.join(d, f"{pid}.json"), "w"), separators=(",", ":"))
    json.dump(sorted(out), open(os.path.join(d, "index.json"), "w"), separators=(",", ":"))
    print(f"{sum(len(v) for v in out.values())} basic-only seasons for {len(out)} players")


if __name__ == "__main__":
    main(sys.argv[1])
