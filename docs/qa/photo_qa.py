"""Browser QA for the shared headshot system (components/PlayerPhoto.tsx + lib/photoManifest.ts).
Every image host is intercepted, so results do not depend on the real CDNs: each scenario serves a fixture PNG,
a 404, a dropped connection (outage) or a slow response, and checks what the page shows.
Usage: QA_BASE=http://localhost:3100 python3 docs/qa/photo_qa.py"""
import asyncio, os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from qa_common import B, ok, finish, settle, PHOTO_PNG

HOSTS = ["**/cdn.nba.com/**", "**/a.espncdn.com/**", "**/www.basketball-reference.com/**", "**/upload.wikimedia.org/**"]
PAGES = [("player profile", "/player/curryst01/2016", "curryst01"), ("compare", "/compare?a=jamesle01_2009&b=wadedw01_2009", "jamesle01"),
         ("map panel", "/galaxy?season=2016&player=curryst01", "curryst01"), ("career", "/career/ewingpa01", "ewingpa01")]

async def run(b, mode):
    ctx = await b.new_context(viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
    hits = {}
    async def handler(route):
        u = route.request.url; hits[u] = hits.get(u, 0) + 1
        if mode == "ok": await route.fulfill(status=200, content_type="image/png", body=PHOTO_PNG)
        elif mode == "404": await route.fulfill(status=404, body="")
        elif mode == "outage": await route.abort("connectionrefused")
        elif mode == "slow": await asyncio.sleep(4); await route.fulfill(status=200, content_type="image/png", body=PHOTO_PNG)
    for h in HOSTS: await pg.route(h, handler)
    out = {}; page_hits = {}; prev = {}
    for label, path, pid in PAGES:
        await pg.goto(B + path); await pg.wait_for_selector(f'[data-photo-player="{pid}"]', timeout=30000)
        box0 = await pg.locator(f'[data-photo-player="{pid}"]').first.bounding_box()
        if mode == "slow":
            await pg.wait_for_timeout(1000)
            src_mid = await pg.locator(f'[data-photo-player="{pid}"]').first.get_attribute("data-photo-source")
            ok(f"[slow] {label}: the tile shows while the image is still loading", src_mid == "tile", src_mid)
            await pg.wait_for_timeout(4500)
        else:
            await settle(pg); await pg.wait_for_timeout(600)
        el = pg.locator(f'[data-photo-player="{pid}"]').first
        src = await el.get_attribute("data-photo-source"); box1 = await el.bounding_box()
        broken = await pg.evaluate("[...document.images].filter(i => i.complete && i.naturalWidth === 0 && getComputedStyle(i).opacity !== '0').length")
        out[label] = src
        ok(f"[{mode}] {label}: no visible broken image", broken == 0, broken)
        ok(f"[{mode}] {label}: the photo box keeps its size", box0 and box1 and abs(box0["width"] - box1["width"]) < 1 and abs(box0["height"] - box1["height"]) < 1, (box0, box1))
        if mode in ("ok", "slow"): ok(f"[{mode}] {label}: a photo is shown", src in ("nba", "espn", "bbref", "wikimedia"), src)
        else: ok(f"[{mode}] {label}: falls back to the team tile", src == "tile", src)
        # No retry loop: once the page has settled, no image address is requested again.
        before = dict(hits); await pg.wait_for_timeout(2500)
        ok(f"[{mode}] {label}: no image is re-requested after the page settles (no retry loop)", hits == before, {k: hits[k] - before.get(k, 0) for k in hits if hits[k] != before.get(k, 0)})
        page_hits[label] = {k: hits[k] - prev.get(k, 0) for k in hits if hits[k] != prev.get(k, 0)}; prev = dict(hits)
        photos_on_page = await pg.locator("[data-photo-player]").count()
        ok(f"[{mode}] {label}: each photo address requested at most twice per portrait on the page", all(n <= 2 * photos_on_page for k, n in page_hits[label].items() if "/logos/" not in k), page_hits[label])
    await ctx.close()
    return out

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for mode in ("ok", "404", "outage", "slow"): print(mode, json.dumps(await run(b, mode)))
        # Identity: two players who share a surname resolve to different NBA ids; an unknown id resolves to no image.
        ctx = await b.new_context(); pg = await ctx.new_page(); await pg.goto(B + "/credits")
        r = await pg.evaluate("""async () => { const m = await fetch('/photos/nba_ids.json').then(r => r.json());
          return { a: m.map['jamesle01'], b: m.map['jamesmi01'] ?? null, c: m.map['davisan02'], d: m.map['davisan01'] ?? null }; }""")
        ok("similar names never share an NBA id", r["a"] != r["b"] and r["c"] != r["d"], r)
        await ctx.close(); await b.close()
    finish()

asyncio.run(main())
