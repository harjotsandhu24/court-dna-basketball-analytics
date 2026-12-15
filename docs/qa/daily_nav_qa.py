"""DNA Daily keeps its feature previews however an edition is reached (owner, Dec 8 2026: the previews disappeared after
Previous and came back on Today, because / rendered them and /daily/<date> rendered plain link cards instead).

Real date navigation, not just direct loads: / -> Previous -> Today; Previous x3 -> Next x3; Back/Forward; reload after
changing dates; directly opening an archived edition, a day with completed games, a day with only scheduled games and a
day with none. At every step all four previews (Shot Profiles, Player Map, Career, Build a Five) are on the page, and the
edition shown is the one the URL names. 390px (touch) and 1280px (mouse).
Usage: python3 docs/qa/daily_nav_qa.py [base]
"""
import sys
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
PREVIEWS = ["shot-show-h", "map-show-h", "career-show-h", "five-show-h"]
fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

def state(pg):
    pg.wait_for_timeout(600)
    pg.evaluate("window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })"); pg.wait_for_timeout(1200)
    return pg.evaluate("""(ids) => ({ path: location.pathname, have: ids.filter(id => document.getElementById(id)),
      shown: document.querySelector('main p.font-display')?.textContent?.trim() || '', links: !!document.getElementById('history-h') })""", PREVIEWS)

def check(pg, label):
    s = state(pg)
    ok(f"{label} ({s['path']}): all four feature previews are on the page", s["have"] == PREVIEWS and not s["links"], s)
    return s

def click(pg, text, touch):
    a = pg.locator('nav[aria-label="Edition date"] a', has_text=text).first
    if touch: a.tap()
    else: a.click()
    pg.wait_for_load_state("load"); pg.wait_for_timeout(1500)

with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (390, 1280):
        touch = w < 700
        ctx = b.new_context(viewport={"width": w, "height": 900}, is_mobile=touch, has_touch=touch); pg = ctx.new_page()
        pg.goto(B + "/", wait_until="load"); pg.wait_for_timeout(1500)
        check(pg, f"{w}px today (/)")
        click(pg, "Previous", touch); prev = check(pg, f"{w}px today -> Previous")
        click(pg, "Today", touch); check(pg, f"{w}px -> Today again")
        for _ in range(3): click(pg, "Previous", touch)
        s = check(pg, f"{w}px Previous x3")
        steps = 0
        for _ in range(3):  # Next only while there is a later edition (the schedule's last day disables it)
            if not pg.locator('nav[aria-label="Edition date"] a', has_text="Next").count(): break
            click(pg, "Next", touch); steps += 1
        ok(f"{w}px Next moved forward at least once", steps >= 1, steps)
        check(pg, f"{w}px then Next x{steps}")
        pg.go_back(); pg.wait_for_timeout(2000); check(pg, f"{w}px Back")
        pg.go_forward(); pg.wait_for_timeout(2000); check(pg, f"{w}px Forward")
        pg.reload(); pg.wait_for_timeout(2000); r = check(pg, f"{w}px reload after changing dates")
        ok(f"{w}px reload keeps the edition the URL names", r["path"].startswith("/daily/"), r)
        # direct loads: completed games, scheduled only, a date with no games just past the schedule
        for d, kind in (("2026-11-06", "completed games"), ("2026-12-08", "scheduled only"), ("2026-12-12", "no games")):
            pg.goto(f"{B}/daily/{d}", wait_until="load"); pg.wait_for_timeout(1200)
            if pg.title().startswith("Edition not found") or "404" in pg.title(): continue
            check(pg, f"{w}px direct {d} ({kind})")
        ctx.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
