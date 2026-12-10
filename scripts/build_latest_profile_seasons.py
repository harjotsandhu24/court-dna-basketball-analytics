"""For each player the live bridge links (lib/live/data/historical-bridge.json), the latest season with a COURT DNA
profile (public/data/players_index.json `seasons`), so the current-season page can link "View <name>'s <season> profile"
without loading the whole index on the server. Writes lib/live/data/latest-profile-season.json.
Usage: python3 scripts/build_latest_profile_seasons.py
"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bridge = json.load(open(os.path.join(ROOT, "lib/live/data/historical-bridge.json")))["map"]
idx = json.load(open(os.path.join(ROOT, "public/data/players_index.json")))
out = {v[0]: max(idx[v[0]]["seasons"]) for v in bridge.values() if v[0] in idx and idx[v[0]]["seasons"]}
json.dump(dict(sorted(out.items())), open(os.path.join(ROOT, "lib/live/data/latest-profile-season.json"), "w"), separators=(",", ":"))
print(len(out), "players")
