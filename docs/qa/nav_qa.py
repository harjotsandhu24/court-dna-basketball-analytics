"""
Unified player navigation (owner, Phase 2, Dec 10): the header search keeps the section you're in, "Open in" picks
another view, Compare keeps the other player, unavailable views explain themselves, and every player page has the same
view strip. Run: xvfb-run -a python3 docs/qa/nav_qa.py [base-url]
"""
import json, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
ROOT = Path(__file__).resolve().parents[2]
IDX = json.loads((ROOT / "public/data/players_index.json").read_text())
LONGEST = max(IDX, key=lambda k: len(IDX[k]["name"]))
n, fails = 0, []


def ok(name, cond, detail=""):
    global n
    n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f" -- {detail}"))
    if not cond:
        fails.append(name)


def search(pg, query, view=None, pick=True):
    pg.locator("button[aria-controls=site-search]").click()
    pg.wait_for_selector("#site-search [data-search-views]")
    if view:
        pg.locator(f"#site-search [data-search-view={view}]").check()
    box = pg.locator("#site-search input[type=text], #site-search input[role=combobox]").first
    box.fill("")
    box.type(query, delay=30)
    pg.wait_for_selector("#site-search [role=option]", timeout=10000)
    if pick:
        pg.keyboard.press("Enter")


def wait_url(pg, pattern, timeout=15000):
    try:
        pg.wait_for_url(re.compile(pattern), timeout=timeout)
        return True
    except Exception:
        return False


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    pg = ctx.new_page()

    # ---------- the search keeps the section you're in ----------
    cases = [
        ("/career/antetgi01?season=2026", "career", "Rudy Gob", r"/career/goberru01\?season=\d{4}$"),
        ("/player/goberru01/2026", "dna", "Stephen Cur", r"/player/curryst01/\d{4}$"),
        ("/shots?player=curryst01&season=2016", "shots", "LeBron Ja", r"/shots\?player=jamesle01&season=\d{4}$"),
        ("/", "dna", "Rudy Gob", r"/player/goberru01/\d{4}$"),
        ("/galaxy", "dna", "Rudy Gob", r"/player/goberru01/\d{4}$"),
    ]
    for start, view, q, want in cases:
        pg.goto(B + start, wait_until="load"); pg.wait_for_timeout(600)
        search(pg, q, pick=False)
        checked = pg.locator("#site-search [data-search-view]:checked").get_attribute("value")
        ok(f"search from {start}: '{view}' is preselected", checked == view, checked)
        pg.keyboard.press("Enter")
        ok(f"search from {start}: picking a player opens {want}", wait_url(pg, want), pg.url)
        pg.go_back()
        ok(f"search from {start}: Back returns to where you were", wait_url(pg, re.escape(start.split("?")[0])), pg.url)

    # ---------- Compare keeps the other player ----------
    pg.goto(B + "/compare?a=curryst01_2016&b=jamesle01_2013", wait_until="load"); pg.wait_for_timeout(800)
    search(pg, "Rudy Gob")
    ok("Compare with both sides: the second player is replaced, the first kept", wait_url(pg, r"/compare\?a=curryst01_2016&b=goberru01_\d{4}$"), pg.url)
    pg.wait_for_timeout(300)
    ok("…and the search panel closes after the pick (only the query changed)", not pg.locator("#site-search").is_visible())
    pg.goto(B + "/compare?a=curryst01_2016", wait_until="load"); pg.wait_for_timeout(800)
    search(pg, "Rudy Gob")
    ok("Compare with one side: the empty side is filled", wait_url(pg, r"/compare\?a=curryst01_2016&b=goberru01_\d{4}$"), pg.url)
    pg.goto(B + "/career/antetgi01?season=2026", wait_until="load"); pg.wait_for_timeout(600)
    search(pg, "Rudy Gob", view="compare")
    ok("'Open in Compare' from Giannis' Career Explorer compares Giannis with Gobert", wait_url(pg, r"/compare\?a=antetgi01_2026&b=goberru01_\d{4}$"), pg.url)

    # ---------- choosing another view ----------
    pg.goto(B + "/career/antetgi01?season=2026", wait_until="load"); pg.wait_for_timeout(600)
    search(pg, "Stephen Cur", view="shots")
    ok("'Open in Shot Chart' from Career Explorer opens Curry's Shot Chart", wait_url(pg, r"/shots\?player=curryst01&season=\d{4}$"), pg.url)

    # ---------- unavailable view: says why, offers the rest ----------
    pg.goto(B + "/career/antetgi01?season=2026", wait_until="load"); pg.wait_for_timeout(600)
    if pg.locator("[data-search-view=games]").count() or True:
        pg.locator("button[aria-controls=site-search]").click()
        has_games = pg.locator("#site-search [data-search-view=games]").count() > 0
        pg.locator("button[aria-controls=site-search]").click()
        if has_games:
            search(pg, "Michael Jord", view="games")
            msg = pg.locator("[data-search-unavailable]")
            msg.wait_for(timeout=5000)
            t = msg.inner_text()
            ok("a retired player's current-season games: the reason is shown, the page stays", "Michael Jordan has no" in t and "/career/antetgi01" in pg.url, t)
            links = msg.locator("a").all_inner_texts()
            ok("…with his available views offered instead", links == ["Player DNA", "Career Explorer", "Shot Chart", "Compare"], links)
            msg.get_by_role("link", name="Career Explorer").click()
            ok("…and an alternative opens directly", wait_url(pg, r"/career/jordami01\?season=\d{4}$"), pg.url)
        else:
            print("   (current-season pages are off here: Games isn't offered)")

    # ---------- keyboard ----------
    pg.goto(B + "/career/antetgi01?season=2026", wait_until="load"); pg.wait_for_timeout(600)
    pg.locator("button[aria-controls=site-search]").click()
    pg.locator("#site-search [data-search-view=career]").focus()
    pg.keyboard.press("ArrowRight")
    ok("keyboard: arrow keys move the 'Open in' choice (native radio group)", pg.locator("#site-search [data-search-view]:checked").get_attribute("value") == "shots")
    ok("keyboard: the choice has an accessible group name", pg.locator("#site-search fieldset legend").inner_text().strip().lower() == "open in")
    pg.keyboard.press("Escape")

    # ---------- view strip: switch directly, keep season, Back ----------
    pg.goto(B + "/career/curryst01?season=2016", wait_until="load"); pg.wait_for_selector("[data-career-views]")
    hrefs = {a.get_attribute("data-player-view"): a.get_attribute("href") for a in pg.locator("[data-career-views] [data-player-view]").all()}
    ok("Career strip keeps the season in every view", hrefs.get("dna") == "/player/curryst01/2016" and hrefs.get("shots") == "/shots?player=curryst01&season=2016" and hrefs.get("compare") == "/compare?a=curryst01_2016", hrefs)
    ok("Career strip marks Career Explorer as this page", pg.locator("[data-career-views] [aria-current=page]").get_attribute("data-player-view") == "career")
    pg.locator("[data-career-views] [data-player-view=shots]").click()
    ok("strip: Career → Shot Chart directly", wait_url(pg, r"/shots\?player=curryst01&season=2016$"), pg.url)
    pg.wait_for_selector("[data-shots-views]")
    pg.locator("[data-shots-views] [data-player-view=dna]").click()
    ok("strip: Shot Chart → Player DNA directly", wait_url(pg, r"/player/curryst01/2016$"), pg.url)
    pg.wait_for_selector("[data-profile-views]")
    ok("Player DNA strip marks Player DNA as this page", pg.locator("[data-profile-views] [aria-current=page]").get_attribute("data-player-view") == "dna")
    pg.go_back(); ok("Back: Player DNA → Shot Chart", wait_url(pg, r"/shots\?player=curryst01&season=2016$"), pg.url)
    pg.go_back(); ok("Back: Shot Chart → Career Explorer", wait_url(pg, r"/career/curryst01"), pg.url)
    jordan = IDX["jordami01"]
    pg.goto(B + "/career/jordami01", wait_until="load"); pg.wait_for_selector("[data-career-views]")
    ok("a retired player's strip has no current-season games", pg.locator("[data-career-views] [data-player-view=games]").count() == 0)
    ctx.close()

    # ---------- Compare is not a dead end ----------
    ctx = b.new_context(viewport={"width": 390, "height": 844}); pg = ctx.new_page()
    pg.goto(B + "/compare?a=antetgi01_2026&b=goberru01_2026", wait_until="load"); pg.wait_for_selector("[data-compare-views] [data-player-view]")
    labels = pg.locator("[data-compare-views] [data-player-views-label]").all_inner_texts()
    ok("Compare: one strip per player, each labelled with his surname", labels == ["Antetokounmpo:", "Gobert:"], labels)
    sides = {sd: {a.get_attribute("data-player-view"): a.get_attribute("href") for a in pg.locator(f"[data-compare-views-side={sd}] [data-player-view]").all()} for sd in ("a", "b")}
    ok("Compare: each strip opens that player's views at the compared season (Compare itself omitted)", sides["a"].get("career") == "/career/antetgi01?season=2026" and sides["b"].get("shots") == "/shots?player=goberru01&season=2026" and "compare" not in sides["a"], sides)
    pg.locator("[data-compare-views-side=b] [data-player-view=shots]").click()
    ok("Compare → Gobert's Shot Chart directly", wait_url(pg, r"/shots\?player=goberru01&season=2026$"), pg.url)
    pg.go_back(); ok("Back returns to the same comparison", wait_url(pg, r"/compare\?a=antetgi01_2026&b=goberru01_2026$"), pg.url)
    ctx.close()
    # The owner's path (Dec 10), phone and desktop: Gobert Player DNA -> Compare -> Gobert Career Explorer, no Back, no
    # search; then pick a second player and open HIS views from Compare.
    for w in (390, 1280):
        ctx = b.new_context(viewport={"width": w, "height": 860}); pg = ctx.new_page()
        pg.goto(B + "/player/goberru01/2026", wait_until="load"); pg.wait_for_selector("[data-profile-views] [data-player-view=compare]")
        pg.locator("[data-profile-views] [data-player-view=compare]").click()
        ok(f"{w}px Gobert DNA → Compare keeps Gobert and his season", wait_url(pg, r"/compare\?a=goberru01_2026$"), pg.url)
        pg.wait_for_selector("[data-compare-views] [data-player-view]")
        lab = pg.locator("[data-compare-views] [data-player-views-label]").all_inner_texts()
        ok(f"{w}px …Compare with one player still shows his views, labelled", lab == ["Gobert:"], lab)
        tab = pg.locator("[data-compare-views-side=a] [data-player-view=career]")
        bb = tab.bounding_box()
        ok(f"{w}px …the strip is near the top of Compare (visible without scrolling)", bb is not None and bb["y"] + bb["height"] <= 860, bb)
        tab.click()
        ok(f"{w}px …→ Gobert's Career Explorer directly, no Back or search", wait_url(pg, r"/career/goberru01\?season=2026$"), pg.url)
        pg.goto(B + "/compare?a=goberru01_2026&b=antetgi01_2026", wait_until="load"); pg.wait_for_selector("[data-compare-views-side=b] [data-player-view]")
        pg.locator("[data-compare-views-side=b] [data-player-view=dna]").click()
        ok(f"{w}px two-player Compare → the other player's Player DNA (Giannis 2025-26)", wait_url(pg, r"/player/antetgi01/2026$"), pg.url)
        pg.go_back()
        ok(f"{w}px Back returns to the same comparison", wait_url(pg, r"/compare\?a=goberru01_2026&b=antetgi01_2026$"), pg.url)
        ctx.close()
    ctx = b.new_context(viewport={"width": 390, "height": 844}); pg = ctx.new_page()
    r = pg.goto(B + "/compare/current", wait_until="load")
    if r and r.status == 200:
        search(pg, "Michael Jord")
        msg = pg.locator("[data-search-unavailable]"); msg.wait_for(timeout=5000)
        ok("this season's Compare: a player without games stays out, with the reason, and the page stays", "can't be added to this season's comparison" in msg.inner_text() and "/compare/current" in pg.url, msg.inner_text())
        ok("…and the historical Compare is offered, not switched to", "Historical Compare" in msg.locator("a").all_inner_texts(), msg.locator("a").all_inner_texts())
    else:
        print("   (current-season pages are off here)")
    ctx.close()

    # ---------- widths: strip and search menu ----------
    for w in (320, 375, 390, 430, 1280):
        ctx = b.new_context(viewport={"width": w, "height": 860}); pg = ctx.new_page()
        for url, sel in ((f"/career/{LONGEST}", "[data-career-views]"), (f"/player/antetgi01/2026", "[data-profile-views]"), ("/shots?player=antetgi01&season=2026", "[data-shots-views]")):
            pg.goto(B + url, wait_until="load"); pg.wait_for_selector(sel)
            sw = pg.evaluate("document.documentElement.scrollWidth")
            items = pg.locator(f"{sel} [data-player-view]").all()
            boxes = [i.bounding_box() for i in items]
            ok(f"{w}px {url}: one row of tabs (never wrapped), every tab ≥44px tall, no sideways page scroll", sw <= w and len({round(bx["y"]) for bx in boxes}) == 1 and all(bx["height"] >= 44 for bx in boxes), (sw, [(round(bx["x"]), round(bx["y"])) for bx in boxes]))
            g = pg.evaluate(f"""() => {{ const s = document.querySelector('{sel} [data-player-views-scroll]'); const on = s.querySelector('[aria-current=page]').getBoundingClientRect(); const r = s.getBoundingClientRect();
              return {{ over: s.scrollWidth > s.clientWidth + 1, more: !!document.querySelector('{sel} [data-views-more-right]'), onVisible: on.left >= r.left - 1 && on.right <= r.right + 1 }} }}""")
            ok(f"{w}px {url}: the current tab is in view; when tabs don't fit, an edge fade/chevron shows more", g["onVisible"] and (not g["over"] or g["more"] or pg.evaluate(f"document.querySelector('{sel} [data-views-more-left]') !== null")), g)
            if g["over"]:
                before = pg.evaluate(f"document.querySelector('{sel} [data-player-views-scroll]').scrollLeft")
                pg.evaluate(f"document.querySelector('{sel} [data-player-views-scroll]').scrollBy({{left: 400}})"); pg.wait_for_timeout(150)
                after = pg.evaluate(f"document.querySelector('{sel} [data-player-views-scroll]').scrollLeft")
                y0 = pg.evaluate("window.scrollY")
                ok(f"{w}px {url}: the row scrolls sideways (swipe), the page doesn't move", after > before and pg.evaluate("window.scrollY") == y0, (before, after))
            names = [i.get_attribute("aria-label") for i in items]
            ok(f"{w}px {url}: each tab has a full accessible name", all(nm and (": " in nm or "(this page)" in nm) for nm in names), names)
        pg.goto(B + f"/career/{LONGEST}", wait_until="load"); pg.wait_for_timeout(500)
        pg.locator("button[aria-controls=site-search]").click()
        chips = pg.locator("#site-search [data-search-view]").all()
        cb = [c.locator("xpath=..").bounding_box() for c in chips]
        ok(f"{w}px search menu: every 'Open in' choice is fully visible (wraps, no hidden chips)", all(bx["x"] >= 0 and bx["x"] + bx["width"] <= w + 0.5 for bx in cb), [(round(bx["x"]), round(bx["width"])) for bx in cb])
        ok(f"{w}px search menu: no sideways page scroll", pg.evaluate("document.documentElement.scrollWidth") <= w)
        pg.screenshot(path=f"/tmp/nav_search_{w}.png")
        ctx.close()
    b.close()

print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
