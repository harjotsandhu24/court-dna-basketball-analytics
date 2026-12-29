"""Browser QA for the homepage showcases (components/home/*). Runs against a live-on server (QA_BASE) and, if given,
a live-off server (QA_BASE_OFF). Usage: QA_BASE=http://localhost:3100 QA_BASE_OFF=http://localhost:3101 python3 docs/qa/showcase_qa.py"""
import asyncio, os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from qa_common import B, ok, finish, settle

OFF = os.environ.get("QA_BASE_OFF")
IMG = ["**/cdn.nba.com/**", "**/a.espncdn.com/**", "**/www.basketball-reference.com/**", "**/upload.wikimedia.org/**"]
FIVE = ["Rose", "Bryant", "Durant", "Garnett", "O'Neal"]
OTHER = json.dumps({"v": 1, "slots": [{"id": "duncati01", "season": 2003}, None, None, None, None]})

async def new(b, init=None, reduced=False, w=1440):
    ctx = await b.new_context(viewport={"width": w, "height": 900}, reduced_motion="reduce" if reduced else "no-preference")
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    for h in IMG: await pg.route(h, lambda r: r.abort())
    await pg.add_init_script("try{if(!sessionStorage.getItem('qa')){localStorage.clear();" + (f"localStorage.setItem('courtdna.lineup.v1',{json.dumps(init)});" if init else "") + "sessionStorage.setItem('qa','1')}}catch(e){}")
    return ctx, pg, errs

async def load_all(pg):
    h = await pg.evaluate("document.body.scrollHeight")
    for y in range(0, h + 600, 500): await pg.evaluate(f"window.scrollTo(0,{y})"); await pg.wait_for_timeout(120)
    await settle(pg)

async def spots(pg): return [await pg.locator(f'button[data-slot="{c}"]').inner_text() for c in ["PG", "SG", "SF", "PF", "C"]]

async def home_checks(b, base, tag):
    ctx, pg, errs = await new(b)
    await pg.goto(base + "/"); await load_all(pg)
    for h in ["How two players match", "Where players take their shots", "Who played like whom", "scoring, season by season", "Assemble an all-time five"]:
        ok(f"[{tag}] showcase '{h}' is on the homepage", await pg.get_by_role("heading", name=h).count() == 1)
    ok(f"[{tag}] Compare link opens the exact matchup", await pg.locator('a[href="/compare?a=jamesle01_2009&b=wadedw01_2009"]').count() >= 1)
    ok(f"[{tag}] Map preview links to Curry 2015-16 on the map", await pg.locator('a[href="/galaxy?season=2016&player=curryst01"]').count() >= 1)
    ok(f"[{tag}] Career link opens Dirk at 2010-11", await pg.locator('a[href="/career/nowitdi01?season=2011"]').count() >= 1)
    txt = await pg.locator("main").text_content() or ""
    ok(f"[{tag}] featured players appear with real seasons", all(x in txt for x in ["Stephen Curry", "Dirk Nowitzki", "2010-11", "Derrick Rose", "2010-11", "Shaquille O'Neal", "1999-00"]))
    ok(f"[{tag}] the map preview drew its dots", await pg.locator('section[aria-labelledby="map-show-h"] svg circle').count() > 100)
    # keyboard: tab to a matchup button and switch
    btn = pg.get_by_role("button", name="Scorers"); await btn.focus(); await pg.keyboard.press("Enter")
    await pg.locator('section[aria-labelledby="matchup-h"]').get_by_text("Allen Iverson").first.wait_for(timeout=10000)
    ok(f"[{tag}] keyboard Enter on a matchup button switches the matchup", (await btn.get_attribute("aria-pressed")) == "true")
    ok(f"[{tag}] no page errors", not errs, errs)
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await home_checks(b, B, "live " + os.environ.get("QA_MODE", "on"))
        ctx, pg, _ = await new(b)
        await pg.goto(B + "/"); await settle(pg)
        h1 = (await pg.locator("h1").first.text_content() or "").upper()
        if os.environ.get("QA_MODE") == "off":
            ok("[live off] historical introduction first, no daily scoreboard, search present", "COMPARE NBA PLAYERS" in h1 and await pg.locator('[aria-label="Edition date"]').count() == 0 and await pg.locator("main input").count() >= 1, h1)
        else:
            ok("[live on] DNA Daily is first, with its scoreboard", "DNA DAILY" in h1 and await pg.locator('[aria-label="Edition date"]').count() == 1, h1)
        await ctx.close()
        # Build a Five handoff: empty storage
        ctx, pg, _ = await new(b); await pg.goto(B + "/"); await load_all(pg)
        await pg.get_by_role("button", name="Open this five in Build a Five").click()
        await pg.wait_for_url(B + "/build-a-five", timeout=15000)
        await pg.wait_for_function("document.querySelector('button[data-slot=C]') && !document.querySelector('button[data-slot=C]').getAttribute('aria-label').includes('empty')", timeout=20000)
        s = await spots(pg)
        ok("featured five load into Build a Five in position", all(n in x for n, x in zip(FIVE, s)), s)
        ok("featured seasons are the ones shown", all(y in " ".join(s) for y in ["2010-11", "2005-06", "2013-14", "2003-04", "1999-00"]), s)
        await ctx.close()

        # A different saved lineup: asks first; Cancel keeps it; Replace loads the five
        ctx, pg, _ = await new(b, init=OTHER); await pg.goto(B + "/"); await load_all(pg)
        await pg.get_by_role("button", name="Open this five in Build a Five").click(); await settle(pg)
        ok("a different saved lineup triggers a confirmation", await pg.get_by_role("group", name="Replace your saved lineup?").count() == 1 and pg.url == B + "/")
        await pg.get_by_role("button", name="Cancel").click(); await settle(pg)
        saved = await pg.evaluate("localStorage.getItem('courtdna.lineup.v1')")
        ok("Cancel leaves the saved lineup untouched", saved == OTHER, saved)
        await pg.get_by_role("button", name="Open this five in Build a Five").click(); await pg.get_by_role("button", name="Replace and open").click()
        await pg.wait_for_url(B + "/build-a-five", timeout=15000)
        await pg.wait_for_function("document.querySelector('button[data-slot=C]') && !document.querySelector('button[data-slot=C]').getAttribute('aria-label').includes('empty')", timeout=20000)
        ok("Replace and open loads the featured five", all(n in x for n, x in zip(FIVE, await spots(pg))))
        await ctx.close()
        ctx, pg, _ = await new(b, init=OTHER); await pg.goto(B + "/"); await load_all(pg)
        await pg.get_by_role("button", name="Open this five in Build a Five").click(); await pg.get_by_role("button", name="Keep mine and open").click()
        await pg.wait_for_url(B + "/build-a-five", timeout=15000); await pg.locator('button[data-slot="PG"]:has-text("Duncan")').wait_for(timeout=20000)
        ok("Keep mine and open keeps the visitor's lineup", "Duncan" in (await spots(pg))[0])
        await ctx.close()

        # Career starting season
        ctx, pg, _ = await new(b); await pg.goto(B + "/career/nowitdi01?season=2011"); await pg.get_by_role("button", name="Previous season").wait_for(); await settle(pg)
        ok("Career opens at 2010-11 from the showcase link", (await pg.locator("[aria-live=polite] .font-display").first.inner_text()) == "2010-11")
        await pg.goto(B + "/career/nowitdi01?season=1990"); await pg.get_by_role("button", name="Previous season").wait_for(); await settle(pg)
        ok("an unknown ?season falls back to the latest season", (await pg.locator("[aria-live=polite] .font-display").first.inner_text()) == "2018-19")
        await pg.goto(B + "/career/nowitdi01"); await pg.get_by_role("button", name="Previous season").wait_for(); await settle(pg)
        ok("the plain career URL still opens the latest season", (await pg.locator("[aria-live=polite] .font-display").first.inner_text()) == "2018-19")
        await ctx.close()

        # Reduced motion and phone width
        ctx, pg, errs = await new(b, reduced=True, w=390); await pg.goto(B + "/"); await load_all(pg)
        ok("[390, reduced motion] no horizontal overflow", await pg.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0)
        names = await pg.locator('section[aria-labelledby="five-show-h"] .sm\\:hidden').all_inner_texts()
        ok("[390] all five court names are shown in full (last names)", [n for n in names if n.strip()] == ["Rose", "Bryant", "Durant", "Garnett", "O'Neal"], names)
        ok("[390, reduced motion] no page errors", not errs, errs)
        await ctx.close(); await b.close()
    finish()

asyncio.run(main())
