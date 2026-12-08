"""Shot-chart touch alignment (owner's iPhone report, Dec 8 2026: tapping inside Deep Threes didn't select it).

For every zone of every interactive shot chart, what a finger hits must be the zone that is drawn there:
  1. Grid hit-test: every 6 px across the court, document.elementFromPoint must be the zone the court geometry
     (lib/courtGeometry.ts) puts at that point. Points within 3 court units (~0.3 ft) of a zone boundary are skipped.
     Court lines, shot dots and the tooltip must never be what is hit.
  2. Real finger taps (Playwright touchscreen) at points well inside each zone must select exactly that zone.
Charts: Shot Profiles (/shots), the player profile and Compare (ShotDna), and Player Evolution's live chart
(LiveShotCourt). Widths 320/375/390/430 (touch) and 1280 (mouse). With --webkit, the grid test also runs in WebKitGTK
(Selenium; minimum window ~460 px). Usage: python3 docs/qa/shot_touch_qa.py [base] [--webkit]
"""
import math, sys, time
from collections import Counter
from playwright.sync_api import sync_playwright

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
B = ARGS[0] if ARGS else "http://localhost:3100"
BX, BY, RIM, CLOSE, MID, THREE, CORNER, DEEP = 250, 52.5, 30, 100, 160, 237.5, 220, 300
ORDER = ["x0_3", "x3_10", "x10_16", "x16_3p", "x3p", "x3d"]

def zone(x, y):
    if x < 0 or x > 500 or y < 0 or y > 400: return None
    dx, dy = x - BX, y - BY; d = math.hypot(dx, dy)
    if d < RIM: return "x0_3"
    if d >= THREE or abs(dx) > CORNER: return "x3d" if d >= DEEP else "x3p"
    if d < CLOSE: return "x3_10"
    if d < MID: return "x10_16"
    return "x16_3p"

def near_boundary(x, y, m=3):
    return len({zone(x + a, y + b) for a in (-m, 0, m) for b in (-m, 0, m)}) > 1

# Points well inside each zone (court units), including the corners and bottom of Deep Threes.
TAPS = {"x3d": [(250, 385), (60, 380), (440, 385), (20, 390), (330, 390)], "x3p": [(250, 315), (15, 100), (485, 100), (120, 300)],
        "x16_3p": [(250, 240), (100, 180), (420, 200)], "x10_16": [(250, 190), (140, 80)], "x3_10": [(250, 130), (180, 60)], "x0_3": [(250, 60)]}
for z, pts in TAPS.items():
    for pt in pts: assert zone(*pt) == z and not near_boundary(*pt, 8), (z, pt)

GRID_JS = """sel => { const svg = document.querySelector(sel); const paths = [...svg.querySelectorAll('path[fill-rule=evenodd][fill=transparent]')];
  const inv = svg.getScreenCTM().inverse(); const r = svg.getBoundingClientRect(); const out = [];
  for (let sx = r.left + 2; sx < r.right - 1; sx += 6) for (let sy = r.top + 2; sy < r.bottom - 1; sy += 6) { if (sy < 0 || sy > innerHeight) continue;
    const p = svg.createSVGPoint(); p.x = sx; p.y = sy; const c = p.matrixTransform(inv); const el = document.elementFromPoint(sx, sy);
    const i = paths.indexOf(el); out.push([c.x, c.y, i >= 0 ? i : (el ? el.tagName + '.' + String(el.className && (el.className.baseVal ?? el.className)).slice(0, 24) : null)]) }
  return out }"""

def grid_check(rows):
    mism, tot, ex = Counter(), Counter(), {}
    for cx, cy, hit in rows:
        want = zone(cx, cy)
        if want is None or near_boundary(cx, cy): continue
        got = ORDER[hit] if isinstance(hit, int) and hit < len(ORDER) else hit
        tot[want] += 1
        if got != want: mism[(want, got)] += 1; ex.setdefault((want, got), (round(cx), round(cy)))
    return tot, mism, ex

fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

SHOTDNA = "svg[aria-label='Shooting profile half-court by zone']"
with sync_playwright() as p:
    b = p.chromium.launch()
    pg0 = b.new_page(); pg0.goto(B + "/daily/2026-12-05", wait_until="load"); pg0.wait_for_timeout(2500)
    cur = [h.split("?")[0] for h in pg0.eval_on_selector_all("a[href^='/players/']", "e => e.map(a => a.getAttribute('href'))")][:1]
    pg0.close()
    charts = [("/shots?player=lillada01&season=2020", SHOTDNA, True), ("/player/lillada01/2020", SHOTDNA, True),
              ("/compare?a=lillada01_2020&b=curryst01_2016", SHOTDNA, True)] + [(u, "[data-evolution-shots] svg[role=img]", False) for u in cur]
    for W in (320, 375, 390, 430, 1280):
        touch = W < 1000
        ctx = b.new_context(viewport={"width": W, "height": 844}, is_mobile=touch, has_touch=touch); pg = ctx.new_page()
        for url, sel, taps in charts:
            pg.goto(B + url, wait_until="load", timeout=60000); pg.wait_for_timeout(3000)
            loc = pg.locator(sel).first
            if not loc.count():
                ok(f"{W}px {url}: shot chart present", False, sel); continue
            loc.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); pg.wait_for_timeout(300)
            tot, mism, ex = grid_check(pg.evaluate(f"({GRID_JS})", sel))
            ok(f"{W}px {url}: every zone, including Deep Threes, is hit where it is drawn", sum(tot.values()) > 200 and not mism and tot.get("x3d", 0) > 5,
               (dict(tot), {f"{k[0]}->{k[1]}": (v, ex[k]) for k, v in mism.items()}))
            if not taps: continue
            bad = []
            for want, pts in TAPS.items():
                for (cx, cy) in pts:
                    sx, sy = pg.evaluate("([sel, x, y]) => { const s = document.querySelector(sel); const p = s.createSVGPoint(); p.x = x; p.y = y; const c = p.matrixTransform(s.getScreenCTM()); return [c.x, c.y] }", [sel, cx, cy])
                    # clear any selection first (Compare has two charts: click the zone in the chart that holds it)
                    if pg.evaluate("""() => { const el = document.querySelector('[data-selected-zone]'); if (!el) return false; const z = el.getAttribute('data-selected-zone');
                        let n = el; while (n && !n.querySelector(`path[data-zone="${z}"]`)) n = n.parentElement; n?.querySelector(`path[data-zone="${z}"]`)?.dispatchEvent(new MouseEvent('click', {bubbles: true})); return true }"""): pg.wait_for_timeout(100)
                    if touch: pg.touchscreen.tap(sx, sy)
                    else: pg.mouse.click(sx, sy)
                    pg.wait_for_timeout(250)
                    got = pg.evaluate("[...document.querySelectorAll('[data-selected-zone]')].map(e => e.getAttribute('data-selected-zone')).join(',') || null")
                    if got != want: bad.append((want, (cx, cy), got))
            ok(f"{W}px {url}: a {'finger tap' if touch else 'click'} inside each zone selects that zone ({sum(map(len, TAPS.values()))} points)", not bad, bad)
        ctx.close()
    b.close()

if "--webkit" in sys.argv:
    from selenium import webdriver
    from selenium.webdriver.webkitgtk.options import Options
    o = Options(); o.add_argument("--automation"); d = webdriver.WebKitGTK(options=o)
    try:
        for W in (470, 1024):
            d.set_window_size(W, 900)
            for url, sel, _ in charts:
                d.get(B + url); time.sleep(3)
                d.execute_script("document.querySelector(arguments[0]).scrollIntoView({block: 'center', behavior: 'instant'})", sel); time.sleep(0.5)
                tot, mism, ex = grid_check(d.execute_script(f"return ({GRID_JS})(arguments[0])", sel))
                ok(f"WebKit {W}px {url}: every zone is hit where it is drawn", sum(tot.values()) > 200 and not mism, (dict(tot), dict(mism)))
    finally:
        d.quit()

print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
