"""Plain-language copy check (owner, Dec 8 2026: "whether an everyday basketball fan actually understands the insight").

Visible text on every main page, with "How it works" panels closed, must not use unexplained analytics jargon. The
Methodology page keeps the technical detail and is not checked. The game-match card must lead with the insight
("X played most like ...") and explain its number in words. Run against a local build:  python3 docs/qa/copy_qa.py
"""
import re, sys
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
BANNED = [
    r"\d+(st|nd|rd|th) percentile", r"percentile match", r"percentile points", r"qualified (player-)?seasons?",
    r"player-season pairs", r"Similarity Index", r"similarity features", r"12-feature model", r"flattened picture",
    r"\bProvisional\b", r"normali[sz]ed", r"standardi[sz]ed", r"z-score", r"reference games", r"Why this match: across",
    r"offensive usage", r"scoring load", r"fitted model", r"net rating per 100",
]
PAGES = ["/", "/daily/2026-12-05", "/compare", "/compare?a=jamesle01_2013&b=duranke01_2014", "/player/lillada01/2020",
         "/galaxy", "/career", "/career/jamesle01", "/shots?player=curryst01&season=2016", "/build-a-five"]
fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (390, 1280):
        pg = b.new_page(viewport={"width": w, "height": 900})
        pg.goto(B + "/daily/2026-12-05", wait_until="load"); pg.wait_for_timeout(2500)
        extra = pg.eval_on_selector_all("a[href^='/game/'], a[href^='/players/']", "e => e.map(a => a.getAttribute('href').split('#')[0])")
        games = [x for x in extra if x.startswith("/game/")][:2]
        cur = [x for x in extra if x.startswith("/players/")][:1]
        for u in PAGES + games + cur:
            pg.goto(B + u, wait_until="load", timeout=60000); pg.wait_for_timeout(2500)
            t = pg.evaluate("(() => { document.querySelectorAll('details').forEach(d => d.open = false); return document.querySelector('main')?.innerText || document.body.innerText })()")
            hits = [m.group(0) for r in BANNED for m in [re.search(r, t, re.I)] if m]
            ok(f"{w}px {u}: no unexplained jargon on the page", not hits, hits)
        # The game-match card: insight first, number in words, game vs season kept distinct.
        for u in games:
            pg.goto(B + u, wait_until="load"); pg.wait_for_timeout(2500)
            pl = pg.locator("[data-played-like]")
            if not pl.count(): continue
            head = pl.locator("[data-match-headline]").first.inner_text()
            ok(f"{w}px {u}: match card leads with who he played like", re.match(r"^.+ played most like \d{4}[-\u2011]\d{2} .+\.$", head) is not None, head)
            clo = pl.locator("[data-match-closeness]").first
            ok(f"{w}px {u}: the match number is explained in words", clo.count() and re.search(r"than \d+% of NBA games look like the player.s own season", clo.inner_text()) is not None)
            why = pg.locator("[data-match-why-selected]")
            if why.count():
                wt = why.inner_text()
                ok(f"{w}px {u}: ranking (of N seasons) and strength stay distinct", re.search(r"Out of [\d,]+ NBA player seasons since 1996-97, .+ was the (closest|#\d closest) to this game\.", wt) is not None and "% of NBA games" in wt, wt)
        pg.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
