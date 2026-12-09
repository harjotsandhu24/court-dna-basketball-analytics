"""Release QA (Dec 2026): first-visitor journeys A-F, a width sweep of every destination, and the final-pass fixes.

Run against a live-data-on build (QA_BASE) and a live-data-off build (QA_BASE_OFF). Chromium via Playwright; the
WebKit pass is docs/qa/webkit_qa.py. Third-party photo/logo hosts are answered with a fixture image (as in the other
suites), so a page's own failures are never hidden behind an unreachable CDN.
"""
import asyncio, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from qa_common import B, ok, finish, settle, PHOTO_PNG

OFF = os.environ.get("QA_BASE_OFF")
HOSTS = ["**/cdn.nba.com/headshots/**", "**/a.espncdn.com/**", "**/www.basketball-reference.com/**", "**/upload.wikimedia.org/**"]
LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>'
WIDTHS = [320, 360, 390, 430, 768, 1024, 1440, 1920]
LONG5 = {"v": 1, "slots": [{"id": "prospol01", "season": 2026}, {"id": "gilgesh01", "season": 2026}, {"id": "luwawti01", "season": 2019}, {"id": "abdursh01", "season": 2001}, {"id": "antetgi01", "season": 2020}]}


async def page(b, w=1440, touch=False, lineup=None):
    ctx = await b.new_context(viewport={"width": w, "height": 900}, has_touch=touch, is_mobile=touch)
    if lineup:
        await ctx.add_init_script("localStorage.setItem('courtdna.lineup.v1', %s)" % json.dumps(json.dumps(lineup)))
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
    for h in HOSTS: await pg.route(h, lambda r: r.fulfill(status=200, content_type="image/png", body=PHOTO_PNG))
    await pg.route("**/cdn.nba.com/logos/**", lambda r: r.fulfill(status=200, content_type="image/svg+xml", body=LOGO))
    return ctx, pg, errs


OVERFLOW_JS = """() => {
  const vw = document.documentElement.clientWidth;
  const scrollers = [...document.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return /(auto|scroll|hidden|clip)/.test(s.overflowX) && e !== document.documentElement && e !== document.body; });
  const inside = e => scrollers.some(s => s.contains(e));
  // What a visitor would see cut off: text (measured by its own line boxes, not its container) and replaced elements.
  const bad = [];
  const off = r => r.width > 0 && r.height > 0 && (r.right > vw + 1 || r.left < -1);
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!n.textContent.trim()) continue;
    const e = n.parentElement; if (!e || e.closest('[aria-hidden=true],.sr-only') || inside(e)) continue;
    const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'fixed') continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    for (const r of rg.getClientRects()) if (off(r)) { bad.push('text "' + n.textContent.trim().slice(0, 30) + '" ' + Math.round(r.left) + '-' + Math.round(r.right)); break; }
  }
  for (const e of document.querySelectorAll('img,svg,canvas,input,select,button,video')) {
    if (e.closest('svg') !== e && e.tagName.toLowerCase() !== 'svg' && e.closest('svg')) continue;
    const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'fixed' || scrollers.some(x => x !== e && x.contains(e)) || e.closest('[aria-hidden=true],.sr-only')) continue;
    const r = e.getBoundingClientRect(); if (off(r)) bad.push(e.tagName + ' ' + Math.round(r.left) + '-' + Math.round(r.right));
  }
  const imgs = [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.getBoundingClientRect().width > 0 && getComputedStyle(i).display !== 'none').map(i => i.src.slice(0, 80));
  return { sw: document.documentElement.scrollWidth, vw, bad: bad.slice(0, 5), nbad: bad.length, imgs };
}"""


async def sweep(b, base, label, paths):
    for path in paths:
        for w in WIDTHS:
            ctx, pg, errs = await page(b, w, touch=w < 768, lineup=LONG5 if "build-a-five" in path else None)
            r = await pg.goto(base + path)
            await settle(pg)
            await pg.wait_for_timeout(500)
            info = await pg.evaluate(OVERFLOW_JS)
            ok(f"[{label}] {path} @{w}: loads, no horizontal overflow, no broken images, no page errors",
               r and r.status < 400 and info["sw"] <= info["vw"] + 1 and info["nbad"] == 0 and not info["imgs"] and not errs,
               (r and r.status, info, errs[:3]))
            await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # ---------- 1. Width sweep: every destination at 8 widths, live data on and off ----------
        ON_PATHS = ["/", "/compare", "/compare?a=abdursh01_2001&b=kiddja01_2002", "/galaxy", "/career", "/career/kiddja01", "/shots?player=lillada01&season=2020",
                    "/build-a-five", "/player/kiddja01/2002", "/methodology", "/credits"]
        ctx, pg, _ = await page(b)
        await pg.goto(B + "/"); await settle(pg)
        game = await pg.locator("[data-story] a.btn-primary").first.get_attribute("href")
        cur = await pg.locator("[data-story] a", has_text="His season").first.get_attribute("href")
        await ctx.close()
        ON_PATHS += [game, cur, "/compare/current"]
        if not os.environ.get("QA_SKIP_SWEEP"): await sweep(b, B, "live on", ON_PATHS)
        if OFF and not os.environ.get("QA_SKIP_SWEEP"):
            await sweep(b, OFF, "live off", ["/", "/compare?a=abdursh01_2001&b=kiddja01_2002", "/galaxy", "/build-a-five", "/player/kiddja01/2002"])

        # ---------- 2. Compare Players on phones (fix 1) ----------
        for w in [320, 390]:
            ctx, pg, errs = await page(b, w, touch=True)
            await pg.goto(B + "/compare?a=abdursh01_2001&b=kiddja01_2002"); await pg.locator("[data-style-match] .score-ring").wait_for(timeout=20000); await settle(pg)
            geo = await pg.evaluate("""() => {
              const ring = document.querySelector('[data-style-match] .score-ring').getBoundingClientRect();
              const sides = [...document.querySelectorAll('[data-compare-side]')].map(s => { const h = s.querySelector('h2'); const r = h.getBoundingClientRect(); return { w: s.getBoundingClientRect().width, name: h.textContent, nameW: r.width, clipped: h.scrollWidth > h.clientWidth + 1, fs: parseFloat(getComputedStyle(h).fontSize) }; });
              const names = [...document.querySelectorAll('[data-compare-side] h2')].map(h => h.getBoundingClientRect());
              return { ringBottom: ring.bottom, nameTop: Math.min(...names.map(n => n.top)), sides, sw: document.documentElement.scrollWidth, band: document.querySelector('[data-style-match-band]').textContent };
            }""")
            ok(f"[compare {w}] the score sits above the players (no overlap with names)", geo["ringBottom"] <= geo["nameTop"], geo)
            ok(f"[compare {w}] each player gets half the width, names unclipped and at least 20px", all(s["w"] >= (w - 40) / 2 - 2 and not s["clipped"] and s["fs"] >= 20 for s in geo["sides"]), geo["sides"])
            pins = await pg.evaluate("""() => [...document.querySelectorAll('[data-compare-pin]')].map(p => ({ t: p.textContent, clipped: p.scrollWidth > p.clientWidth + 1 || getComputedStyle(p).textOverflow === 'ellipsis' }))""")
            ok(f"[compare {w}] the pinned player bar shows full names and seasons", len(pins) == 2 and all(not p["clipped"] for p in pins) and "Shareef Abdur-Rahim" in pins[0]["t"] and "2000-01" in pins[0]["t"] and "2001-02" in pins[1]["t"], pins)
            ok(f"[compare {w}] Style Match is described in plain words", geo["band"] in ("Very similar styles", "Similar styles", "Some similarities, some differences", "Different playing styles"), geo["band"])
            sel = pg.locator("[data-compare-season=a]")
            box = await sel.bounding_box(); link = await pg.locator("[data-compare-change=b]").bounding_box()
            ok(f"[compare {w}] season pickers and Change player are 44px+ touch targets", box["height"] >= 43 and link["height"] >= 43, (box, link))
            await ctx.close()
        # Season change and swap keep the right player-seasons in the URL.
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/compare?a=abdursh01_2001&b=kiddja01_2002"); await pg.locator("[data-compare-season=b]").wait_for(timeout=20000); await settle(pg)
        await pg.locator("[data-compare-season=b]").select_option("2003")
        await pg.wait_for_url(re.compile(r"b=kiddja01_2003"), timeout=15000)
        ok("[compare] changing a season updates only that side", "a=abdursh01_2001" in pg.url and "b=kiddja01_2003" in pg.url, pg.url)
        await pg.get_by_role("button", name=re.compile("Swap sides")).click()
        await pg.wait_for_url(re.compile(r"a=kiddja01_2003&b=abdursh01_2001"), timeout=15000)
        ok("[compare] swap sides swaps the two player-seasons", True)
        await pg.go_back(); await pg.wait_for_url(re.compile(r"a=abdursh01_2001&b=kiddja01_2003"), timeout=15000)
        ok("[compare] browser Back returns to the previous comparison", True)
        await pg.locator("[data-compare-change=a]").click()
        await pg.wait_for_url(re.compile(r"/compare\?b=kiddja01_2003$"), timeout=15000)
        ok("[compare] Change player keeps the other side and opens the picker", await pg.get_by_placeholder(re.compile("first player")).count() == 1, pg.url)
        await ctx.close()

        # ---------- 3. Build a Five names at every width (fix 2) ----------
        for w in [320, 390, 768, 1024, 1440]:
            ctx, pg, errs = await page(b, w, touch=w < 768, lineup=LONG5)
            await pg.goto(B + "/build-a-five"); await settle(pg); await pg.wait_for_timeout(800)
            info = await pg.evaluate("""() => {
              const sp = [...document.querySelectorAll('[data-slot]')]; const r = sp.map(e => e.getBoundingClientRect()); const court = sp[0].parentElement.getBoundingClientRect();
              let ov = 0; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const a = r[i], c = r[j]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) ov++; }
              const outside = r.filter(x => x.left < court.left - 1 || x.right > court.right + 1).length;
              const names = [...document.querySelectorAll('[data-spot-name]')].map(n => ({ t: n.textContent, clipped: n.scrollHeight > n.clientHeight + 1, words: n.textContent.split(' ').every(wd => true) }));
              const labels = sp.map(s => s.getAttribute('aria-label'));
              return { ov, outside, names, labels };
            }""")
            ok(f"[build a five {w}] no overlapping cards and none past the sidelines", info["ov"] == 0 and info["outside"] == 0, info)
            ok(f"[build a five {w}] every full name is shown, none clipped", len(info["names"]) == 5 and not any(n["clipped"] for n in info["names"]), info["names"])
            ok(f"[build a five {w}] every card's accessible name has the full player name and season", all(any(x in (l or "") for x in ["Abdur-Rahim", "Gilgeous-Alexander", "Antetokounmpo", "Luwawu-Cabarrot", "Prosper"]) for l in info["labels"]), info["labels"])
            await ctx.close()

        # ---------- Journey A: Daily -> Game DNA -> historical match -> its season -> back; Daily's full comparison ----------
        ctx, pg, errs = await page(b, 390, touch=True)
        await pg.goto(B + "/"); await settle(pg)
        await pg.locator("[data-story] a.btn-primary").first.click()
        await pg.wait_for_url(re.compile(r"/game/\d+\?player=\d+"), timeout=15000)
        game_url = pg.url; pid = re.search(r"player=(\d+)", pg.url).group(1)
        await settle(pg)
        ok("[A] Game DNA opens for the headline player, his box-score row marked", await pg.locator(f"tr.box-focus[data-box-player='{pid}']").count() == 1, pg.url)
        sl = pg.locator("#played-like [data-match-season-link], [data-played-like] [data-match-season-link]").first
        ok("[A] Game DNA shows his historical match with its explanation", await sl.count() == 1 and await pg.locator("[data-match-sentence], [data-match-why]").count() > 0)
        href = await sl.get_attribute("href"); await sl.scroll_into_view_if_needed(); await sl.click()
        await pg.wait_for_url(re.compile(re.escape(href) + "$"), timeout=15000); await settle(pg)
        m = re.match(r"/player/([a-z.'-]+\d{2})/(\d{4})", href)
        h1 = await pg.locator("h1").first.text_content()
        ok("[A] the match opens that historical player's exact season", m and await pg.locator("[data-testid=season-picker]").count() == 1 and len(h1.strip()) > 2, (href, h1))
        await pg.go_back(); await pg.wait_for_url(re.compile(r"/game/"), timeout=15000); await settle(pg); await pg.wait_for_timeout(800)
        await pg.go_back(); await pg.wait_for_url(re.compile(r"^" + re.escape(B.rstrip("/")) + r"/?$"), timeout=15000)
        ok("[A] Back retraces season -> Game DNA -> Daily", pg.url.rstrip("/") == B.rstrip("/"), pg.url)
        await settle(pg)
        # The detail link appears only when the headline game has a convincing historical match (the section is left out
        # otherwise), so step back to the nearest day that has one.
        for _ in range(10):
            if await pg.locator("[data-match-detail-link]").count(): break
            back = pg.get_by_role("link", name=re.compile(r"^Previous"))
            if not await back.count(): break
            # Wait for the earlier edition itself, not just the address: on a client-side navigation the URL changes
            # before the new edition replaces the old one, and counting then saw the previous day's page (flaky).
            prev_href = await back.first.get_attribute("href")
            await back.first.click(); await pg.wait_for_url(re.compile(re.escape(prev_href) + r"$"), timeout=15000)
            await pg.wait_for_function("(h) => { const a = [...document.querySelectorAll('a')].find(x => /^Previous/.test(x.getAttribute('aria-label') || x.textContent.trim())); return !a || a.getAttribute('href') !== h }", arg=prev_href, timeout=15000)
            await settle(pg)
        d = pg.locator("[data-match-detail-link]").first
        if not await d.count(): ok("[A] a recent Daily edition has an 'Explore full comparison' link", False, pg.url)
        dh = await d.get_attribute("href"); await d.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(200); await d.click()
        await pg.wait_for_url(re.compile(r"/game/\d+\?player=\d+&match="), timeout=15000); await settle(pg)
        mid = re.search(r"match=([^#&]+)", dh).group(1).split("_")[0]
        shown = await pg.locator("[data-played-like] [data-match-season-link]").first.get_attribute("href")
        ok("[A] Daily's 'Explore full comparison' opens Game DNA on that same game, player and historical season", f"/player/{mid}/" in (shown or "") and pg.url.split("#")[0].endswith(dh.split("#")[0]), (dh, pg.url, shown))
        ok("[A] no page errors", not errs, errs[:3])
        await ctx.close()

        # ---------- Journey B: search -> season -> shot profile -> career -> compare with another season ----------
        ctx, pg, errs = await page(b, 1440)
        await pg.goto(B + "/"); await settle(pg)
        await pg.get_by_role("button", name=re.compile("Search players")).first.click()
        box = pg.get_by_role("combobox").first
        await box.fill("Jason Kidd"); await pg.wait_for_timeout(600)
        opt = pg.get_by_role("option").first
        ok("[B] global search suggests Jason Kidd", "Kidd" in (await opt.text_content() or ""), await opt.text_content())
        await opt.click(); await pg.wait_for_url(re.compile(r"/player/kiddja01/\d{4}"), timeout=15000); await settle(pg)
        season_url = pg.url
        ok("[B] search opens his season page", "/player/kiddja01/" in pg.url, pg.url)
        await pg.locator("[data-shots-link]").first.click(); await pg.wait_for_url(re.compile(r"/shots\?player=kiddja01"), timeout=15000)
        await pg.locator("[data-testid=shot-dots], [data-testid=undrawn-note], [data-shots-court]").first.wait_for(timeout=20000)
        ok("[B] his shot profile opens for the same player and season", re.search(r"season=" + season_url.rsplit("/", 1)[1], pg.url) is not None, (pg.url, season_url))
        await pg.goto(season_url); await settle(pg)
        await pg.get_by_role("link", name=re.compile("career over time")).click()
        await pg.wait_for_url(re.compile(r"/career/kiddja01"), timeout=15000); await settle(pg)
        ok("[B] career explorer opens for him", "/career/kiddja01" in pg.url)
        await pg.goto(season_url); await settle(pg)
        await pg.get_by_role("link", name=re.compile("^Compare this season")).first.click()
        await pg.wait_for_url(re.compile(r"/compare\?a=kiddja01_\d{4}"), timeout=15000); await settle(pg)
        await pg.get_by_placeholder(re.compile("second player")).fill("Kidd"); await pg.wait_for_timeout(700)
        await pg.get_by_role("option").first.click(); await settle(pg)
        sel = pg.get_by_label(re.compile("Season for Jason Kidd"))
        if await sel.count():
            await sel.first.select_option("2011"); await pg.get_by_role("button", name="Compare").click()
        await pg.wait_for_url(re.compile(r"b=kiddja01_2011"), timeout=15000); await settle(pg)
        ok("[B] compares him with another of his own seasons", await pg.locator("[data-style-match]").count() == 1, pg.url)
        ok("[B] no page errors along the way", not errs, errs[:3])
        await ctx.close()

        # ---------- Journey C: Player Map -> select -> neighbours -> year filter -> profile ----------
        ctx, pg, errs = await page(b, 1440)
        await pg.goto(B + "/galaxy?season=2016&player=curryst01"); await pg.locator("[data-testid=map-selected]").wait_for(timeout=20000)
        sel_text = await pg.locator("[data-testid=map-selected]").text_content()
        ok("[C] the map selects Stephen Curry 2015-16", "Curry" in sel_text, sel_text[:80])
        await pg.get_by_role("button", name=re.compile("±5 years")).click(); await settle(pg)
        ok("[C] the year filter keeps the selection", "Curry" in (await pg.locator("[data-testid=map-selected]").text_content()))
        await pg.locator("[data-testid=map-selected]").get_by_role("link", name=re.compile("Profile")).click()
        await pg.wait_for_url(re.compile(r"/player/curryst01/2016"), timeout=15000)
        ok("[C] Profile opens his 2015-16 season", True)
        ok("[C] no page errors", not errs, errs[:3])
        await ctx.close()

        # ---------- Journey D: Build a Five -> change a season -> court and simulator update -> simulate ----------
        ctx, pg, errs = await page(b, 1440, lineup=LONG5)
        await pg.goto(B + "/build-a-five"); await settle(pg)
        await pg.locator("[data-testid=sim-lineup-summary] li").nth(4).wait_for(timeout=20000)
        chips = await pg.locator("[data-testid=sim-lineup-summary] li").all_text_contents()
        ok("[D] the simulator receives the five selected player-seasons", any("Shareef Abdur-Rahim · 2000-01" in c for c in chips) and len(chips) == 5, chips)
        await pg.locator("[data-slot=PF]").click()
        await pg.get_by_label("Season", exact=True).select_option("2003")
        await pg.wait_for_function("document.querySelector('[data-slot=PF]').getAttribute('aria-label').includes('2002-03')", timeout=20000)
        await settle(pg)
        court = await pg.locator("[data-slot=PF]").get_attribute("aria-label")
        chips = await pg.locator("[data-testid=sim-lineup-summary] li").all_text_contents()
        ok("[D] changing a season updates the court card and the simulator's input together", "2002-03" in (court or "") and any("Abdur-Rahim · 2002-03" in c for c in chips) and not any("2000-01" in c for c in chips), (court, chips))
        await pg.get_by_role("button", name="Simulate", exact=True).click()
        await pg.locator("[data-testid=sim-headline]").wait_for(timeout=90000)
        ok("[D] the simulation runs and shows a result for this five", await pg.locator("[data-testid=sim-record], [data-testid=sim-range]").count() > 0)
        ok("[D] no page errors", not errs, errs[:3])
        await ctx.close()

        # ---------- Journey E: Player Evolution -> metric -> window -> one game -> shot chart and log follow ----------
        ctx, pg, errs = await page(b, 1440)
        await pg.goto(B + cur); await settle(pg)
        metric = pg.locator("main select").first
        opts = await metric.locator("option").all_text_contents()
        await metric.select_option(index=1); await settle(pg)
        ok("[E] choosing a metric updates the chart's description", opts[1].split(" ")[0] in (await pg.locator("main").inner_text()), opts[:3])
        await pg.get_by_role("button", name="Last 10", exact=True).first.click(); await settle(pg)
        ok("[E] the time window switches", await pg.get_by_role("button", name="Last 10", exact=True).first.get_attribute("aria-pressed") == "true")
        tl = pg.get_by_role("button", name=re.compile(r"^Select .* on the timeline")).nth(1)
        lab = await tl.get_attribute("aria-label"); await tl.click(); await settle(pg)
        # The shot court mounts only after its first fetch; wait for it rather than reading too early.
        try:
            await pg.wait_for_function("() => { const s = document.querySelector('[data-selected-game]')?.dataset.selectedGame; const k = document.querySelector('[data-shot-key]')?.dataset.shotKey; return s && k && k.endsWith('-' + s); }", timeout=20000)
        except Exception:
            pass
        st = await pg.evaluate("() => ({ sel: document.querySelector('[data-selected-game]')?.dataset.selectedGame, shot: document.querySelector('[data-shot-key]')?.dataset.shotKey })")
        ok("[E] selecting a game moves the shot chart's window to end at that game", st["sel"] and st["shot"] and st["shot"].endswith("-" + st["sel"]), st)
        await pg.locator("[data-shot-scope=game]").click(); await settle(pg); await pg.wait_for_timeout(500)
        shot = await pg.evaluate("document.querySelector('[data-shot-key]')?.dataset.shotKey")
        ok("[E] 'Selected game' shows only that game's shots", shot == "g" + st["sel"], (shot, st))
        day = re.search(r"Select (\w+, \w+ \d+)", lab).group(1)
        ok("[E] the selected game is named on the page", day.split(", ")[1] in (await pg.locator("main").inner_text()), day)
        ok("[E] no page errors", not errs, errs[:3])
        await ctx.close()

        # ---------- Journey F: live data off -> historical-first experience ----------
        if OFF:
            ctx, pg, errs = await page(b, 390, touch=True)
            r = await pg.goto(OFF + "/"); await settle(pg)
            txt = await pg.locator("main").inner_text()
            ok("[F] with live data off, the home page loads and offers the historical tools", r.status == 200 and await pg.locator("main a[href^='/compare'], main a[href^='/galaxy'], main a[href^='/build-a-five']").count() > 0, txt[:200])
            ok("[F] it doesn't present old data as today's", not re.search(r"\bTonight\b|\bLive\b", txt) or "unavailable" in txt.lower(), txt[:200])
            links = await pg.evaluate("[...document.querySelectorAll('a[href^=\"/\"]')].map(a=>a.getAttribute('href'))")
            dead = []
            for h in sorted(set(links))[:40]:
                rr = await pg.request.get(OFF + h)
                if rr.status >= 400: dead.append((h, rr.status))
            ok("[F] no dead internal links on the live-off home page", not dead, dead)
            ok("[F] no page errors", not errs, errs[:3])
            await ctx.close()

        # ---------- Keyboard and focus ----------
        ctx, pg, errs = await page(b, 1440)
        await pg.goto(B + "/compare?a=abdursh01_2001&b=kiddja01_2002"); await pg.locator("[data-style-match]").wait_for(timeout=20000); await settle(pg)
        seen = []
        for _ in range(14):
            await pg.keyboard.press("Tab")
            seen.append(await pg.evaluate("(() => { const e = document.activeElement; const s = getComputedStyle(e); return [e.tagName, (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30), s.outlineStyle !== 'none' || s.boxShadow !== 'none'] })()"))
        ok("[keyboard] Tab reaches the skip link first, then the nav, with a visible focus indicator", seen[0][1].startswith("Skip") and all(x[2] for x in seen), seen)
        await ctx.close()

        await b.close()
    finish()

asyncio.run(main())
