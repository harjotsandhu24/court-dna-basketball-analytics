"""Browser QA for pregame Game DNA (scheduled games): player trends.
Usage: QA_BASE=http://localhost:3100 python3 docs/qa/pregame_qa.py
Checks: scheduled game opens the pregame view with both teams; at most two per list, nobody in both lists; each card has a
photo and links to /players/{id}/current; shown percentages agree with the two averages shown; teal up / muted down; a
'% n/a' line still shows both averages; side by side on desktop, stacked on phone; no overflow at six widths; no errors."""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from qa_common import B, ok, finish, settle, PHOTO_PNG

HOSTS = ["**/cdn.nba.com/headshots/**", "**/a.espncdn.com/**", "**/www.basketball-reference.com/**", "**/upload.wikimedia.org/**"]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        for h in HOSTS: await pg.route(h, lambda r: r.fulfill(status=200, content_type="image/png", body=PHOTO_PNG))
        await pg.goto(B + "/"); await settle(pg)
        games = sorted(set(await pg.locator('a[href^="/game/"]').evaluate_all("els => els.map(e => e.getAttribute('href').split('?')[0])")))
        target = None
        for g in games:
            await pg.goto(B + g); await settle(pg)
            if await pg.locator("[data-pregame-trends]").count(): target = g; break
        ok("a scheduled game on the scoreboard opens the pregame view with player trends", target is not None, games[:5])
        if not target: await b.close(); return finish()
        ok("pregame view shows both teams", await pg.locator("[data-pregame-team]").count() == 2)
        ok("no box score on a pregame page", await pg.locator("#box-h").count() == 0)
        tb = await pg.locator("[data-pregame-team]").evaluate_all("els => els.map(e => e.getBoundingClientRect().top)")
        ok("desktop: the two teams sit side by side", abs(tb[0] - tb[1]) < 2, tb)
        for i in range(2):
            team = pg.locator("[data-pregame-team]").nth(i)
            up = await team.locator("a[data-pregame-card=up]").evaluate_all("els => els.map(e => e.getAttribute('href'))")
            dn = await team.locator("a[data-pregame-card=down]").evaluate_all("els => els.map(e => e.getAttribute('href'))")
            ok(f"team {i+1}: at most two per list", len(up) <= 2 and len(dn) <= 2, (up, dn))
            ok(f"team {i+1}: nobody appears in both lists", not set(up) & set(dn), (up, dn))
            ok(f"team {i+1}: each card opens that player's current season", all(re.fullmatch(r"/players/[^/]+/current", h) for h in up + dn), up + dn)
            ok(f"team {i+1}: an empty list says so instead of padding", (len(up) > 0 or await team.locator("[data-pregame-empty=up]").count() == 1) and (len(dn) > 0 or await team.locator("[data-pregame-empty=down]").count() == 1))
        cards = pg.locator("a[data-pregame-card]")
        n = await cards.count()
        ok("at least one trend card on the page", n >= 1, n)
        ok("every card has a headshot slot (photo, or the photo component's monogram when none exists)", await pg.locator("a[data-pregame-card] [data-photo-player]").count() == n)
        lines = await pg.locator("[data-trend-stat]").evaluate_all("""els => els.map(e => ({t: e.textContent.replace(/\\s+/g,' ').replace(/^[↑↓→]/, ''), c: getComputedStyle(e.querySelector(':scope > span:nth-child(2) > span')).color, move: e.dataset.trendMove, dir: e.closest('[data-pregame-card]').getAttribute('data-pregame-card')}))""")
        bad = []
        for l in lines:
            m = re.search(r"([+−±])(\d+)%\s*([\d.]+)\s*vs.*?([\d.]+)\s*$", l["t"])
            if m:
                r, e = float(m.group(3)), float(m.group(4))
                pct = (r - e) / e * 100 if e else None
                sign = -1 if m.group(1) == "−" else 1
                if pct is None or abs(sign * int(m.group(2)) - pct) > 3: bad.append(l["t"])
            elif "% n/a" in l["t"]:
                if not re.search(r"[\d.]+\s*vs.*?[\d.]+", l["t"]): bad.append(l["t"])
            else: bad.append(l["t"])
        ok("every percentage agrees with the two averages shown (or says n/a and shows both)", not bad, bad[:4])
        ok("clear increases are teal", all(l["c"] == "rgb(94, 234, 212)" for l in lines if l["move"] == "up" and "%" in l["t"] and "n/a" not in l["t"]))
        ok("clear decreases use the muted red", all(l["c"] == "rgb(240, 166, 166)" for l in lines if l["move"] == "down" and "%" in l["t"] and "n/a" not in l["t"]))
        ok("small moves stay neutral grey, so the clear ones stand out", all(l["c"] not in ("rgb(94, 234, 212)", "rgb(240, 166, 166)") for l in lines if l["move"] == "steady"))
        ok("the rules are explained on the page", "last five" in ((await pg.locator("[data-pregame-trends]").text_content()) or "").lower() or "last 5" in ((await pg.locator("main").text_content()) or ""))
        if n:
            h = await cards.first.get_attribute("href")
            await cards.first.click(); await pg.wait_for_url(re.compile(re.escape(h) + "$"), timeout=20000)
            ok("clicking a trend card opens his current season", pg.url.endswith(h), pg.url)
        await ctx.close()
        for w in [320, 390, 768, 1024, 1440, 1920]:
            c2 = await b.new_context(viewport={"width": w, "height": 900}); p2 = await c2.new_page(); e2 = []
            p2.on("pageerror", lambda e: e2.append(str(e)))
            for h in HOSTS: await p2.route(h, lambda r: r.fulfill(status=200, content_type="image/png", body=PHOTO_PNG))
            await p2.goto(B + target); await settle(p2)
            ok(f"{w}px: no horizontal overflow", await p2.evaluate("document.documentElement.scrollWidth <= innerWidth"))
            if w <= 390:
                tb = await p2.locator("[data-pregame-team]").evaluate_all("els => els.map(e => e.getBoundingClientRect().top)")
                ok(f"{w}px: teams stack", tb[1] > tb[0] + 50, tb)
            ok(f"{w}px: no page errors", not e2, e2[:2])
            await c2.close()
        ok("no page errors", not errs, errs[:2])
        await b.close()
    finish()

asyncio.run(main())
