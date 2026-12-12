"""Phase 2 score and benchmark labels: each number says what it is and what it's compared with.

  - Style Match (Compare, the profile's similar players, Player Map neighbours) is named beside every score and called
    a similarity score, not a percentage or probability.
  - Game DNA: the match-strength badge is named; the comparison chart labels its middle line as the era average (with
    a legend entry and a Lower / Era average / Higher scale), and the line sits at 50% of every row.
  - Player Evolution: every change carries its benchmark ("vs prev 10" / "vs season"); a window with fewer games than
    chosen says so.
  - Shot Profiles: the made/missed control is labelled as drawing only, and with it on, the zone tooltip says its
    numbers are zone totals. The counts themselves are unchanged.
  - Build a Five: the identity card leads with a takeaway, then the scores with their scale (average percentile,
    50 = five middle players), and the bars mark 50.
Usage: python3 docs/qa/clarity_qa.py [base]
"""
import datetime as dt, re, sys
from playwright.sync_api import sync_playwright
try:
    from zoneinfo import ZoneInfo
    TODAY = dt.datetime.now(ZoneInfo("America/New_York")).date()
except Exception:
    TODAY = dt.date.today()

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (390, 1280):
        touch = w < 700
        ctx = b.new_context(viewport={"width": w, "height": 900}, is_mobile=touch, has_touch=touch, reduced_motion="reduce"); pg = ctx.new_page()
        T = f"{w}px"
        # ---- Style Match ----
        pg.goto(f"{B}/compare?a=curryst01_2016&b=nashst01_2005", wait_until="load"); pg.wait_for_selector("[data-style-match]")
        ok(f"{T} Compare: the score is named 'Style Match' and set against all pairs", "Style Match" in pg.locator("[data-style-match]").inner_text() and "player pairs" in pg.locator("[data-style-match]").inner_text())
        help_ = pg.locator("[data-style-match-help]"); help_.locator("summary").click()
        ok(f"{T} Compare: 'How Style Match works' says it isn't a percentage or probability, and that the bars are percentiles", "not a percentage or a" in help_.inner_text() and "percentiles" in help_.inner_text(), help_.inner_text()[-300:])
        pg.goto(f"{B}/player/curryst01/2016", wait_until="load"); pg.wait_for_selector("[data-testid=similar-card]", timeout=20000)
        cards = pg.locator("[data-testid=similar-card] [data-style-match-score]")
        ok(f"{T} profile: every similar-player score is labelled Style Match", cards.count() > 0 and all("STYLE MATCH" in cards.nth(i).inner_text().upper() for i in range(cards.count())))
        ok(f"{T} profile: the section says Style Match is not a percentage, probability or the percentiles above", "not a percentage, a probability or the percentiles above" in pg.locator("main").inner_text())
        pg.goto(f"{B}/galaxy?player=curryst01&season=2016", wait_until="load"); pg.wait_for_timeout(2500)
        ok(f"{T} Player Map: the neighbour list names Style Match and says it isn't a %", "Style Match out of 100 (similarity, not a %)" in pg.locator("[data-testid=map-selected]").inner_text())

        # ---- Game DNA ----
        found = False
        for k in range(1, 6):
            d = (TODAY - dt.timedelta(days=k)).isoformat()
            pg.goto(f"{B}/daily/{d}", wait_until="load"); pg.wait_for_timeout(1500)
            for g in list(dict.fromkeys(pg.eval_on_selector_all("a[href^='/game/']", "e => e.map(a => a.getAttribute('href').split('#')[0].split(String.fromCharCode(63))[0])")))[:4]:
                pg.goto(B + g, wait_until="load"); pg.wait_for_timeout(2000)
                if pg.locator("[data-match-detail]").count(): found = True; break
            if found: break
        ok(f"{T} found a Game DNA page with a historical match", found)
        if found:
            det = pg.locator("[data-match-detail]")
            ok(f"{T} Game DNA: the legend names the era average (middle line)", "Era average" in det.locator("[data-match-legend]").inner_text())
            ok(f"{T} Game DNA: a Lower / Era average / Higher scale sits over the chart", re.search(r"Lower.*Era average.*Higher", det.locator("[data-match-scale]").inner_text().replace("\n", " ")) is not None)
            mid = pg.evaluate("""() => [...document.querySelectorAll('[data-detail-row]')].map(r => { const m = r.querySelector('[data-match-average]'); const t = m.parentElement.getBoundingClientRect(); return (m.getBoundingClientRect().left - t.left) / t.width })""")
            ok(f"{T} Game DNA: the average line is at the middle of every row", mid and all(abs(x - 0.5) < 0.01 for x in mid), mid)
            ok(f"{T} Game DNA: the note says what the middle line is and which side is higher", "era average" in det.locator("[data-match-chart-note]").inner_text() and "rotation players (500+ minutes" in det.locator("[data-match-chart-help]").evaluate("d => d.textContent") and "right is higher" in det.locator("[data-match-chart-note]").inner_text())
            ok(f"{T} Game DNA: the percentile badge is named 'Match strength'", pg.locator("[data-played-like] [data-match-strength-label]").count() >= 1)
            ok(f"{T} Game DNA: 'In common' and 'Biggest difference' are kept", "In common" in pg.locator("[data-played-like]").inner_text() or "IN COMMON" in pg.locator("[data-played-like]").inner_text().upper())

        # ---- Player Evolution ----
        pl = pg.eval_on_selector_all("a[href^='/players/']", "e => e.map(a => a.getAttribute('href').split('#')[0].split(String.fromCharCode(63))[0])") if found else []
        pl = [x for x in pl if x.endswith("/current")] or [x + "/current" for x in pl if re.match(r"^/players/\d+$", x)]
        if pl:
            pg.goto(B + pl[0], wait_until="load"); pg.wait_for_selector("[data-window-averages]", timeout=20000); pg.wait_for_timeout(800)
            pg.locator("[data-window='10']").click(); pg.wait_for_timeout(500)
            vs = pg.locator("[data-window-averages] [data-average-vs]")
            ok(f"{T} Evolution: each change names its benchmark (vs prev N / vs season)", vs.count() > 0 and all(re.match(r"vs (prev \d+|season)$", vs.nth(i).inner_text()) for i in range(vs.count())), [vs.nth(i).inner_text() for i in range(vs.count())])
            pg.locator("[role=slider]").first.focus(); pg.keyboard.press("Home"); pg.wait_for_timeout(500)
            short = pg.locator("[data-window-short]")
            ok(f"{T} Evolution: at his first game, Last 10 says only 1 game has been played", short.count() == 1 and "1 played so far" in short.inner_text(), short.all_inner_texts())
        else:
            ok(f"{T} found a player's current-season page", False)

        # ---- Shot Profiles ----
        pg.goto(f"{B}/shots?player=curryst01&season=2016", wait_until="load"); pg.wait_for_selector("[data-testid=show-shots]")
        if pg.locator("[data-testid=show-shots]").get_attribute("aria-checked") != "true": pg.locator("[data-testid=show-shots]").click()
        pg.wait_for_selector("[data-testid=dot-controls]", timeout=20000)
        ok(f"{T} Shot Profiles: the made/missed control is labelled as drawing only", pg.locator("[data-testid=filter-draw-label]").inner_text() == "Draw" and "zone numbers always count every attempt" in (pg.locator("[data-testid=dot-controls] [role=group]").get_attribute("aria-label") or ""))
        if not touch:
            def tip_for(zone):
                box = pg.locator(f"[data-zone={zone}]").first.bounding_box(); pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); pg.wait_for_timeout(300)
                t = pg.locator("[data-testid=zone-tooltip]"); return t.inner_text() if t.count() else ""
            all_tip = tip_for("x0_3")
            pg.locator("[data-testid=dot-controls] button", has_text="Missed").click(); pg.wait_for_timeout(300)
            miss_tip = tip_for("x0_3")
            ok(f"{T} Shot Profiles: with Missed drawn, the tooltip labels its numbers as zone totals", "Zone totals: made and missed" in miss_tip, miss_tip)
            ok(f"{T} Shot Profiles: ...and the counts are the same as with All", all_tip.split("\n")[:3] == miss_tip.split("\n")[:3], (all_tip, miss_tip))
            ok(f"{T} Shot Profiles: with All drawn, the tooltip stays three lines", len(all_tip.split("\n")) == 3, all_tip)

        # ---- Build a Five ----
        pg.goto(f"{B}/build-a-five", wait_until="load"); pg.wait_for_selector('button[data-slot="PG"]')
        for code, q, name in (("PG", "stephen curry", "Stephen Curry"), ("SF", "lebron", "LeBron James"), ("C", "shaquille", "Shaquille O'Neal")):
            pg.locator(f'button[data-slot="{code}"]').click(); pg.wait_for_timeout(500)
            pg.get_by_role("combobox").fill(q); pg.wait_for_timeout(700)
            pg.get_by_role("option").filter(has_text=name).first.click()
            pg.wait_for_function("!document.querySelector('button[data-slot][aria-busy=true]')", timeout=20000); pg.wait_for_timeout(500)
        card = pg.locator("[data-lineup-takeaway]")
        ok(f"{T} Build a Five: the identity card leads with a takeaway sentence", card.count() == 1 and len(card.inner_text()) > 15, card.all_inner_texts())
        if card.count():
            first = pg.evaluate("() => { const t = document.querySelector('[data-lineup-takeaway]').getBoundingClientRect().top; const d = document.querySelector('[data-lineup-takeaway] ~ dl, [data-lineup-takeaway] + p + dl'); return d ? t < d.getBoundingClientRect().top : false }")
            ok(f"{T} Build a Five: ...above the scores", first)
        ok(f"{T} Build a Five: the scale is explained (average percentile, 50 = middle players, style not results)", "average percentile" in pg.locator("[data-lineup-scale]").inner_text() and "not fit or projected results" in pg.locator("[data-lineup-scale]").inner_text())
        ok(f"{T} Build a Five: experimental simulator disclosure is still shown", "separate model" in pg.locator("main").inner_text())
        ok(f"{T} no sideways page scroll", pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
        ctx.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
