"""Career Explorer after the owner's Phase 2 review (iPhone: Curry's timeline wouldn't scroll).

Real touch swipes (CDP touch events, Chromium with touch emulation, headed under xvfb) at 320/375/390/430 for Curry,
LeBron, O'Neal and Wembanyama:
  - the strip follows the finger and keeps its position (the old code snapped it back every frame: scroll events
    alternated 638, 650, 638, 650...), momentum included; swipe both ways reaches the first and last seasons, whose
    bars and labels are fully inside the strip;
  - the PPG axis doesn't move while the strip scrolls, and its labels line up with the gridlines;
  - tapping a season after a swipe selects it without moving the strip; the stepper scrolls an off-screen season in;
  - opening a season from the address shows it centred on the first frame (no jump) and the page has no layout shift.
Scoring baseline: every column's dashed line sits at that season's median PPG of rotation players on the same axis;
the panel states PPG, baseline, difference and the qualification rule.
Archetype: for real seasons, the panel shows the stored archetype, the rule that produced it, its conditions with the
stored values, and what changed from the previous season, all updating together when another season is picked.
Usage: xvfb-run -a python3 docs/qa/career_qa.py [base]
"""
import json, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
ROOT = Path(__file__).resolve().parents[2]
BM = json.loads((ROOT / "public/data/season_benchmarks.json").read_text())
def career(pid): return json.loads((ROOT / f"public/data/career/{pid}.json").read_text())
fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

PLAYERS = ["curryst01", "jamesle01", "onealsh01", "wembavi01"]
GEOM = """() => { const sc = document.querySelector('[data-ppg-scroller]'); const r = sc.getBoundingClientRect(); const ax = document.querySelector('[data-ppg-axis]').getBoundingClientRect();
  return { left: sc.scrollLeft, max: sc.scrollWidth - sc.clientWidth, x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, axisX: ax.left } }"""

with sync_playwright() as p:
    b = p.chromium.launch(headless=False)
    for w in (320, 375, 390, 430):
        ctx = b.new_context(viewport={"width": w, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=3, reduced_motion="no-preference"); pg = ctx.new_page()
        cdp = ctx.new_cdp_session(pg)
        def swipe(x0, x1, y):
            pts = lambda x: [{"x": x, "y": y, "id": 1}]
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts(x0)})
            step = 10 if x1 > x0 else -10
            for x in range(int(x0), int(x1), step):
                cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": pts(x)}); pg.wait_for_timeout(14)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); pg.wait_for_timeout(1100)
        for pid in PLAYERS:
            name = career(pid)[0]["player"]; T = f"{w}px {name}:"
            pg.goto(f"{B}/career/{pid}", wait_until="load"); pg.wait_for_selector("[data-ppg-bar]"); pg.wait_for_timeout(600)
            # Bring the chart on screen first (at 320px it starts just below the fold), as a person would.
            pg.evaluate("() => document.querySelector('[data-ppg-scroller]').scrollIntoView({ block: 'center' })"); pg.wait_for_timeout(300)
            pg.evaluate("() => { const sc = document.querySelector('[data-ppg-scroller]'); window.__log = []; sc.addEventListener('scroll', () => window.__log.push(sc.scrollLeft)); }")
            g0 = pg.evaluate(GEOM)
            if g0["max"] <= 0:
                ok(f"{T} the whole career fits without scrolling", True); continue
            swipe(g0["l"] + 20, g0["r"] - 20, g0["y"])
            g1 = pg.evaluate(GEOM); log = pg.evaluate("() => window.__log")
            back = sum(1 for a, c in zip(log, log[1:]) if c > a + 0.5)  # moves away from the swipe direction
            ok(f"{T} a swipe toward his early seasons scrolls the strip", g0["left"] - g1["left"] > 100, (g0["left"], g1["left"]))
            ok(f"{T} ...smoothly, never pulled back mid-swipe", back == 0, log[:20])
            pg.wait_for_timeout(800)
            ok(f"{T} ...and it stays where the swipe left it", abs(pg.evaluate(GEOM)["left"] - g1["left"]) < 1)
            ok(f"{T} the PPG axis doesn't move while the strip scrolls", abs(g1["axisX"] - g0["axisX"]) < 0.5)
            for _ in range(12):
                if pg.evaluate(GEOM)["left"] < 1: break
                swipe(g0["l"] + 20, g0["r"] - 20, g0["y"])
            first = pg.evaluate("""() => { const sc = document.querySelector('[data-ppg-scroller]').getBoundingClientRect(); const b = document.querySelector('[data-ppg-bar]').getBoundingClientRect(); return { left: document.querySelector('[data-ppg-scroller]').scrollLeft, inside: b.left >= sc.left - 1 && b.right <= sc.right + 1 } }""")
            ok(f"{T} swiping reaches his first season, fully visible", first["left"] < 1 and first["inside"], first)
            # tap a visible season after scrolling: it's selected and the strip doesn't move
            before = pg.evaluate(GEOM)["left"]
            bars = pg.locator("[data-ppg-bar]")
            tgt = bars.nth(1); bb = tgt.bounding_box()
            pg.touchscreen.tap(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2); pg.wait_for_timeout(500)
            ok(f"{T} tapping a season after a swipe selects it and leaves the strip where it is", tgt.get_attribute("aria-pressed") == "true" and abs(pg.evaluate(GEOM)["left"] - before) < 1)
            # the stepper brings an off-screen season into view
            nxt = pg.locator("button[aria-label='Next season']")
            for _ in range(8):
                if nxt.is_disabled(): break
                nxt.tap(); pg.wait_for_timeout(120)
            pg.evaluate("() => document.querySelector('[data-ppg-scroller]').scrollIntoView({ block: 'center' })")
            pg.wait_for_timeout(700)
            vis = pg.evaluate("""() => { const sc = document.querySelector('[data-ppg-scroller]').getBoundingClientRect(); const b = document.querySelector('[data-ppg-bar][aria-pressed=true]').getBoundingClientRect(); return b.left >= sc.left - 1 && b.right <= sc.right + 1 }""")
            ok(f"{T} stepping with › keeps the selected season in view", vis)
            g0 = pg.evaluate(GEOM)
            for _ in range(12):
                gg = pg.evaluate(GEOM)
                if gg["left"] >= gg["max"] - 1: break
                swipe(g0["r"] - 20, g0["l"] + 20, g0["y"])
            last = pg.evaluate("""() => { const s = document.querySelector('[data-ppg-scroller]'); const sc = s.getBoundingClientRect(); const bs = document.querySelectorAll('[data-ppg-bar]'); const b = bs[bs.length - 1].getBoundingClientRect(); return { atEnd: s.scrollLeft >= s.scrollWidth - s.clientWidth - 1, inside: b.left >= sc.left - 1 && b.right <= sc.right + 1 } }""")
            ok(f"{T} swiping the other way reaches his last season, fully visible", last["atEnd"] and last["inside"], last)
            # axis labels line up with the gridlines, and every bar and label sits inside the plot
            al = pg.evaluate("""() => { const ticks = [...document.querySelectorAll('[data-ppg-tick]')].map(t => { const r = t.getBoundingClientRect(); return r.top + r.height / 2 });
              const grid = [...document.querySelectorAll('[data-ppg-scroller] .pointer-events-none > span')].map(g => g.getBoundingClientRect().top);
              return { ticks, grid } }""")
            ok(f"{T} axis labels line up with the gridlines (±1.5px)", len(al["ticks"]) == len(al["grid"]) and all(abs(a - c) <= 1.5 for a, c in zip(al["ticks"], al["grid"])), al)
        ctx.close()

        # ---- a season from the address: centred on the first frame, no layout shift ----
        ctx = b.new_context(viewport={"width": w, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2); pg = ctx.new_page()
        pg.add_init_script("""window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true });
          window.__firstLeft = null; const mo = new MutationObserver(() => { const s = document.querySelector('[data-ppg-scroller]'); if (s && window.__firstLeft === null) { requestAnimationFrame(() => { window.__firstLeft = s.scrollLeft; }); mo.disconnect(); } });
          document.addEventListener('DOMContentLoaded', () => mo.observe(document.body, { childList: true, subtree: true }));""")
        pg.goto(f"{B}/career/curryst01?season=2016", wait_until="load"); pg.wait_for_selector("[data-ppg-bar][aria-pressed=true]"); pg.wait_for_timeout(1500)
        st = pg.evaluate("""() => { const s = document.querySelector('[data-ppg-scroller]'); const sc = s.getBoundingClientRect(); const b = document.querySelector('[data-ppg-bar][aria-pressed=true]').getBoundingClientRect();
          return { first: window.__firstLeft, now: s.scrollLeft, sel: document.querySelector('[data-ppg-bar][aria-pressed=true]').dataset.ppgBar, inside: b.left >= sc.left - 1 && b.right <= sc.right + 1, cls: window.__cls } }""")
        ok(f"{w}px ?season=2016 opens 2015-16 in view", st["sel"] == "2016" and st["inside"], st)
        ok(f"{w}px ...already in place on the first frame (no jump)", st["first"] is not None and abs(st["first"] - st["now"]) < 1, st)
        ok(f"{w}px ...and the page has no layout shift (CLS < 0.1)", st["cls"] < 0.1, st["cls"])
        ok(f"{w}px no sideways page scroll", pg.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1"))
        ctx.close()

    # ---------------- baseline and archetype explanation (1280) ----------------
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce"); pg = ctx.new_page()
    for pid in ["curryst01", "jamesle01", "onealsh01"]:
        pg.goto(f"{B}/career/{pid}", wait_until="load"); pg.wait_for_selector("[data-ppg-bar]"); pg.wait_for_timeout(400)
        m = pg.evaluate("""() => { const max = Number(document.querySelector('[data-ppg-max]').dataset.ppgMax);
          return [...document.querySelectorAll('[data-ppg-bar]')].map(b => { const plot = b.querySelector('span'); const mk = b.querySelector('[data-ppg-baseline-mark]'); const pr = plot.getBoundingClientRect();
            return { s: b.dataset.ppgBar, base: Number(b.dataset.ppgBaseline), h: mk ? pr.bottom - (mk.getBoundingClientRect().top + mk.getBoundingClientRect().height / 2) : null, ph: pr.height, max } }) }""")
        okv = all(x["h"] is not None and abs(x["h"] - BM[x["s"]]["median_ppg"] / x["max"] * x["ph"]) <= 1.5 and x["base"] == BM[x["s"]]["median_ppg"] for x in m)
        ok(f"{pid}: every season's dashed baseline is that season's median rotation-player PPG, on the same axis (±1.5px)", okv, m[:3])
        ok(f"{pid}: the legend names the bars and the baseline", "Typical rotation player that season" in pg.locator("[data-ppg-legend]").inner_text())
    CASES = [("curryst01", 2016), ("curryst01", 2011), ("curryst01", 2010), ("jamesle01", 2013), ("duncati01", 2016), ("bryanko01", 1998), ("onealsh01", 2000)]
    for pid, yr in CASES:
        c = career(pid); i = next(k for k, r in enumerate(c) if r["season"] == yr); r = c[i]
        pg.goto(f"{B}/career/{pid}?season={yr}", wait_until="load"); pg.wait_for_selector("[data-career-archetype]")
        T = f"{r['player']} {r['season_label']}:"
        card = pg.locator("[data-career-archetype]")
        ok(f"{T} the panel shows his stored archetype ({r['archetype']})", card.get_attribute("data-career-archetype") == r["archetype"])
        why = pg.locator("[data-career-archetype-why]").inner_text()
        ok(f"{T} 'Why' gives the rule's reason", why.startswith("Why: ") and len(why) > 30, why)
        ev = pg.locator("[data-career-archetype-evidence] li").all_inner_texts()
        nums = [int(float(re.search(r"(\d+(?:\.\d+)?)th", t).group(1))) for t in ev]
        if r["archetype"].startswith("Balanced"):
            ok(f"{T} a balanced season says no specialist rule fits", "No specialist rule fits" in why)
        else:
            ok(f"{T} 1-3 rule conditions, each with his stored value", 1 <= len(ev) <= 3 and all(any(abs(round(v) - x) <= 0.5 or abs(v - x) < 1 for v in r["traits"].values() if v is not None) for x in nums), ev)
        ctxt = pg.locator("[data-career-archetype-context]")
        if i == 0:
            ok(f"{T} first season on record: no comparison", ctxt.count() == 0)
        else:
            prev = c[i - 1]
            kind = ctxt.get_attribute("data-career-archetype-context")
            ok(f"{T} context says {'same as' if prev['archetype'] == r['archetype'] else 'changed from'} {prev['season_label']} ({prev['archetype']})", (kind == "same") == (prev["archetype"] == r["archetype"]) and prev["season_label"] in ctxt.inner_text(), ctxt.inner_text())
        sc = pg.locator("[data-career-vs-baseline]").inner_text()
        diff = round(r["basic"]["pts"] - BM[str(yr)]["median_ppg"], 1)
        ok(f"{T} PPG vs the season's typical rotation player ({BM[str(yr)]['median_ppg']}), difference {diff:+.1f}", f"{abs(diff):.1f} PPG {'above' if diff > 0 else 'below'}" in sc and f"({BM[str(yr)]['median_ppg']:.1f})" in sc, sc)
        ok(f"{T} the baseline's rule and group size are stated", f"{BM[str(yr)]['n']} rotation players (500+ minutes, 20+ games)" in pg.locator("[data-career-baseline-rule]").inner_text())
    # picking another season updates the number, context and explanation together
    pg.goto(f"{B}/career/jamesle01?season=2012", wait_until="load"); pg.wait_for_selector("[data-career-archetype]")
    pg.locator("[data-ppg-bar='2013']").click(); pg.wait_for_timeout(300)
    ok("LeBron 2011-12 → 2012-13: archetype, reason, PPG and baseline all switch together", pg.locator("[data-career-archetype]").get_attribute("data-career-archetype") == "Interior Scorer" and "Listed as a big" in pg.locator("[data-career-archetype-context]").inner_text() and pg.locator("[data-career-ppg]").inner_text() == "26.8" and "(8.9)" in pg.locator("[data-career-vs-baseline]").inner_text(), pg.locator("[data-career-season]").inner_text()[:400])
    pg.goto(f"{B}/career/curryst01?season=2020", wait_until="load"); pg.wait_for_selector("[data-career-season]")
    ok("Curry 2019-20 (5 games): in the timeline, box score and baseline shown, no archetype or Playing Style", pg.locator("[data-career-archetype=none]").count() == 1 and pg.locator("[data-testid=career-style]").count() == 0 and pg.locator("[data-career-ppg]").inner_text() == "20.8" and "250 minutes" in pg.locator("[data-career-archetype=none]").inner_text())
    ok("Curry's header counts 17 seasons", "17 seasons" in pg.locator("[data-career-span]").inner_text())
    ctx.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
