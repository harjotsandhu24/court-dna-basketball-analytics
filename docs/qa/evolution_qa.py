"""Browser QA for Player Evolution (timeline + shot chart) and the clarified match/pregame wording.
Usage: QA_BASE=http://localhost:3100 python3 docs/qa/evolution_qa.py

Player Evolution: the Daily story's season link selects that exact game; the default window can be compared; a game
in the URL is selected exactly; an earlier game with too little history opens on Last 5 (not an unavailable Last 10);
choosing Last 10 by hand is kept and explained, with averages against the season instead of dashes; every window button
updates the averages and stays pressed; hovering the chart shows that game's real line (checked against the game log);
clicking a game selects it and offers Game DNA, which opens that game with the player's row; the shot chart is drawn
without a click, follows the window/selected game (request key), and has a make/miss legend and six zones; tap on a
touch phone shows the tooltip; layout at 390/768/1024/1440 (side by side at 1440, stacked on phones, no overflow).
Match wording: percentile labels (no % sign), explanation values present. Pregame: summaries agree with the arrows."""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from qa_common import B, ok, finish, settle, PHOTO_PNG

HOSTS = ["**/cdn.nba.com/headshots/**", "**/a.espncdn.com/**", "**/www.basketball-reference.com/**", "**/upload.wikimedia.org/**"]

async def page(b, w=1440, touch=False):
    ctx = await b.new_context(viewport={"width": w, "height": 900}, has_touch=touch, is_mobile=touch)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    for h in HOSTS: await pg.route(h, lambda r: r.fulfill(status=200, content_type="image/png", body=PHOTO_PNG))
    return ctx, pg, errs

async def state(pg):
    return await pg.evaluate("""() => ({
      win: document.querySelector('[data-window][aria-pressed=true]')?.dataset.window,
      sel: document.querySelector('[data-selected-game]')?.dataset.selectedGame,
      verdict: document.querySelector('[data-testid=trend-verdict]')?.textContent || '',
      noCompare: !!document.querySelector('[data-verdict=no-compare]'),
      base: document.querySelector('[data-averages-base]')?.dataset.averagesBase || null,
      avgs: [...document.querySelectorAll('[data-average] dd')].map(e => e.textContent.trim()),
      shotKey: document.querySelector('[data-shot-key]')?.dataset.shotKey || null,
      n: +document.querySelector('svg[role=slider]')?.getAttribute('aria-valuemax'),
      now: +document.querySelector('svg[role=slider]')?.getAttribute('aria-valuenow'),
    })""")

async def point_at(pg, i, n, click=False, tap=False):
    svg = pg.locator("svg[role=slider]")
    vb = (await svg.get_attribute("viewBox")).split()
    W = float(vb[2]); bx = await svg.bounding_box()
    vx = 44 + (i * (W - 56)) / (n - 1)
    x = bx["x"] + vx / W * bx["width"]; y = bx["y"] + bx["height"] * 0.5
    if tap: await pg.touchscreen.tap(x, y)
    elif click: await pg.mouse.click(x, y)
    else: await pg.mouse.move(x, y)
    await pg.wait_for_timeout(250)

async def shots_ready(pg):
    await pg.wait_for_selector("[data-evolution-shots] [data-shot-key] svg[role=img]", timeout=20000)
    await pg.wait_for_function("() => !document.querySelector('[data-evolution-shots] [aria-busy=true]')", timeout=20000)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await settle(pg)
        season = await pg.locator('article.story a', has_text="His season").get_attribute("href")
        story_game = re.search(r"game=(\d+)", season or "")
        ok("the Daily story's 'His season' link names its game", story_game is not None, season)
        await pg.goto(B + season); await settle(pg)
        s = await state(pg)
        ok("Player Evolution from the story selects that exact game", story_game and s["sel"] == story_game.group(1), (s["sel"], season))
        ok("the default window can be compared (or is the season when nothing can)", (s["win"] in ("5", "10") and not s["noCompare"] and s["base"] == "previous") or s["win"] == "season", s)
        ok("the averages show numbers, not dashes", s["avgs"] and all(re.match(r"[\d.]+", a) for a in s["avgs"]), s["avgs"])
        top_t = (await pg.locator("[data-evolution-timeline]").bounding_box())["y"]
        top_s = (await pg.locator("[data-evolution-shots]").bounding_box())["y"]
        ok("1440px: the shot chart sits beside the timeline", abs(top_t - top_s) < 2, (top_t, top_s))
        ok("1440px: both tools start on the first screen", top_t < 900, top_t)
        await shots_ready(pg)
        ok("the shot chart is drawn without a click", await pg.locator("[data-evolution-shots] svg[role=img]").count() == 1)
        ok("shot chart: make/miss legend and deep-three ring explained", re.search(r"Made.*Missed.*30 ft", (await pg.locator("[data-shot-legend]").text_content()) or "") is not None)
        ok("shot chart: six zone summaries", await pg.locator("[data-evolution-shots] ul[aria-label='Shots by zone'] li").count() == 6)
        ok("shot chart follows the window (latest game: plain window key)", (await state(pg))["shotKey"] == s["win"], (await state(pg))["shotKey"])

        pid = re.search(r"/players/(\d+)/current", season).group(1)
        n = s["n"]
        # A game in the middle: pick the first index where Last 10 can't be compared but Last 5 can.
        log = await pg.evaluate("() => [...document.querySelectorAll('#log-h ~ div tbody tr')].map(r => ({id: r.querySelector('a[href^=\"/game/\"]').getAttribute('href').split('/')[2].split('?')[0], cells: [...r.querySelectorAll('td,th')].map(c => c.textContent.trim())}))")
        log = list(reversed(log))  # oldest first, same order as the chart
        idx = next((i for i in range(n) if i >= 10 and i < 19), None)  # Last 10 can't be compared, Last 5 can, some earlier games exist
        if idx is not None:
            gid = log[idx]["id"]
            await pg.goto(f"{B}/players/{pid}/current?game={gid}"); await settle(pg)
            s2 = await state(pg)
            ok("a game in the URL is selected exactly", s2["sel"] == gid, (s2["sel"], gid))
            ok("an earlier game with too little history opens on a window that can be compared", s2["win"] == "5" and not s2["noCompare"], s2)
            await pg.locator("[data-window='10']").click(); await pg.wait_for_timeout(300)
            s3 = await state(pg)
            ok("choosing Last 10 by hand is kept", s3["win"] == "10" and "window=10" in pg.url, (s3["win"], pg.url))
            ok("an unavailable comparison is explained", s3["noCompare"] and "can\u2019t be compared with the 10 before" in s3["verdict"], s3["verdict"])
            ok("...and the averages use his season instead of dashes", s3["base"] == "season" and all(re.match(r"[\d.]+", a) for a in s3["avgs"]), s3)
            await shots_ready(pg)
            ok("the shot chart uses the 10 games through the selected game", (await state(pg))["shotKey"] == f"10-{gid}", (await state(pg))["shotKey"])
            await pg.reload(); await settle(pg)
            ok("a chosen window survives a reload", (await state(pg))["win"] == "10")

        await pg.goto(f"{B}/players/{pid}/current"); await settle(pg)
        seen = []
        for k in ["5", "10", "20", "season"]:
            await pg.locator(f"[data-window='{k}']").click(); await pg.wait_for_timeout(300)
            st = await state(pg)
            ok(f"window {k}: pressed state shown", st["win"] == k and await pg.locator("[data-window][aria-pressed=true]").count() == 1)
            seen.append(tuple(st["avgs"]))
        ok("the window buttons change the averages", len(set(seen)) >= 2, seen)

        # Tooltip: hover each of a few games and compare with the game log.
        await pg.locator("[data-window='5']").click()
        good = 0; tried = 0
        for i in [0, n // 2, n - 1]:
            await point_at(pg, i, n)
            tip = pg.locator("[data-timeline-tip]")
            if await tip.count():
                tried += 1
                t = (await tip.text_content()).replace("–", "-")
                row = log[i]["cells"]
                if await tip.get_attribute("data-timeline-tip") == log[i]["id"] and f"{row[4]} PTS" in t and f"{row[5]} REB" in t and f"{row[6]} AST" in t and row[2].replace("–", "-") in t:
                    good += 1
        ok("hovering a game shows its real date, opponent, result, PTS, REB and AST", tried == 3 and good == 3, (tried, good))
        await point_at(pg, n // 2, n, click=True)
        st = await state(pg)
        ok("clicking a game selects it", st["sel"] == log[n // 2]["id"], (st["sel"], log[n // 2]["id"]))
        await pg.mouse.move(5, 5); await pg.wait_for_timeout(200)
        link = pg.locator("[data-tip-game-link]")
        ok("a clicked game offers its Game DNA link", await link.count() == 1 and (await link.get_attribute("href")) == f"/game/{st['sel']}?player={pid}")
        await shots_ready(pg)
        ok("the shot chart follows the clicked game", (await state(pg))["shotKey"] == f"5-{st['sel']}", (await state(pg))["shotKey"])
        await pg.locator("[data-shot-scope=game]").click(); await shots_ready(pg)
        ok("'Selected game' shows that game's shots", (await state(pg))["shotKey"] == f"g{st['sel']}")
        await pg.locator("[data-evolution-game-link]").click()
        await pg.wait_for_url(re.compile(rf"/game/{st['sel']}\?player={pid}$"), timeout=20000)
        await pg.locator("tr.box-focus").wait_for(timeout=15000)
        ok("Open Game DNA lands on that game with his row marked", await pg.locator(f"tr.box-focus[data-box-player='{pid}']").count() == 1)
        ok("no page errors (Player Evolution, desktop)", not errs, errs[:2])
        await ctx.close()

        # What changed + compact zones on a phone
        ctx, pg, errs = await page(b, w=390, touch=True)
        await pg.goto(f"{B}/players/{pid}/current"); await settle(pg); await shots_ready(pg)
        wc = pg.locator("[data-what-changed]")
        items = await wc.locator("[data-change]").evaluate_all("els => els.map(e => ({k: e.dataset.change, m: e.dataset.changeMove, t: e.textContent}))")
        metric = await pg.locator("#metric").input_value()
        ok("What changed: two or three plain observations", await wc.count() == 1 and 2 <= len(items) <= 3, items)
        ok("What changed doesn't repeat the chart's own stat", all(i["k"] != metric for i in items), (metric, items))
        ok("What changed: every up/down sentence names both numbers", all(i["m"] == "steady" or i["k"] == "summary" or re.search(r"(up|down) from [\d.]+", i["t"]) for i in items), items)
        ok("phone: a short 'Shooting by area' summary under the court", await pg.locator("[data-zone-summary]").is_visible() and 1 <= await pg.locator("[data-zone-chip]").count() <= 4)
        tog = pg.locator("[data-zone-toggle]")
        ok("phone: the full zone list starts closed", await tog.get_attribute("aria-expanded") == "false" and await pg.locator("[data-zone-list=closed]").count() == 1)
        bb = await tog.bounding_box()
        ok("phone: 'View all shot zones' is easy to tap (44px+)", bb["height"] >= 43.5, bb)
        await tog.click(); await pg.wait_for_timeout(350)
        ok("phone: tapping it opens all six zones", await tog.get_attribute("aria-expanded") == "true" and await pg.locator("[data-zone-list=open] ul[aria-label='Shots by zone'] li").count() == 6 and await pg.locator("[data-zone-list=open] ul[aria-label='Shots by zone']").is_visible())
        key = (await state(pg))["shotKey"]
        api = await pg.evaluate(f"fetch('/api/live/shots/{pid}/{key}').then(r => r.json())")
        chips = await pg.locator("[data-zone-chip]").evaluate_all("els => els.map(e => [e.dataset.zoneChip, e.textContent])")
        good = all((f"{api['zones'][z][1]} of {api['zones'][z][0]}" in t) or (f"{api['zones'][z][1]}/{api['zones'][z][0]}" in t) for z, t in chips)
        ok("phone: summary numbers equal the shots shown (same request)", good, (chips, api["zones"]))
        rows = await pg.locator("ul[aria-label='Shots by zone'] li").all_text_contents()
        ok("phone: the full list equals the shots shown", all(f"{api['zones'][z][1]}/{api['zones'][z][0]}" in rows[i] for i, z in enumerate(["x0_3", "x3_10", "x10_16", "x16_3p", "x3p", "x3d"])), rows)
        await pg.locator("[data-window='season']").click(); await shots_ready(pg); await pg.wait_for_timeout(300)
        key2 = (await state(pg))["shotKey"]
        api2 = await pg.evaluate(f"fetch('/api/live/shots/{pid}/{key2}').then(r => r.json())")
        rows2 = await pg.locator("ul[aria-label='Shots by zone'] li").all_text_contents()
        ok("phone: switching to Season updates the zone list (no stale numbers)", key2 == "season" and all(f"{api2['zones'][z][1]}/{api2['zones'][z][0]}" in rows2[i] for i, z in enumerate(["x0_3", "x3_10", "x10_16", "x16_3p", "x3p", "x3d"])), rows2)
        await tog.click(); await pg.wait_for_timeout(350)
        ok("phone: closing returns to the summary", await tog.get_attribute("aria-expanded") == "false" and await pg.locator("[data-zone-list=closed]").count() == 1)
        ok("phone: court still drawn", await pg.locator("[data-evolution-shots] svg[role=img]").is_visible())
        ok("no page errors (phone)", not errs, errs[:2])
        await ctx.close()
        ctx, pg, errs = await page(b, w=1440)
        await pg.goto(f"{B}/players/{pid}/current"); await settle(pg); await shots_ready(pg)
        ok("desktop: no zone toggle, full list shown", not await pg.locator("[data-zone-toggle]").is_visible() and await pg.locator("ul[aria-label='Shots by zone']").is_visible())
        tl = await pg.locator("[data-evolution-timeline]").bounding_box(); wcb = await pg.locator("[data-what-changed]").bounding_box()
        ok("desktop: What changed sits below the two visuals", wcb["y"] > tl["y"] + 100)
        await ctx.close()

        # Phone: tap shows the tooltip; stacked; no overflow at six widths
        for w in [320, 390, 768, 1024, 1440, 1920]:
            ctx, pg, errs = await page(b, w=w, touch=w <= 768)
            await pg.goto(f"{B}/players/{pid}/current"); await settle(pg)
            ok(f"{w}px: no horizontal overflow", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
            await shots_ready(pg)
            if w < 1280:
                order = await pg.evaluate("() => ['[data-evolution-timeline]','[data-evolution-shots]','[data-what-changed]','#log-h'].map(s => document.querySelector(s).getBoundingClientRect().top + scrollY)")
                ok(f"{w}px: order is timeline, shot chart, What changed, game log", order == sorted(order), order)
                tb = await pg.locator("[data-evolution-timeline]").bounding_box(); sb = await pg.locator("[data-evolution-shots]").bounding_box()
                ok(f"{w}px: timeline and shot chart stack", sb["y"] >= tb["y"] + tb["height"] - 1)
            if w <= 768:
                ok(f"{w}px: zone list starts closed under a summary", await pg.locator("[data-zone-list=closed]").count() == 1)
                await pg.locator("svg[role=slider]").scroll_into_view_if_needed()
                s0 = await state(pg)
                await point_at(pg, s0["n"] // 2, s0["n"], tap=True)
                ok(f"{w}px: tapping a game selects it and shows its line", await pg.locator("[data-timeline-tip] [data-tip-game-link]").count() == 1)
            ok(f"{w}px: no page errors", not errs, errs[:2])
            await ctx.close()

        # Match wording on the Daily story
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await settle(pg)
        pl = pg.locator("[data-played-like]")
        if await pl.count():
            txt = (await pl.text_content()) or ""
            prim = (await pl.locator("[data-match-primary]").text_content()) or ""
            ok("match strength is a plain label explained in words (no bare 'percentile', no '% similar')", re.search(r"(Very close|Close|Fair|Looser) match: this game looked more like .+ than \d+% of NBA games look like the player.s own season", prim) is not None and "percentile" not in txt.lower() and not re.search(r"\d+% (similar|identical)", txt, re.I), prim[:300])
            hl = (await pl.locator("[data-resemblance-help]").text_content()) or ""
            ok("the explanation (one tap away) says it isn't '% identical' or a talent ranking, and links the full method", "percent identical" in hl and "talent ranking" in hl and "Full method" in hl, hl[:200])
            for li in await pl.locator("[data-match-different]").all():
                t = await li.text_content()
                ok("each claim shows this game's value and the season's", "this game:" in t and re.search(r"\d{4}-\d{2}:", t) is not None, t)
        await ctx.close()

        # Pregame: summary words agree with the arrows
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await settle(pg)
        games = sorted(set(await pg.locator('a[href^="/game/"]').evaluate_all("els => els.map(e => e.getAttribute('href').split('?')[0])")))
        for g in games:
            await pg.goto(B + g); await settle(pg)
            if await pg.locator("[data-pregame-trends]").count(): break
        cards = await pg.locator("a[data-pregame-card]").evaluate_all("""els => els.map(a => ({dir: a.dataset.pregameCard, sum: a.querySelector('[data-pregame-summary]').textContent,
            moves: Object.fromEntries([...a.querySelectorAll('[data-trend-stat]')].map(l => [l.dataset.trendStat, l.dataset.trendMove])),
            driver: a.querySelector('[data-trend-driver]')?.dataset.trendStat || null}))""")
        ok("pregame: headings say 'Recently trending up/down'", await pg.get_by_text("Recently trending up").count() >= 1 and await pg.get_by_text("Recently trending down").count() >= 1)
        noun = {"pts": "scoring", "reb": "rebounding", "ast": "assists"}
        bad = []
        for c in cards:
            ups = [k for k, v in c["moves"].items() if v == "up"]; downs = [k for k, v in c["moves"].items() if v == "down"]
            s = c["sum"].lower()
            for k in ups:
                if noun[k] not in s.split(" but ")[0 if c["dir"] == "up" else -1]: bad.append(("up", k, c["sum"]))
            for k in downs:
                if noun[k] not in s.split(" but ")[-1 if c["dir"] == "up" else 0]: bad.append(("down", k, c["sum"]))
            for k, v in c["moves"].items():
                if v == "steady" and noun[k] in s and "add up" not in s: bad.append(("steady named", k, c["sum"]))
            if c["driver"] and c["moves"][c["driver"]] != c["dir"]: bad.append(("driver", c))
            if ups and downs and " but " not in s: bad.append(("mixed not named", c["sum"]))
        ok("pregame: every summary matches the arrows, mixed moves name both, the bold stat leads the listed direction", cards and not bad, bad[:3])
        await ctx.close()
        await b.close()
    finish()

asyncio.run(main())
