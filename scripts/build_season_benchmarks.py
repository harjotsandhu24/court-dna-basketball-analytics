"""Season scoring baseline for Career Explorer (owner, Phase 2 review: "how does his PPG compare with a typical NBA
player that season?").

Definition: for each season 1996-97 to 2025-26, the MEDIAN points per game of that season's rotation players, i.e.
players with 500+ minutes and 20+ games (the same group the Playing Style percentiles rank against; analysis/config.py
QUALIFIED_MIN_MINUTES / QUALIFIED_MIN_GAMES). Individual player PPG, not team scoring. A traded player counts once,
with his full-season line (the canonical row).

Source: public/data/seasons/<season>.json, the site's own player-season records. They hold every player with 250+
minutes, so every 500+ minute player is in them; the script checks the count against a sanity floor so a partial
season can't pass as the league.

Writes public/data/season_benchmarks.json: {"<season>": {"median_ppg", "mean_ppg", "n", "rule"}}.
Usage: python3 scripts/build_season_benchmarks.py
"""
import json, os, statistics
from decimal import Decimal, ROUND_HALF_UP

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")
MIN_MP, MIN_G = 500, 20
RULE = "Median points per game of players with 500+ minutes and 20+ games that season"


def half_up(v):
    """One decimal, halves rounded up (8.45 -> 8.5), as the site rounds; Python's round() would give 8.4."""
    return float(Decimal(repr(v)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def main():
    out = {}
    for season in range(1997, 2027):
        recs = json.load(open(os.path.join(DATA, "seasons", f"{season}.json")))
        pts = [r["basic"]["pts"] for r in recs if (r.get("mp") or 0) >= MIN_MP and (r.get("g") or 0) >= MIN_G and r["basic"].get("pts") is not None]
        # Lockout 1998-99 (50 games) and 2011-12 (66) still have 250+ such players; anything far below means missing data.
        if len(pts) < 200:
            raise SystemExit(f"{season}: only {len(pts)} qualified players; refusing to call that the league")
        # The eligible players' PPG, highest first, so a season's PPG can be ranked against the same group
        # ("27.6 PPG, 9th of 377 eligible players"). Added for the archetype explanations; the median is unchanged.
        out[str(season)] = {"median_ppg": half_up(statistics.median(pts)), "mean_ppg": half_up(statistics.fmean(pts)), "n": len(pts), "rule": RULE, "ppg_desc": sorted(pts, reverse=True)}
    json.dump(out, open(os.path.join(DATA, "season_benchmarks.json"), "w"), separators=(",", ":"))
    print({k: (v["median_ppg"], v["n"]) for k, v in list(out.items())[::5]})


if __name__ == "__main__":
    main()
