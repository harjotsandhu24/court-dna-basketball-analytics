"""Before/after examples: top-3 Style Match for well-known seasons, former group weights vs equal weights, with labels."""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compare_lib import Z, W_PROD, pid, season, rows, OUT
names = np.array([e["player"] for e in rows])
pt = json.load(open(os.path.join(OUT, "pair_table.json")))
old_p90 = 83.9  # the former "Very similar" bar (p90 of random pairs under the old weights)
EX = [("jokicni01", 2022), ("curryst01", 2016), ("onealsh01", 2000), ("duncati01", 2003), ("jamesle01", 2013), ("hardeja01", 2019), ("gobertru01", 2022), ("iversal01", 2001)]
def score(d): return 100 - 20 * np.sqrt(d)
out = []
for p, s in EX:
    i = np.where((pid == p) & (season == s))[0]
    if not len(i): continue
    i = i[0]; row = {"season": f"{names[i]} {s}"}
    for lab, w, very in [("before", W_PROD, old_p90), ("after", np.ones(12) / 12, pt["own"]["top10"])]:
        d = ((Z - Z[i]) ** 2) @ w; d[pid == p] = np.inf
        top = []
        seen = set()
        for j in np.argsort(d):
            if pid[j] in seen: continue
            seen.add(pid[j]); sc = float(score(d[j]))
            top.append(f"{names[j]} {season[j]} ({sc:.1f}{', very similar' if sc >= very else ''})")
            if len(top) == 3: break
        row[lab] = top
    out.append(row)
json.dump(out, open(os.path.join(OUT, "examples.json"), "w"), indent=1)
for r in out: print(r["season"], "\n  before:", "; ".join(r["before"]), "\n  after: ", "; ".join(r["after"]))
