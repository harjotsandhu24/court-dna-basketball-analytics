"""Headshot coverage report: which source the shared resolver (lib/photoManifest.ts) would use for each player.
Reads only committed files. Usage: python3 scripts/photos/coverage.py [current_nba_ids.json]"""
import json, collections, re, sys, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
J = lambda p: json.load(open(os.path.join(R, p)))
ids = J("public/photos/nba_ids.json")["map"]
ver = set(J("public/photos/nba_headshots.json")["ids"])
hist = J("public/photos/historical_headshots.json") if os.path.exists(os.path.join(R, "public/photos/historical_headshots.json")) else {"espn": {}, "bbref": []}
bref = set(hist["bbref"])
wm = {k for k, v in J("public/data/photo_manifest.json").items() if v["verification_status"] == "usable"}
pool = J("public/data/similarity_pool.json")
idx = J("public/data/players_index.json")

def source(key):
    m = re.match(r"^nba-(\d+)$", key)
    n = int(m.group(1)) if m else (int(ids[key]) if key in ids else None)
    if n is not None and n in ver: return "nba"
    if key in hist["espn"]: return "espn"
    if key in bref: return "bbref"
    if key in wm: return "wikimedia"
    return "tile"

ORDER = ["nba", "espn", "bbref", "wikimedia", "tile"]
def row(label, keys):
    c = collections.Counter(source(k) for k in keys); n = len(keys)
    photo = n - c["tile"]
    print(f"| {label} | {n:,} | " + " | ".join(f"{c[s]:,}" for s in ORDER) + f" | {100 * photo / n:.1f}% |")

print("| Group | n | NBA CDN | ESPN | Basketball-Reference | Wikimedia | Fallback tile | With a photo |")
print("|---|---|---|---|---|---|---|---|")
if len(sys.argv) > 1:
    cur = json.load(open(sys.argv[1]))
    row("Current-season players (2026-27)", [f"nba-{x}" for x in cur])
row("All historical players", list(idx))
row("Distinct players in the Style Match pool", sorted({r["player_id"] for r in pool}))
row("Qualified historical player-seasons", [r["player_id"] for r in pool])
by = collections.defaultdict(list)
for r in pool: by[(r["season"] - 1) // 5 * 5 + 1].append(r["player_id"])
for d in sorted(by): row(f"&nbsp;&nbsp;Player-seasons {d - 1}-{str(d)[-2:]} to {d + 3}-{str(d + 4)[-2:]}", by[d])
