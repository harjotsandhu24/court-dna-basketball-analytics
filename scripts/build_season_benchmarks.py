"""Season scoring baseline for Career Explorer (owner, Phase 2 review: "how does his PPG compare with a typical NBA
player that season?").

Definition: for each season 1996-97 to 2025-26, the AVERAGE (arithmetic mean) points per game of that season's
eligible players, i.e.
players with 500+ minutes and 20+ games (the same group the Playing Style percentiles rank against; analysis/config.py
QUALIFIED_MIN_MINUTES / QUALIFIED_MIN_GAMES). Individual player PPG, not team scoring. A traded player counts once,
with his full-season line (the canonical row).

Source: public/data/seasons/<season>.json, the site's own player-season records. They hold every player with 250+
minutes, so every 500+ minute player is in them; the script checks the count against a sanity floor so a partial
season can't pass as the league.

Each eligible player counts once (an unweighted mean of the players' published per-game averages), so this is the
"eligible-player average", not a league-wide scoring rate (total points / total games would weight players by games).
Until Dec 10 the site showed the median here; owner's review asked for the average. The median is no longer written,
so it can't be shown under the wrong name.

Writes public/data/season_benchmarks.json: {"<season>": {"mean_ppg" (1 decimal, halves up), "mean_ppg_exact", "n", "rule"}}.
Usage: python3 scripts/build_season_benchmarks.py
"""
import json, os, statistics
from decimal import Decimal, ROUND_HALF_UP

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")
MIN_MP, MIN_G = 500, 20
RULE = "Average (arithmetic mean) points per game of players with 500+ minutes and 20+ games that season"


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
        mean = statistics.fmean(pts)
        out[str(season)] = {"mean_ppg": half_up(mean), "mean_ppg_exact": round(mean, 6), "n": len(pts), "rule": RULE}
    json.dump(out, open(os.path.join(DATA, "season_benchmarks.json"), "w"), indent=1)
    print({k: (v["mean_ppg"], v["n"]) for k, v in list(out.items())[::5]})


if __name__ == "__main__":
    main()
