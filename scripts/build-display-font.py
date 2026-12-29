"""Builds app/fonts/anton-latin-and-ext-400-normal.woff2: @fontsource/anton's Basic Latin and Latin Extended subsets
merged into one file (same metrics), so every player name's letters come from Anton. Needs fontTools and brotli.
Usage: python3 scripts/build-display-font.py"""
import os, tempfile
from fontTools.ttLib import TTFont
from fontTools.merge import Merger
src = "node_modules/@fontsource/anton/files/"
with tempfile.TemporaryDirectory() as tmp:
    parts = []
    for sub in ("latin", "latin-ext"):
        t = TTFont(f"{src}anton-{sub}-400-normal.woff2"); t.flavor = None
        parts.append(os.path.join(tmp, f"{sub}.ttf")); t.save(parts[-1])
    m = Merger().merge(parts); m.flavor = "woff2"; m.save("app/fonts/anton-latin-and-ext-400-normal.woff2")
print("wrote app/fonts/anton-latin-and-ext-400-normal.woff2")
