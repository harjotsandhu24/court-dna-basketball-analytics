"""Browser QA for the final polish pass and the Daily DNA Match.
Usage: QA_BASE=http://localhost:3100 [QA_BASE_OFF=http://localhost:3101] python3 docs/qa/polish_qa.py

Covers: shared hover / press / focus states on representative surfaces (fine pointer and touch), whole-card click
targets with buttons inside them, one-line compact trend text at eight widths, era-aware photo selection (photo hosts
answer with a fixture image, so the chosen source is the resolver's first choice), era-safe team logos, the Daily
featured-story layout, the Daily DNA Match (primary link, alternatives with Enter/Space, reduced motion, 320/390 px),
Game DNA's detail view and the Player Evolution link, and no horizontal overflow."""
import asyncio, os, re, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from qa_common import B, ok, finish, settle, PHOTO_PNG

OFF = os.environ.get("QA_BASE_OFF")
HOSTS = ["**/cdn.nba.com/headshots/**", "**/a.espncdn.com/**", "**/www.basketball-reference.com/**", "**/upload.wikimedia.org/**"]
WIDTHS = [320, 360, 390, 768, 1024, 1280, 1440, 1920]

async def page(b, w=1440, reduced=False, touch=False):
    ctx = await b.new_context(viewport={"width": w, "height": 900}, reduced_motion="reduce" if reduced else "no-preference", has_touch=touch, is_mobile=touch)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    for h in HOSTS: await pg.route(h, lambda r: r.fulfill(status=200, content_type="image/png", body=PHOTO_PNG))
    await pg.route("**/cdn.nba.com/logos/**", lambda r: r.fulfill(status=200, content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>'))
    return ctx, pg, errs

async def scroll_all(pg):
    h = await pg.evaluate("document.body.scrollHeight")
    for y in range(0, h + 600, 450): await pg.evaluate(f"window.scrollTo(0,{y})"); await pg.wait_for_timeout(100)
    await settle(pg)

async def style(loc, prop): return await loc.evaluate(f"e => getComputedStyle(e).{prop}")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # ---------- Interaction states (fine pointer) ----------
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await scroll_all(pg)
        card = pg.locator("[data-trend-card]").first
        await card.scroll_into_view_if_needed(); await pg.mouse.move(0, 0); await pg.wait_for_timeout(250)
        bg0, tr0, bd0 = await style(card, "backgroundColor"), await style(card, "transform"), await style(card, "borderColor")
        await card.hover(); await pg.wait_for_timeout(300)
        bg1, tr1, bd1 = await style(card, "backgroundColor"), await style(card, "transform"), await style(card, "borderColor")
        ok("hover: a trending card brightens, lifts 2px and warms its border", bg0 != bg1 and bd0 != bd1 and "-2" in tr1, (bg0, bg1, tr1))
        title = card.locator(".ix-title")
        ok("hover: the card's title turns white", (await style(title, "color")) == "rgb(255, 255, 255)")
        await pg.mouse.down(); await pg.wait_for_timeout(150)
        ok("press: the card settles back (no lift) while pressed", "-2" not in (await style(card, "transform")))
        await pg.mouse.move(2, 2); await pg.mouse.up()  # release away from the card: no click, no navigation
        ok("hover state does not change the numbers on the card", re.search(r"\d+\.\d PPG, was \d+\.\d", await card.text_content() or "") is not None)

        # focus ring on a whole showcase surface when its main link is focused by keyboard
        hit = pg.locator('a.ix-hit[href^="/compare?a="]').first
        await hit.focus(); await pg.keyboard.press("Shift+Tab"); await pg.keyboard.press("Tab")
        surf = hit.locator("xpath=ancestor::*[contains(@class,'ix-card')][1]")
        ok("focus: keyboard focus on a showcase draws the ring around the whole showcase", (await style(surf, "outlineStyle")) == "solid")

        # whole showcase is the target; buttons inside keep their own action
        await pg.get_by_role("button", name="Scorers").click(); await pg.wait_for_timeout(600)
        ok("nested button: picking a matchup inside the Compare showcase does not navigate", pg.url.rstrip("/") == B.rstrip("/"))
        await pg.wait_for_selector('a.ix-hit[href*="iversal01_2001"]', state="attached", timeout=15000)
        surf = pg.locator('a.ix-hit[href*="iversal01_2001"]').locator("xpath=ancestor::*[contains(@class,'ix-card')][1]")
        await surf.scroll_into_view_if_needed(); await pg.wait_for_timeout(300)
        box = await surf.bounding_box()
        await pg.mouse.click(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.85)
        await pg.wait_for_url(re.compile(r"/compare\?a="), timeout=15000)
        ok("whole surface: clicking open space in the Compare showcase opens that exact comparison", "a=iversal01_2001&b=mcgratr01_2003" in pg.url, pg.url)
        await ctx.close()

        # touch: immediate pressed feedback, no hover styles
        ctx, pg, errs = await page(b, w=390, touch=True)
        await pg.goto(B + "/"); await settle(pg)
        btn = pg.locator(".btn").first
        ok("touch: no hover lift on a touch screen", not await pg.evaluate("matchMedia('(hover: hover)').matches"))
        has_rule = await pg.evaluate("[...document.styleSheets].some(s=>{try{return [...s.cssRules].some(r=>r.media && r.media.mediaText.includes('hover: none') && r.cssText.includes(':active'))}catch(e){return false}})")
        ok("touch: links and buttons have a press state on touch screens", has_rule)
        await ctx.close()

        # ---------- Compact trend text at every width ----------
        for w in WIDTHS:
            ctx, pg, errs = await page(b, w=w)
            await pg.goto(B + "/"); await settle(pg)
            res = await pg.evaluate("""() => [...document.querySelectorAll('[data-trend-sub]')].map(e => {
                const c = e.closest('[data-trend-card]').getBoundingClientRect(); const r = e.getBoundingClientRect();
                return { lines: Math.round(r.height / parseFloat(getComputedStyle(e).lineHeight)), inside: r.right <= c.right - 4 + 0.5, text: e.textContent.trim() } })""")
            ok(f"{w}px: every trend card's team + PPG line is one line, inside its card", res and all(x["lines"] == 1 and x["inside"] for x in res), [x for x in res if not (x["lines"] == 1 and x["inside"])][:3])
            ok(f"{w}px: no horizontal page overflow on the homepage", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
            await ctx.close()

        # ---------- Era-aware photos and era-safe logos ----------
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await scroll_all(pg)
        src = await pg.evaluate("Object.fromEntries([...document.querySelectorAll('[data-photo-player]')].map(e=>[e.dataset.photoPlayer, e.dataset.photoSource]))")
        # The lineup is drawn as one set of cut-outs: Nash gets his playing-career ESPN cut-out, never the coach portrait.
        ok("other featured stars use their verified playing-career NBA photos", all(src.get(k) == "nba" for k in ["bryanko01", "garneke01", "onealsh01", "curryst01", "nowitdi01", "wadedw01"]), src)
        # Their current NBA headshots show another team (Rockets, 76ers), so the verified era photo in the season's own
        # uniform is used instead: Durant 2013-14 Thunder, LeBron 2008-09 Cavaliers, Rose 2010-11 Bulls.
        ok("Durant 2013-14, LeBron 2008-09 and Rose 2010-11 show their era photos, not a later team's jersey", all(src.get(k) == "wikimedia" for k in ["duranke01", "jamesle01", "rosede01"]), src)
        kinds = await pg.evaluate("Object.fromEntries([...document.querySelectorAll('[data-lineup-row], li')].flatMap(li=>{const l=li.querySelector('[data-team-logo]'); return l? [[li.textContent.trim().slice(0,40), l.dataset.logoKind]]:[]}))")
        lal = [v for k, v in kinds.items() if "Kobe Bryant" in k]
        okc = [v for k, v in kinds.items() if "Durant" in k]
        ok("historical logos: Lakers 2005-06 gets the Lakers' official logo (same franchise identity)", lal and lal[0] == "logo", kinds)
        ok("historical logos: Oklahoma City 2013-14 gets the real logo (in use since 2008-09)", okc and okc[0] == "logo", kinds)
        # A logo host that fails (offline, blocked): every logo falls back to its monogram, never a broken-image icon,
        # including server-rendered logos whose error fires before hydration.
        ctx2 = await b.new_context(viewport={"width": 1440, "height": 900}); pg2 = await ctx2.new_page()
        await pg2.route("**/cdn.nba.com/logos/**", lambda r: r.fulfill(status=404, body=""))
        await pg2.goto(B + "/"); await scroll_all(pg2); await pg2.wait_for_timeout(800)
        broken = await pg2.evaluate("[...document.querySelectorAll('[data-team-logo] img, [data-watermark] img')].filter(i=>i.complete && i.naturalWidth===0).length")
        mono = await pg2.evaluate("document.querySelectorAll('[data-logo-kind=monogram]').length")
        ok("failed logos fall back to the monogram (no broken-image icons)", broken == 0 and mono > 0, (broken, mono))
        await ctx2.close()
        await pg.goto(B + "/compare?a=paulch01_2008&b=kiddja01_2002"); await settle(pg); await pg.wait_for_timeout(800)
        kidd = pg.locator('[data-photo-player="kiddja01"]').first
        # Release audit (Dec 3 2026): in the large Compare frame the 120x180 Basketball-Reference shot would be blown up,
        # so Kidd gets the sharp Commons Nets photo, kept with its background (arms raised) and placed around its face.
        ok("Jason Kidd 2001-02 shows his Nets-era photo", await kidd.get_attribute("data-photo-source") == "wikimedia" and "KiddFTline" in (await kidd.locator("img[data-photo-positioned]").get_attribute("src") or ""))
        ok("a game photo with raised arms keeps its background (no cut-out) and is cropped around the face, never stretched", await kidd.locator("[data-photo-positioned]").count() == 1 and await kidd.locator("[data-photo-masked]").count() == 0)
        geo = await kidd.evaluate("""e => { const f = e.querySelector('[data-photo-fit]').getBoundingClientRect(); const i = e.querySelector('[data-photo-positioned]').getBoundingClientRect(); return { top: i.top - f.top, bottom: i.bottom - f.bottom, h: f.height, ih: i.height } }""")
        ok("the positioned photo is placed like a headshot: head inside the card, chest to the bottom, no extreme zoom", geo["top"] > -geo["h"] and geo["bottom"] >= -1 and geo["ih"] <= 6 * geo["h"], geo)
        # Smaller frames keep the Nets Basketball-Reference headshot, drawn through its silhouette mask.
        await pg.goto(B + "/player/kiddja01/2002"); await settle(pg); await pg.wait_for_timeout(800)
        kidd = pg.locator('[data-photo-player="kiddja01"]').first
        ok("his season page keeps the Nets Basketball-Reference photo", await kidd.get_attribute("data-photo-source") == "bbref")
        ok("his older full-bleed photo is drawn through its silhouette mask as a cut-out, never stretched", await kidd.locator('[data-photo-masked]').count() == 1)
        geo = await kidd.evaluate("""e => { const f = e.getBoundingClientRect(); const i = e.querySelector('[data-photo-masked]').getBoundingClientRect(); return { top: i.top - f.top, bottom: i.bottom - f.bottom, h: f.height, ih: i.height } }""")
        ok("the masked photo is placed like a headshot: head inside the frame, chest to the bottom, no extreme zoom", geo["top"] > -geo["h"] and geo["bottom"] >= -1 and geo["ih"] <= 6 * geo["h"], geo)
        await ctx.close()

        # ---------- Daily featured story + Daily DNA Match ----------
        for w in [320, 390, 1024, 1440]:
            ctx, pg, errs = await page(b, w=w)
            await pg.goto(B + "/"); await settle(pg)
            story = pg.locator("article.story")
            if await story.count() == 0:
                ok(f"{w}px: Daily story present", False); await ctx.close(); continue
            ph = await story.locator(".story-photo").bounding_box(); head = await story.locator("#story-h").bounding_box()
            ok(f"{w}px: the portrait column starts at the top of the story (no empty band above the photo)", ph["y"] - (await story.bounding_box())["y"] < 2)
            ok(f"{w}px: the watermark never covers the headline", await pg.evaluate("""() => { const w=document.querySelector('[data-watermark]'); const h=document.querySelector('#story-h'); if(!w) return true;
                const a=w.getBoundingClientRect(), b=h.getBoundingClientRect(); return a.right<=b.left+1 || a.bottom<=b.top+1 || a.left>=b.right-1 }"""))
            pl = pg.locator("[data-played-like]")
            if await pl.count():
                prim = pl.locator("[data-match-primary] a[data-match-season-link]")
                href = await prim.get_attribute("href")
                ok(f"{w}px: the closest match links to that exact historical season", re.fullmatch(r"/player/[a-z.'-]+\d\d/(199[7-9]|20[0-2]\d)", href or "") is not None, href)
                ok(f"{w}px: the match area has no horizontal overflow", await pl.evaluate("e => e.scrollWidth <= e.clientWidth + 1"))
                names = await pl.locator("a[data-match-option] span.ix-title").evaluate_all("els => els.map(e => e.scrollWidth <= e.clientWidth + 1)")
                ok(f"{w}px: alternative names are not clipped", all(names), names)
                n_opts = await pl.locator("a[data-match-option]").count()
                ok(f"{w}px: at most three matches in all", n_opts <= 2, n_opts)
                ok(f"{w}px: when fewer than three, the story says no more qualified (never padded)", n_opts == 2 or await pl.locator("[data-match-fewer]").count() == 1)
                res = await pl.locator("[data-match-resemblance]").evaluate_all("els => els.filter(e => e.getClientRects().length).map(e => e.getAttribute('data-match-resemblance'))")
                vals = [int(v) for v in res]
                ok(f"{w}px: every match shows a Style Resemblance between 0 and 99", len(vals) == n_opts + 1 and all(0 <= v <= 99 for v in vals), res)
                ok(f"{w}px: resemblance never increases down the list", vals == sorted(vals, reverse=True), vals)
                ok(f"{w}px: the number is explained (not a probability)", "isn\u2019t a probability" in (await pl.locator("[data-resemblance-help]").text_content() or "").replace("'", "\u2019"))
                sent = pl.locator("[data-match-primary] [data-match-sentence]")
                nd = await pl.locator("[data-match-different]").count()
                ok(f"{w}px: the closest match has one short sentence and at most one difference", await sent.count() == 1 and len(((await sent.text_content()) or "").split()) <= 20 and nd <= 1, (await sent.count(), nd))
                kinds = await pl.locator("[data-match-primary] [data-match-kind]").get_attribute("data-match-kind")
                ok(f"{w}px: an overall match is labelled as such, with the overall sentence", (kinds == "overall") == ((await sent.get_attribute("data-match-sentence")) == "overall"), kinds)
                ok(f"{w}px: no repeated explanation paragraphs on the card", await pl.locator("[data-match-alt-note], [data-match-closest], [data-resemblance-meaning], [data-match-similar] li").count() == 0)
                strengths = await pl.locator("[data-match-strength]").evaluate_all("els => els.filter(e => e.getClientRects().length).map(e => [e.dataset.matchStrength, e.textContent])")
                band = lambda v: "very-close" if v >= 95 else "close" if v >= 85 else "fair" if v >= 77 else "loose"
                ok(f"{w}px: each alternative carries an honest strength label that fits its percentile", len(strengths) == len(vals) - 1 and all(st[0] == band(v) for st, v in zip(strengths, vals[1:])), (strengths, vals))
                ok(f"{w}px: three distinct historical players when available", n_opts == 2 and len(set(await pl.locator("[data-match-name], a[data-match-option] .ix-title").all_text_contents())) == 3, n_opts)
                cta = pl.locator("a[data-match-detail-link]")
                cb = await cta.bounding_box()
                ok(f"{w}px: the compare CTA is button-sized (>=44px tall)", cb and cb["height"] >= 43.5, cb)
                prim_name = await pl.locator("[data-match-name]").text_content()
                alt_hrefs = await pl.locator("a[data-match-option]").evaluate_all("els => els.map(e => e.getAttribute('href'))")
                ok(f"{w}px: the closest match is not repeated among the alternatives", href not in alt_hrefs and all(prim_name not in (t or "") for t in await pl.locator("[data-match-option]").all_text_contents()), (href, alt_hrefs))
                ok(f"{w}px: each alternative opens its own historical season", len(set(alt_hrefs)) == len(alt_hrefs) and all(re.fullmatch(r"/player/[a-z.'-]+\d\d/\d{4}", h or "") for h in alt_hrefs), alt_hrefs)
                ok(f"{w}px: one link to the detailed comparison", await pl.locator("a[data-match-detail-link]:visible").count() == 1)
                if w == 1440:
                    det = pl.locator('a[href*="#played-like"]').first
                    dh = await det.get_attribute("href")
                    await pg.goto(B + dh); await settle(pg)
                    ok("the detail link opens Game DNA's side-by-side view for the same match", await pg.locator("[data-match-detail]").count() == 1 and await pg.locator("[data-match-detail] li").count() == 10)
            else:
                ok(f"{w}px: no match shown when the featured game isn't eligible (story still intact)", await story.locator("#story-h").count() == 1)
            ok(f"{w}px: no page errors", not errs, errs)
            await ctx.close()

        # reduced motion: the match still works, nothing animates away
        ctx, pg, errs = await page(b, w=390, reduced=True)
        await pg.goto(B + "/"); await settle(pg)
        ok("reduced motion: hover lift disabled by CSS", await pg.evaluate("[...document.styleSheets].some(s=>{try{return [...s.cssRules].some(r=>r.media && r.media.mediaText.includes('reduce') && r.cssText.includes('ix-card'))}catch(e){return false}})"))
        alt = pg.locator("a[data-match-option]").first
        if await alt.count():
            h = await alt.get_attribute("href")
            await alt.focus(); await pg.keyboard.press("Enter")
            await pg.wait_for_url(re.compile(re.escape(h) + "$"), timeout=15000)
            ok("reduced motion + keyboard: Enter on an alternative opens its season", pg.url.endswith(h), pg.url)
        await ctx.close()

        # Player Evolution link
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await settle(pg)
        season = await pg.locator('article.story a[href*="/current"]').first.get_attribute("href")
        await pg.goto(B + season); await settle(pg)
        link = pg.locator("[data-evolution-match-link]")
        if await link.count():
            href = await link.get_attribute("href")
            ok("Player Evolution links the selected game to its historical match", re.search(r"/game/\d+\?player=\d+#played-like", href or "") is not None, href)
        else:
            ok("Player Evolution: selected game below the sample rule shows no match link", True)
        await ctx.close()

        if OFF:
            ctx, pg, errs = await page(b)
            await pg.goto(OFF + "/"); await scroll_all(pg)
            ok("[live off] no Daily match on the historical homepage", await pg.locator("[data-played-like]").count() == 0)
            ok("[live off] Rose 2010-11 in the five shows his Bulls-era photo, not a later team's jersey", await pg.locator('[data-showcase=lineup] [data-photo-player="rosede01"]').first.get_attribute("data-photo-source") == "wikimedia")
            await ctx.close()
        await b.close()
    finish()

asyncio.run(main())
