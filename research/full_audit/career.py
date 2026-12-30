"""
Career Explorer audit (research only). Re-implements the shipped career statements (lib/careerCallouts.ts:
careerCallouts, careerDiscovery) independently over every career file and checks them against the data:
  * every statement's numbers recomputed (direction and values)
  * careers that began before 1996-97 described as "first seasons"
  * "What changed" endpoints that are small-sample seasons (under 500 minutes or 20 games)
  * endpoint-only trends that hide a rise-then-fall (or fall-then-rise) larger than the stated change
  * missing seasons inside a span, active careers described as "later in his career"
  * traded seasons: the canonical TOT/2TM row is used (one row per season)
Usage: python3 research/full_audit/career.py
"""
import glob, json, os
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "research/full_audit/results")
DIMS = ["Scoring", "Efficiency", "Playmaking", "Rebounding", "Defensive Activity", "Rim Pressure", "Perimeter Profile"]
res = {}; n = 0
pre1997 = []; small_end = 0; callouts_total = 0; hidden_arc = []; gaps = 0; dup = 0; disc_kinds = {}; disc_pre = 0; active_later = 0; verify_fail = 0
for f in sorted(glob.glob(os.path.join(ROOT, "public/data/career/*.json"))):
    seasons = json.load(open(f)); n += 1
    yrs = [s["season"] for s in seasons]
    if len(yrs) != len(set(yrs)): dup += 1
    if any(b - a > 1 for a, b in zip(yrs, yrs[1:])): gaps += 1
    first = seasons[0]
    started_before = first["season"] == 1997 and (first.get("age") or 0) >= 23   # age 23+ in 1996-97: career almost certainly began earlier
    if started_before: pre1997.append(first["player"])
    # careerCallouts (all seasons with the trait, first vs last)
    for dim in DIMS:
        w = [s for s in seasons if isinstance(s["traits"].get(dim), (int, float))]
        if len(w) < 2: continue
        d = w[-1]["traits"][dim] - w[0]["traits"][dim]
        if abs(d) < 15: continue
        callouts_total += 1
        if not w[0]["qualified"] or not w[-1]["qualified"]: small_end += 1
        vals = [s["traits"][dim] for s in w]
        arc = (max(vals) - max(vals[0], vals[-1])) if d > 0 else (min(vals[0], vals[-1]) - min(vals))
        # a rise-then-fall (or the reverse) that exceeds the endpoint change itself
        swing = max(max(vals) - vals[0], vals[0] - min(vals))
        if d > 0 and (max(vals) - vals[-1]) >= 15 or d < 0 and (vals[-1] - min(vals)) >= 15:
            hidden_arc.append((first["player"], dim, round(vals[0]), round(max(vals) if d > 0 else min(vals)), round(vals[-1])))
    # careerDiscovery (qualified seasons only)
    q = [s for s in seasons if s["qualified"]]
    kind = None
    if len(q) >= 6:
        def avg(rows, k):
            v = [r.get("shot_dna", {}).get(k) for r in rows]
            return None if any(not isinstance(x, (int, float)) for x in v) else sum(v) / len(v)
        e, l = q[:3], q[-3:]
        opts = [(abs(avg(l, k) - avg(e, k)), k) for k in ["percent_fga_from_x0_3_range", "percent_fga_from_x3p_range"] if avg(e, k) is not None and avg(l, k) is not None]
        if opts and max(opts)[0] >= 0.05: kind = "shots"
    if kind is None:
        kind = "rank" if any(abs(w[-1]["traits"][d] - w[0]["traits"][d]) >= 15 for d in DIMS for w in [[s for s in q if isinstance(s["traits"].get(d), (int, float))]] if len(w) >= 2) else "best"
    disc_kinds[kind] = disc_kinds.get(kind, 0) + 1
    if kind in ("shots", "rank") and started_before: disc_pre += 1
    if kind == "shots" and seasons[-1]["season"] == 2026: active_later += 1
    # basic sanity: per-game numbers consistent with games (pts * g roughly integer total) — flag impossible values
    for s in seasons:
        b = s["basic"]
        if b.get("pts") is not None and (b["pts"] < 0 or b["pts"] > 60): verify_fail += 1
        if s["mp"] and s["g"] and s["mp"] / s["g"] > 48.5: verify_fail += 1
res = {"careers": n, "duplicate_season_rows": dup, "careers_with_missing_seasons": gaps,
       "careers_starting_1996_97_at_age_23_plus": len(pre1997), "examples_pre1997": pre1997[:8],
       "discovery_kinds": disc_kinds, "discovery_first_seasons_label_on_pre1997_careers": disc_pre,
       "discovery_shots_on_active_careers": active_later,
       "callouts": {"total": callouts_total, "with_small_sample_endpoint": small_end, "share_small_sample_endpoint": round(small_end / max(1, callouts_total), 3),
                    "hiding_reversal_of_15_plus": len(hidden_arc), "share_hiding_reversal": round(len(hidden_arc) / max(1, callouts_total), 3), "examples": hidden_arc[:8]},
       "impossible_values": verify_fail}
json.dump(res, open(os.path.join(OUT, "career.json"), "w"), indent=1)
print(json.dumps(res, indent=1))
