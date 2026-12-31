"""Plain-language copy check (owner, Dec 8 2026: "whether an everyday basketball fan actually understands the insight").

Visible text on every main page, with "How it works" panels closed, must not use unexplained analytics jargon. The
Methodology page keeps the technical detail and is not checked. The game-match card must lead with the insight
("X played most like ...") and explain its number in words. Run against a local build:  python3 docs/qa/copy_qa.py
"""
import re, sys
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
BANNED = [
    r"percentile match", r"percentile points", r"qualified (player-)?seasons?",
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
            # Owner, Dec 8: one takeaway, no repeats ("His game played most like" once; no "Closest match" eyebrow and no
            # "X played most like ..." sentence), every match shows its computed percentile, explained once in words.
            t = pl.inner_text()
            ok(f"{w}px {u}: the takeaway is said once (no repeated 'played most like' / 'Closest match')", len(re.findall(r"played most like", t, re.I)) == 1 and "closest match" not in t.lower(), t[:300])
            # Owner, Dec 30: the explanation is in "Why this match?", not on the card.
            clo = pg.locator("[data-why-percentile]").first
            ok(f"{w}px {u}: the featured percentile is explained in words in Why this match?", clo.count() and re.search(r"than (\d+)% of [0-9-]+ NBA games looked like that player.s own season", clo.evaluate("e => e.textContent")) is not None)
            vis = pl.locator("[data-match-resemblance]").evaluate_all("els => els.filter(e => e.getClientRects().length).map(e => [e.getAttribute('data-match-resemblance'), e.innerText.replace(/\\s+/g, ' ')])")
            ok(f"{w}px {u}: every match shows its own percentile (or says it has none)", vis and all((v == "na" and "No percentile" in tx) or re.search(rf"\b{v}(st|nd|rd|th)\b", tx, re.I) for v, tx in vis), vis)
            # Game DNA: the heading follows the selected match (ChatGPT Work, Dec 2026: "His game played most like" stayed on #2/#3)
            opts = pl.locator("[data-match-option]")
            if opts.count() > 1:
                order = list(range(1, opts.count())) + [0]
                for k in order:
                    opts.nth(k).click(); pg.wait_for_timeout(400)
                    head = pl.locator("[data-match-heading]").inner_text().strip()
                    want_pct = opts.nth(k).locator("[data-match-resemblance]").get_attribute("data-match-resemblance")
                    shown_pct = pl.locator("[data-match-resemblance]").first.get_attribute("data-match-resemblance")
                    right = head.lower() == "his game played most like" if k == 0 else head.lower() == f"selected historical match · #{k + 1} closest"
                    ok(f"{w}px {u}: picking #{k + 1} updates the heading at once ('{head}') and shows that match's own percentile", right and want_pct == shown_pct, (head, want_pct, shown_pct))
            why = pg.locator("[data-match-why-selected]")
            if why.count():
                wt = why.inner_text()
                # Owner, Dec 8: the comparison leads with the takeaway and the ranking; the strength stays on the card above
                # (not repeated); a short heading, a clear legend and one sentence, the rest behind "How to read this chart".
                det = pg.locator("[data-match-detail]")
                ok(f"{w}px {u}: comparison is headed 'How their numbers compare' and leads with the ranking", "How their numbers compare" in det.locator("h3").inner_text() and re.search(r"^Of [\d,]+ NBA player seasons since 1996-97, .+ is the (closest|#\d closest) to .+\u2019s game\.$", wt.strip()) is not None, wt)
                ok(f"{w}px {u}: ranking and strength stay separate (strength on the card, not repeated below)", "% of NBA games" not in det.inner_text() and pg.locator("[data-why-percentile]").count() >= 1)
                leg = det.locator("[data-match-legend]").inner_text()
                ok(f"{w}px {u}: legend names both markers", "orange dot" in leg and "blue ring" in leg, leg)
                note = det.locator("[data-match-chart-note]").inner_text()
                ok(f"{w}px {u}: one short explanation, scoped to each stat", len(note.split()) <= 25 and "on that stat" in note, note)
                hlp = det.locator("[data-match-chart-help]")
                ok(f"{w}px {u}: era, band, weighting and method are behind 'How to read this chart' (closed by default)", hlp.count() == 1 and hlp.evaluate("d => !d.open") and all(k in hlp.inner_text() for k in ("How to read this chart",)) and all(k in hlp.evaluate("d => d.textContent") for k in ("era average", "rotation players", "Shaded band", "reliably", "Full method")))
                # Phase 2: the middle line was called "the league average"; it is the average of that season's rotation
                # players (500+ minutes, 20+ games; lib/gameMatch, scripts/game_match/build_pool.py), so the help now says
                # "era average" and names the group. Same coverage: the line's meaning must still be explained there.
        pg.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
