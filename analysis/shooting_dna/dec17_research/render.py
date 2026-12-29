"""Shot-chart sheets for the research report (made = green dot, missed = orange x), same court geometry as the app."""
import json, pickle, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
from common import *
S = load_hist(); L = pickle.load(open('/tmp/sdna/d17_live.pkl', 'rb')); G = L['games']
FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
FS = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12)
W, H = 300, 282  # 50 ft x 47 ft at 6 px per ft
def court(dr, ox, oy):
    s = 0.6  # px per tenth of a foot -> 6 px/ft
    P = lambda x, y: (ox + (x + 250) * s, oy + (y + 52.5) * s)
    c = (86, 96, 122)
    dr.rectangle([ox, oy, ox + W, oy + H], fill=(18, 23, 34), outline=c)
    dr.rectangle([*P(-80, -52.5), *P(80, 137.5)], outline=c)
    dr.ellipse([*P(-60, 77.5), *P(60, 197.5)], outline=c)
    dr.ellipse([*P(-7.5, -7.5), *P(7.5, 7.5)], outline=c)
    dr.line([P(-220, -52.5), P(-220, 89.5)], fill=c); dr.line([P(220, -52.5), P(220, 89.5)], fill=c)
    dr.arc([*P(-237.5, -237.5), *P(237.5, 237.5)], start=22, end=158, fill=c)
    return P
def draw(img, ox, oy, x, y, m, title, sub):
    dr = ImageDraw.Draw(img); P = court(dr, ox, oy + 40)
    dr.text((ox, oy), title, font=FONT, fill=(236, 239, 244)); dr.text((ox, oy + 20), sub, font=FS, fill=(150, 158, 175))
    for xi, yi, mi in zip(x, y, m):
        if not (-250 <= xi <= 250 and -52 <= yi <= 418): continue
        px, py = P(xi, yi)
        if mi: dr.ellipse([px - 2, py - 2, px + 2, py + 2], fill=(60, 207, 145))
        else: dr.line([px - 2, py - 2, px + 2, py + 2], fill=(255, 122, 40)); dr.line([px - 2, py + 2, px + 2, py - 2], fill=(255, 122, 40))
def hist(pid, yr, first=None):
    s = S[(pid, yr)]; k = first or len(s['x'])
    return s['x'][:k].astype(int), s['y'][:k].astype(int), s['m'][:k].astype(int), s.get('name')
def live(nba):
    rows = G[nba]; return (np.concatenate([r['x'] for r in rows]).astype(int), np.concatenate([r['y'] for r in rows]).astype(int), np.concatenate([r['m'] for r in rows]).astype(int), len(rows))
def sheet(panels, out):
    img = Image.new('RGB', (len(panels) * (W + 24) + 24, H + 80), (11, 13, 18))
    for i, p in enumerate(panels): draw(img, 24 + i * (W + 24), 12, *p)
    img.save(out)
x, y, m, g = live(1629029)
a = hist('russeda01', 2020); b = hist('millebr02', 2026, len(x)) if ('millebr02', 2026) in S else None
sheet([(x, y, m, 'Luka Doncic 2026-27 so far', f'{len(x)} shots, {g} games, through {L["cutoff"]}'), (a[0], a[1], a[2], "D'Angelo Russell 2019-20", f'{len(a[0])} shots, full season'),
       *([(b[0], b[1], b[2], 'Brandon Miller 2025-26, first shots', f'first {len(b[0])} shots')] if b else [])], '/tmp/sdna/d17_luka.png')
x, y, m, g = live(1628983); a = hist('leonaka01', 2020)
sheet([(x, y, m, 'Shai Gilgeous-Alexander 2026-27', f'{len(x)} shots, {g} games'), (a[0], a[1], a[2], 'Kawhi Leonard 2019-20', f'{len(a[0])} shots, full season')], '/tmp/sdna/d17_sga.png')
x, y, m, g = live(203999); a = hist('vucevni01', 2024)
sheet([(x, y, m, 'Nikola Jokic 2026-27', f'{len(x)} shots, {g} games'), (a[0], a[1], a[2], 'Nikola Vucevic 2023-24', f'{len(a[0])} shots, full season')], '/tmp/sdna/d17_jokic.png')
a = hist('bryanko01', 2006); b = hist('jordami01', 1998)
sheet([(a[0], a[1], a[2], 'Kobe Bryant 2005-06', f'{len(a[0])} shots'), (b[0], b[1], b[2], 'Michael Jordan 1997-98', f'{len(b[0])} shots')], '/tmp/sdna/d17_kobe_jordan.png')
print('ok')
