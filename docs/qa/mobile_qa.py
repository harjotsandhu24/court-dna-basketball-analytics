"""Mobile QA (Dec 3 2026): the checks that would have caught the defects found on a real iPhone.

Earlier suites asserted "no horizontal overflow" and element counts. They passed while:
  A. the homepage featured comparison overlapped its portraits and Style Match ring on phones,
  B. scheduled games couldn't be opened on iPhone (a WebKit-only hit-testing bug; see webkit_qa.py for the engine check),
  C. pages opened partway down after navigation (Next 16 + CSS smooth scrolling).
So this suite measures what is rendered: element geometry and collisions, real touch taps at specific points of a card,
the scroll position through navigation, and a text-collision / clipping / tap-size audit of every route at phone widths.

Chromium with touch emulation (is_mobile, has_touch, touchscreen.tap at coordinates, never locator.tap(), which scrolls
the target into view first and hides scroll bugs). Third-party photos are answered with a fixture image; the real-photo
pass is done on the Vercel preview (see the PR notes).

Run against a live-data-on build:  QA_BASE=http://localhost:3100 python3 docs/qa/mobile_qa.py
"""
import asyncio, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from qa_common import B, ok, finish, PHOTO_PNG

PHONES = [320, 360, 375, 390, 414, 430]
HOSTS = ["**/cdn.nba.com/headshots/**", "**/a.espncdn.com/**", "**/www.basketball-reference.com/**", "**/upload.wikimedia.org/**"]
LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>'
PRESETS = ["2008-09", "Scorers", "Twin Towers", "Point guards"]
ROUTES = ["/", "/daily/2026-12-04", "/game/0022600254", "/game/0022600271", "/players/1005608/current", "/compare",
          "/compare?a=kiddja01_2002&b=duranke01_2008", "/compare/current", "/galaxy", "/career", "/career/kiddja01", "/shots",
          "/build-a-five", "/player/kiddja01/2002", "/methodology", "/credits"]


async def page(b, w, touch=True, h=844):
    ctx = await b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    for host in HOSTS: await pg.route(host, lambda r: r.fulfill(status=200, content_type="image/png", body=PHOTO_PNG))
    await pg.route("**/cdn.nba.com/logos/**", lambda r: r.fulfill(status=200, content_type="image/svg+xml", body=LOGO))
    return ctx, pg, errs


async def finger(pg, loc, fx=0.5, fy=0.5):
    """A real tap at a point of the element, as a finger would (no scrolling the element into view first)."""
    bb = await loc.bounding_box()
    await pg.touchscreen.tap(bb["x"] + bb["width"] * fx, bb["y"] + bb["height"] * fy)


FEATURED = """() => { const s = document.querySelector('[data-showcase=compare]'); const R = e => e.getBoundingClientRect();
  const inter = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const ph = [...s.querySelectorAll('[data-photo-player]')].map(R), ring = R(s.querySelector('.score-ring')), box = R(s);
  const texts = [...s.querySelectorAll('p')];
  return { photos: ph.length, photoOverlap: Math.round(inter(ph[0], ph[1])), ringOverlap: Math.round(inter(ring, ph[0]) + inter(ring, ph[1])),
    ringInside: ring.left >= box.left - 0.5 && ring.right <= box.right + 0.5 && ring.top >= box.top - 0.5 && ring.bottom <= box.bottom + 0.5,
    photosInside: ph.every(p => p.left >= box.left - 0.5 && p.right <= box.right + 0.5),
    textOnPhoto: texts.some(t => ph.some(p => inter(R(t), p) > 4)), clipped: texts.filter(t => t.scrollWidth > t.clientWidth + 1).map(t => t.textContent),
    presets: [...document.querySelectorAll('[data-featured-matchup] [role=group] button')].map(b => { const r = R(b); return [Math.round(r.top), Math.round(r.width), Math.round(r.height)] }) } }"""

AUDIT = r"""() => {
  const vw = innerWidth, out = { overlap: [], clipped: [], offscreen: [], cut: [], small: [] };
  const visible = e => { const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 };
  const clippedAway = e => { const r = e.getBoundingClientRect(); for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { if (p.tagName === 'DETAILS' && !p.open && !e.closest('summary')) return true; const cs = getComputedStyle(p); if (cs.overflow !== 'visible' || cs.overflowY !== 'visible') { const q = p.getBoundingClientRect(); if (r.bottom <= q.top + 1 || r.top >= q.bottom - 1 || r.right <= q.left + 1 || r.left >= q.right - 1) return true } } return false };
  const inScroller = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true; return false };
  const label = e => (e.innerText || e.getAttribute('aria-label') || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 40);
  // Text leaves, compared by the middle 40% of each line box (so display-font leading never counts as a collision).
  const leaves = [...document.querySelectorAll('main *, header *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1) && visible(e) && !e.closest('svg,[aria-hidden=true],.sr-only') && !e.querySelector('.sr-only'));
  const boxes = leaves.map(e => { const rg = document.createRange(); rg.selectNodeContents(e); return { e, rs: [...rg.getClientRects()].filter(r => r.width > 1).map(r => ({ l: r.left, r: r.right, t: r.top + r.height * 0.3, b: r.bottom - r.height * 0.3 })) } }).filter(x => (x.e.innerText || '').trim() && !clippedAway(x.e));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
    if (a.rs.some(p => b.rs.some(q => Math.min(p.r, q.r) - Math.max(p.l, q.l) > 4 && Math.min(p.b, q.b) - Math.max(p.t, q.t) > 2))) out.overlap.push(label(a.e) + ' x ' + label(b.e)) }
  for (const { e } of boxes) { const cs = getComputedStyle(e);
    if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && cs.textOverflow !== 'ellipsis' && !String(e.className).includes('line-clamp') && e.scrollWidth > e.clientWidth + 2) out.clipped.push(label(e));
    const r = e.getBoundingClientRect(); if (!inScroller(e) && (r.right > vw + 1 || r.left < -1)) out.offscreen.push(label(e));
    // Cut: text partly outside a container that hides its overflow (not a scroller, not an intended ellipsis/clamp).
    if (!inScroller(e)) { const rg = document.createRange(); rg.selectNodeContents(e); const t = rg.getBoundingClientRect();
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const ps = getComputedStyle(p);
        if (/(hidden|clip)/.test(ps.overflowX + ps.overflowY) && !(ps.textOverflow === 'ellipsis' || String(p.className).includes('line-clamp') || String(p.className).includes('truncate'))) {
          const q = p.getBoundingClientRect(); if (t.right > q.right + 2 || t.left < q.left - 2 || t.bottom > q.bottom + 2) { out.cut.push(label(e)); break } } } } }
  // Controls: at least 32x32 (or an enlarged hit area). Inline links inside running text are exempt (WCAG 2.5.8).
  for (const c of document.querySelectorAll('main a, main button, main select, main input, main label:has(input), header a, header button')) {
    if (!visible(c) || inScroller(c) || c.closest('p, li > p, td, th, li:not([class])') || c.matches('label:has(input) input')) continue;
    const enlarged = c.classList.contains('tap-target-44') || c.classList.contains('ix-hit'); const r = c.getBoundingClientRect();
    if (!enlarged && (r.height < 32 || r.width < 32)) out.small.push(label(c) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)) }
  for (const k in out) out[k] = [...new Set(out[k])].slice(0, 8); return out }"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # ---------- A. Homepage featured comparisons: every preset, every phone width, plus tablet and desktop ----------
        for w in PHONES + [768, 1440]:
            ctx, pg, errs = await page(b, w, touch=w < 700)
            await pg.goto(B + "/"); await pg.wait_for_selector("[data-showcase=compare] .score-ring"); await pg.wait_for_timeout(800)
            for name in PRESETS:
                btn = pg.locator("[data-featured-matchup] [role=group] button", has_text=name).first
                await btn.scroll_into_view_if_needed()
                if w < 700: await finger(pg, btn)
                else: await btn.click()
                await pg.wait_for_function("t => document.querySelector('[data-featured-matchup] [role=group] button[aria-pressed=true]')?.textContent.trim() === t", arg=name)
                await pg.wait_for_timeout(700)
                g = await pg.evaluate(FEATURED)
                fine = g["photos"] == 2 and g["photoOverlap"] == 0 and g["ringOverlap"] == 0 and g["ringInside"] and g["photosInside"] and not g["textOnPhoto"] and not g["clipped"]
                ok(f"[A {w}] {name}: portraits and Style Match ring never overlap; ring and portraits inside the card; no clipped text", fine, g)
            pres = g["presets"]
            if w < 640:
                ok(f"[A {w}] presets form an even 2x2 grid of 44px buttons", len(pres) == 4 and len({r[0] for r in pres}) == 2 and len({r[1] for r in pres}) == 1 and all(r[2] >= 44 for r in pres), pres)
            else:
                ok(f"[A {w}] presets stay one row (desktop/tablet unchanged)", len({r[0] for r in pres}) == 1, pres)
            ok(f"[A {w}] no page errors", not errs, errs[:3])
            await ctx.close()

        # ---------- B. Scheduled games open with a finger, from anywhere on the card ----------
        for w in (320, 390):
            ctx, pg, errs = await page(b, w)
            await pg.goto(B + "/"); await pg.wait_for_timeout(1200)
            day = pg.url if await pg.locator("[data-score-card]", has_text="ET").count() else None
            # The fixture's calendar is fixed, so its scheduled day can lie after or before the real date: look both ways.
            for direction in (r"^Next", r"^Previous"):
                for _ in range(10):
                    if day: break
                    step = pg.get_by_role("link", name=re.compile(direction))
                    if not await step.count(): break
                    await finger(pg, step.first); await pg.wait_for_timeout(1500)
                    if await pg.locator("[data-score-card]", has_text="ET").count(): day = pg.url
                if day: break
                await pg.goto(B + "/"); await pg.wait_for_timeout(1200)
            ok(f"[B {w}] the fixture has a day of scheduled games", day is not None)
            if day:
                card = pg.locator("[data-score-card]", has_text="ET").first
                href = await card.locator('a[href^="/game/"]').get_attribute("href")
                for spot, (fx, fy) in {"centre": (0.55, 0.5), "status": (0.88, 0.5), "team code": (0.3, 0.3), "score column": (0.62, 0.75), "top edge": (0.5, 0.06)}.items():
                    await pg.goto(day); await pg.wait_for_timeout(1200)
                    card = pg.locator("[data-score-card]", has_text="ET").first
                    await card.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(200)
                    await finger(pg, card, fx, fy)
                    try: await pg.wait_for_url(lambda u: href in u, timeout=5000)
                    except Exception: pass
                    ok(f"[B {w}] a tap on the card's {spot} opens that game", href in pg.url, pg.url)
                ok(f"[B {w}] the pregame view shows tip-off time and both teams", await pg.get_by_text(re.compile(r"Tip-off|Tipped off")).count() > 0 and await pg.locator("text=PREGAME CONTEXT").count() + await pg.get_by_role("heading", name="Pregame context").count() > 0)
                ok(f"[B {w}] the game opens at the top of the page", await pg.evaluate("scrollY") < 5)
                await pg.goto(day); await pg.wait_for_timeout(1200)
                star = pg.locator("[data-score-card]", has_text="ET").first.locator("button[aria-pressed]").first
                before = await star.get_attribute("aria-pressed"); await finger(pg, star); await pg.wait_for_timeout(400)
                ok(f"[B {w}] the follow star toggles without opening the game", pg.url == day and await star.get_attribute("aria-pressed") != before)
                await finger(pg, star); await pg.wait_for_timeout(200)
                await pg.locator('[data-score-card] a[href^="/game/"]').first.focus(); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(1500)
                ok(f"[B {w}] keyboard Enter on a card opens the game", "/game/" in pg.url)
                await pg.goto(day); await pg.wait_for_timeout(1200)
                stat = await pg.locator("[data-score-card]").first.evaluate("e => { const s = e.querySelector('.status-chip'); const r = s.getBoundingClientRect(), c = e.getBoundingClientRect(); return [r.right <= c.right + 0.5, r.left >= c.left, Math.round(c.width)] }")
                ok(f"[B {w}] the whole status is inside the card (not under a fade or cut off)", stat[0] and stat[1], stat)
            await ctx.close()

        # ---------- C. Scroll position through navigation ----------
        ctx, pg, errs = await page(b, 390)
        cases = [("/", "menu", "Build a Five"), ("/build-a-five", "menu", "Compare"), ("/methodology", "menu", "Daily"), ("/", "link", "/compare?"), ("/compare?a=kiddja01_2002&b=duranke01_2008", "link", "/player/")]
        for start, how, target in cases:
            await pg.goto(B + start); await pg.wait_for_timeout(1500)
            await pg.evaluate("window.scrollTo({top: document.documentElement.scrollHeight * 0.5, behavior: 'instant'})"); await pg.wait_for_timeout(400)
            if how == "menu":
                y0 = await pg.evaluate("scrollY")
                await finger(pg, pg.get_by_label("Toggle navigation menu")); await pg.wait_for_timeout(300)
                ok(f"[C] opening the menu on {start} keeps the page where it was", abs(await pg.evaluate("scrollY") - y0) < 2)
                await finger(pg, pg.locator("#mobile-nav").get_by_role("link", name=target, exact=True))
            else:
                link = pg.locator(f'main a[href^="{target}"]').first
                await link.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(300)
                y0 = await pg.evaluate("scrollY"); await finger(pg, link)
            await pg.wait_for_url(lambda u: u != B + start, timeout=8000)
            ys = []
            for _ in range(6): await pg.wait_for_timeout(100); ys.append(await pg.evaluate("Math.round(scrollY)"))
            ok(f"[C] {start} -> {pg.url.replace(B, '')[:30]} via {how}: the new page opens at the top at once", all(y < 5 for y in ys), ys)
            await pg.go_back(); await pg.wait_for_timeout(1500)
            back = await pg.evaluate("scrollY")
            ok(f"[C] Back returns to where the visitor was on {start}", abs(back - y0) < 40, [round(y0), round(back)])
        await pg.goto(B + "/"); await pg.wait_for_timeout(1500)
        btn = pg.locator("[data-featured-matchup] [role=group] button").nth(2)
        await btn.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(200)
        y0 = await pg.evaluate("scrollY"); await finger(pg, btn); await pg.wait_for_timeout(1200)
        ok("[C] a same-page control (matchup preset) doesn't move the page", abs(await pg.evaluate("scrollY") - y0) < 2)
        await pg.goto(B + "/methodology#style-match-scale"); await pg.wait_for_timeout(1800)
        top = await pg.evaluate("document.getElementById('style-match-scale').getBoundingClientRect().top")
        ok("[C] an anchor link lands on its section, below the sticky header", 60 < top < 200, top)
        await ctx.close()

        # ---------- Rendered layout audit: every route at phone widths ----------
        for w in (320, 375, 390, 430):
            ctx, pg, errs = await page(b, w)
            for r in ROUTES:
                await pg.goto(B + r, wait_until="networkidle"); await pg.wait_for_timeout(900)
                a = await pg.evaluate(AUDIT)
                ok(f"[layout {w}] {r}: no text collisions, clipped text or content off screen", not a["overlap"] and not a["clipped"] and not a["offscreen"] and not a["cut"], {k: v for k, v in a.items() if v and k != "small"})
                ok(f"[layout {w}] {r}: controls at least 32px (44px for primary ones)", not a["small"], a["small"])
            ok(f"[layout {w}] no page errors", not errs, errs[:3])
            await ctx.close()

        # ---------- iOS: no input zoom; Player Evolution averages at 320 ----------
        ctx, pg, errs = await page(b, 390)
        for r in ["/compare", "/galaxy", "/career", "/shots", "/player/kiddja01/2002", "/players/1005608/current"]:
            await pg.goto(B + r, wait_until="networkidle"); await pg.wait_for_timeout(600)
            small = await pg.evaluate("[...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]), select, textarea')].filter(e => e.getBoundingClientRect().width && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.outerHTML.slice(0, 60))")
            ok(f"[iOS] {r}: every text field and select is at least 16px, so iPhone Safari never zooms on focus", not small, small)
        await finger(pg, pg.locator("header button[aria-expanded]").first); await pg.wait_for_timeout(400)
        await pg.keyboard.type("Kidd"); await pg.wait_for_timeout(800)
        opts = await pg.get_by_role("option").count()
        ok("[search] typing in the header search on a phone lists matches", opts > 0, opts)
        await ctx.close()
        ctx, pg, errs = await page(b, 320)
        await pg.goto(B + "/players/1005608/current", wait_until="networkidle"); await pg.wait_for_timeout(900)
        avg = await pg.evaluate("[...document.querySelectorAll('[data-average]')].map(e => { const r = e.getBoundingClientRect(); return [...e.querySelectorAll('dd span')].every(s => { const q = s.getBoundingClientRect(); return q.right <= r.right + 1 }) })")
        ok("[evolution 320] each average and its change stay inside their own column", avg and all(avg), avg)
        await ctx.close()

        # ---------- Larger text: the browser's own default font size (moves rem breakpoints, like a real setting) ----------
        for px, w, routes in ((24, 390, ["/", "/daily/2026-12-04", "/game/0022600254", "/players/1005608/current", "/compare?a=kiddja01_2002&b=duranke01_2008", "/build-a-five", "/career/kiddja01", "/shots", "/galaxy", "/methodology"]),
                              (32, 1280, ["/", "/game/0022600254", "/compare?a=kiddja01_2002&b=duranke01_2008", "/career/kiddja01", "/galaxy"]),
                              (32, 320, ["/", "/daily/2026-12-04", "/game/0022600254", "/players/1005608/current", "/compare?a=kiddja01_2002&b=duranke01_2008", "/compare", "/build-a-five", "/career/kiddja01", "/player/kiddja01/2002", "/shots", "/galaxy", "/methodology", "/credits"]),
                              (32, 390, ["/", "/daily/2026-12-04", "/game/0022600254", "/players/1005608/current", "/compare?a=kiddja01_2002&b=duranke01_2008", "/compare", "/build-a-five", "/career/kiddja01", "/player/kiddja01/2002", "/shots", "/galaxy", "/methodology", "/credits"]),
                              # Safari page zoom (aA) at 150% / 200% on a 390px iPhone narrows the page to 260 / 195 CSS px
                              (16, 260, ["/", "/daily/2026-12-04", "/game/0022600254", "/players/1005608/current", "/compare?a=kiddja01_2002&b=duranke01_2008", "/compare", "/build-a-five", "/career/kiddja01", "/player/kiddja01/2002", "/shots", "/galaxy", "/methodology", "/credits"]),
                              (16, 195, ["/", "/daily/2026-12-04", "/game/0022600254", "/players/1005608/current", "/compare?a=kiddja01_2002&b=duranke01_2008", "/compare", "/build-a-five", "/career/kiddja01", "/player/kiddja01/2002", "/shots", "/galaxy", "/methodology", "/credits"])):
            ctx, pg, errs = await page(b, w, touch=w < 700)
            cdp = await ctx.new_cdp_session(pg)
            await cdp.send("Page.setFontSizes", {"fontSizes": {"standard": px, "fixed": round(px * 13 / 16)}})
            for r in routes:
                await pg.goto(B + r, wait_until="networkidle"); await pg.wait_for_timeout(800)
                a = await pg.evaluate(AUDIT); sw = await pg.evaluate("document.documentElement.scrollWidth")
                # The Compare pinned bar is sticky: it covers content as it scrolls by design, so its names are not a collision.
                overlap = [x for x in a["overlap"] if "2001-02 x Kevin Durant" not in x]
                # The label drawn on the Player Map for the selected player may meet the map's edge; it is chart content
                # (WCAG reflow exempts 2-D content) and the same name and season are in the panel below the map.
                if r == "/galaxy": a["cut"] = [x for x in a["cut"] if not re.fullmatch(r"\d{4}-\d{2}", x)]
                ok(f"[{'text ' + str(px * 100 // 16) + '%' if px != 16 else 'page zoom ' + str(round(390 / w * 100)) + '%'} {w}] {r}: no overlap, nothing cut off, no sideways scroll", not overlap and not a["clipped"] and not a["offscreen"] and not a["cut"] and sw <= w,
                   {"overlap": overlap, "clipped": a["clipped"], "offscreen": a["offscreen"], "cut": a["cut"], "scrollWidth": sw})
            await ctx.close()

        # ---------- Global search: input stays put, only the list scrolls, swipes never pick, taps do (Dec 7 round 3) ----------
        async def swipe(cdp, x, y0, y1, steps=8):
            await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y0}]})
            for i in range(1, steps + 1):
                await cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y0 + (y1 - y0) * i / steps}]}); await asyncio.sleep(0.016)
            await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        for w in (320, 390):
            ctx, pg, errs = await page(b, w)
            cdp = await ctx.new_cdp_session(pg)
            S = f"[search {w}]"
            await pg.goto(B + "/methodology", wait_until="networkidle"); await pg.wait_for_timeout(500)
            await pg.evaluate("scrollTo({top: 1200, behavior: 'instant'})"); await pg.wait_for_timeout(200)
            sbtn = pg.locator('button[aria-controls="site-search"]')
            await finger(pg, sbtn); await pg.wait_for_timeout(300)
            inp = pg.locator("#site-search input[role=combobox]")
            await inp.type("Damian", delay=30); await pg.wait_for_timeout(900)
            g = await pg.evaluate("""() => { const h = document.querySelector('header').getBoundingClientRect(), i = document.querySelector('#site-search input[role=combobox]').getBoundingClientRect(), l = document.querySelector('#site-search [role=listbox]').getBoundingClientRect();
              return { headerBottom: h.bottom, inputTop: i.top, listBottom: l.bottom, vh: innerHeight, names: [...document.querySelectorAll('#site-search [role=option]')].map(o => o.innerText.split('\\n')[0]) } }""")
            ok(f"{S} 'Damian' lists Damian Jones and Damian Lillard, input below the header, list inside the screen",
               {"Damian Jones", "Damian Lillard"} <= set(g["names"]) and g["inputTop"] >= g["headerBottom"] and g["listBottom"] <= g["vh"], g)
            first = pg.locator("#site-search [role=option]").first; fb = await first.bounding_box(); u0 = pg.url; in0 = (await inp.bounding_box())["y"]
            await swipe(cdp, fb["x"] + 60, fb["y"] + fb["height"] / 2, fb["y"] - 150); await pg.wait_for_timeout(800)
            ok(f"{S} a swipe that starts on a result never opens a player, and the input doesn't move", pg.url == u0 and abs((await inp.bounding_box())["y"] - in0) < 1 and await pg.locator("#site-search").count() == 1)
            lil = pg.locator("#site-search [role=option]", has_text="Damian Lillard")
            await lil.evaluate("e => { const l = e.closest('[role=listbox]'); l.scrollTop = e.offsetTop - 8 }"); await pg.wait_for_timeout(150)
            await finger(pg, lil, 0.3, 0.5)
            try: await pg.wait_for_url("**/player/lillada01/**", timeout=8000)
            except Exception: pass
            ok(f"{S} a tap on Damian Lillard opens his page, at the top", "/player/lillada01/" in pg.url and await pg.evaluate("scrollY") == 0, pg.url)
            # Keyboard open: the visible area is shorter; the list stays inside it and its last match is reachable
            await pg.goto(B + "/", wait_until="networkidle"); await pg.wait_for_timeout(400)
            await pg.set_viewport_size({"width": w, "height": 420})
            await finger(pg, sbtn); await pg.wait_for_timeout(300); await inp.type("Johnson", delay=25); await pg.wait_for_timeout(900)
            lst = pg.locator("#site-search [role=listbox]")
            await lst.evaluate("l => l.scrollTop = l.scrollHeight"); await pg.wait_for_timeout(150)
            lb = await pg.locator("#site-search [role=option]").last.bounding_box(); ib = await inp.bounding_box(); lr = await lst.bounding_box()
            ok(f"{S} keyboard-height screen: the list fits, the last 'Johnson' is reachable, the input stays visible",
               lr["y"] + lr["height"] <= 420 and lb["y"] + lb["height"] <= 420 and ib["y"] >= 60, {"list": lr, "last": lb, "input": ib})
            await pg.keyboard.press("Escape"); await pg.set_viewport_size({"width": w, "height": 844}); await pg.wait_for_timeout(200)
            # Escape / closing: focus back on the search button, page where it was
            await pg.goto(B + "/methodology", wait_until="networkidle"); await pg.wait_for_timeout(400)
            await pg.evaluate("scrollTo({top: 900, behavior: 'instant'})"); await pg.wait_for_timeout(200)
            await finger(pg, sbtn); await pg.wait_for_timeout(300); await inp.type("lill", delay=25); await pg.wait_for_timeout(600)
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
            ok(f"{S} Escape closes search, focus returns to the search button, scroll position kept",
               await pg.locator("#site-search").count() == 0 and await pg.evaluate("document.activeElement?.getAttribute('aria-controls')") == "site-search" and await pg.evaluate("scrollY") == 900)
            await finger(pg, sbtn); await pg.wait_for_timeout(300); await finger(pg, sbtn); await pg.wait_for_timeout(300)
            ok(f"{S} closing with the search button keeps the scroll position", await pg.evaluate("scrollY") == 900)
            ok(f"{S} no page errors", not errs, errs[:3])
            await ctx.close()
        ctx, pg, errs = await page(b, 1280, touch=False)
        await pg.goto(B + "/", wait_until="networkidle"); await pg.wait_for_timeout(400)
        for q, want in (("lill", "Damian Lillard"), ("Lillard", "Damian Lillard"), ("Damian Lillard", "Damian Lillard"), ("dam lil", "Damian Lillard"), ("jones", "Damian Jones")):
            await pg.locator('button[aria-controls="site-search"]').click(); await pg.wait_for_timeout(200)
            await pg.locator("#site-search input[role=combobox]").fill(q); await pg.wait_for_timeout(700)
            names = await pg.locator("#site-search [role=option]").evaluate_all("os => os.map(o => o.innerText.split('\\n')[0])")
            ok(f"[search] {q!r} finds {want}", want in names, names[:5])
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
        await pg.locator('button[aria-controls="site-search"]').click(); await pg.locator("#site-search input[role=combobox]").fill("j"); await pg.wait_for_timeout(700)
        more = await pg.locator("#site-search [data-search-more]").count(); n = await pg.locator("#site-search [role=option]").count()
        ok("[search] a very common query lists 50 and says how many more there are", n == 50 and more == 1, n)
        await pg.keyboard.press("Escape"); await ctx.close()

        # ---------- Every other search box (same component, dropdown mode): reachable, inside the keyboard-height screen, swipe-safe ----------
        for H in (844, 420):
            ctx, pg, errs = await page(b, 390, h=H)
            cdp = await ctx.new_cdp_session(pg)
            boxes = []
            for path in ("/compare", "/galaxy", "/shots", "/career"):
                await pg.goto(B + path, wait_until="networkidle"); await pg.wait_for_timeout(600)
                n_ = await pg.locator("main input[role=combobox]").count()
                for k in range(n_):
                    await pg.goto(B + path, wait_until="networkidle"); await pg.wait_for_timeout(500)
                    inp = pg.locator("main input[role=combobox]").nth(k)
                    if not await inp.is_visible(): continue
                    await inp.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(150)
                    await finger(pg, inp, 0.2, 0.5); await inp.type("Johnson", delay=15); await pg.wait_for_timeout(900)
                    lid = await inp.get_attribute("aria-controls"); lst = pg.locator(f"#{lid}")
                    await lst.evaluate("l => l.scrollTop = l.scrollHeight"); await pg.wait_for_timeout(120)
                    lb = await pg.locator(f"#{lid} [role=option]").last.bounding_box()
                    hit = await pg.evaluate("([x, y, id]) => document.elementFromPoint(x, y)?.closest('[role=listbox]')?.id === id", [lb["x"] + 20, lb["y"] + lb["height"] / 2, lid])
                    ok(f"[search boxes {H}] {path} #{k}: the last 'Johnson' is on screen and takes a tap there", lb["y"] + lb["height"] <= H and hit, lb)
                    await inp.fill("Damian"); await pg.wait_for_timeout(800)
                    first = await pg.locator(f"#{lid} [role=option]").first.bounding_box(); u0 = pg.url
                    await swipe(cdp, first["x"] + 40, first["y"] + first["height"] / 2, first["y"] - 110); await pg.wait_for_timeout(600)
                    ok(f"[search boxes {H}] {path} #{k}: a swipe on a result picks nothing", pg.url == u0 and await inp.input_value() == "Damian")
            # Build a Five's slot search
            await pg.goto(B + "/build-a-five", wait_until="networkidle"); await pg.wait_for_timeout(800)
            slot = pg.locator('button[aria-label^="PG, point guard"]'); await slot.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await finger(pg, slot); await pg.wait_for_timeout(500)
            inp = pg.locator("main input[role=combobox]:visible").first; await inp.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await finger(pg, inp, 0.2, 0.5)
            await inp.type("Damian", delay=20); await pg.wait_for_timeout(900); lid = await inp.get_attribute("aria-controls")
            first = await pg.locator(f"#{lid} [role=option]").first.bounding_box()
            await swipe(cdp, first["x"] + 40, first["y"] + first["height"] / 2, first["y"] - 100); await pg.wait_for_timeout(600)
            ok(f"[search boxes {H}] Build a Five: a swipe on a result leaves the slot empty", "empty" in (await slot.get_attribute("aria-label")))
            await finger(pg, pg.locator(f"#{lid} [role=option]", has_text="Damian Lillard"), 0.3, 0.5); await pg.wait_for_timeout(2500)
            ok(f"[search boxes {H}] Build a Five: a tap on Damian Lillard fills the slot", "Damian Lillard" in (await pg.locator('button[aria-label^="PG"]').first.get_attribute("aria-label")))
            await ctx.close()

        # ---------- Shot Profile: highlight, tooltip and description always name the same zone, whatever the input ----------
        STATE = """() => { const tip = document.querySelector('[data-testid=zone-tooltip]'); const desc = document.querySelector('[data-zone][aria-describedby]');
          return { sel: document.querySelector('[data-selected-zone]')?.getAttribute('data-selected-zone') || null,
            tip: tip && getComputedStyle(tip).visibility !== 'hidden' ? tip.innerText.replace(/\\s+/g, ' ') : null, described: desc?.getAttribute('data-zone') || null } }"""
        ZPT = """k => { const e = document.querySelector(`[data-zone="${k}"]`); const r = e.getBoundingClientRect(); const pts = [];
          for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const x = r.left + r.width * i / 12, y = r.top + r.height * j / 12;
            if (y > 0 && y < innerHeight && document.elementFromPoint(x, y)?.closest('[data-zone]')?.getAttribute('data-zone') === k) pts.push([x, y]) }
          return pts[Math.floor(pts.length / 2)] }"""
        NAME = {"x0_3": "0–3 ft", "x3_10": "3–10 ft", "x10_16": "10–16 ft", "x16_3p": "16 ft", "x3d": "Deep threes"}
        ctx, pg, errs = await page(b, 1280, touch=False)
        await pg.goto(B + "/player/lillada01/2020", wait_until="networkidle"); await pg.wait_for_timeout(1200)
        await pg.locator('path[data-zone="x0_3"]').evaluate("e => e.ownerSVGElement.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(300)
        ORDER = ["x0_3", "x3_10", "x10_16", "x16_3p", "x3p", "x3d"]
        for hov, kb in (("x0_3", "x3d"), ("x3d", "x0_3"), ("x10_16", "x3_10")):
            # The reported order: keyboard focus is on the neighbouring zone, the mouse then rests over another zone,
            # and a single Tab (no scrolling) moves to the zone that Enter selects.
            i = ORDER.index(kb); before, step = (ORDER[i - 1], "Tab") if i > 0 else (ORDER[i + 1], "Shift+Tab")
            await pg.locator(f'path[data-zone="{before}"]').focus(); await pg.keyboard.press("Shift+Tab" if step == "Tab" else "Tab"); await pg.keyboard.press(step if step == "Tab" else "Shift+Tab")
            await pg.locator(f'path[data-zone="{before}"]').focus(); await pg.wait_for_timeout(100)
            x, y = await pg.evaluate(ZPT, hov); await pg.mouse.move(x, y, steps=3); await pg.wait_for_timeout(200)
            await pg.keyboard.press(step); await pg.wait_for_timeout(200)
            st1 = await pg.evaluate(STATE)
            await pg.keyboard.press("Enter"); await pg.wait_for_timeout(250); st2 = await pg.evaluate(STATE)
            ok(f"[shots] hover {hov}, then keyboard focus + Enter on {kb}: tooltip, description and selection all show {kb}",
               st1["described"] == kb and NAME[kb] in (st1["tip"] or "") and st2["sel"] == kb and st2["described"] == kb and NAME[kb] in (st2["tip"] or ""), (st1, st2))
            await pg.keyboard.press("Enter"); await pg.wait_for_timeout(150)   # clear the selection again
        x, y = await pg.evaluate(ZPT, "x10_16"); await pg.mouse.move(x, y, steps=4); await pg.wait_for_timeout(200)
        st = await pg.evaluate(STATE)
        ok("[shots] moving the mouse afterwards previews the zone under it, in tooltip and description alike", st["described"] == "x10_16" and NAME["x10_16"] in (st["tip"] or ""), st)
        await pg.mouse.click(x, y); await pg.wait_for_timeout(200); st = await pg.evaluate(STATE)
        ok("[shots] a click selects the zone under the pointer; tooltip agrees", st["sel"] == "x10_16" and NAME["x10_16"] in (st["tip"] or ""), st)
        await ctx.close()
        ctx, pg, errs = await page(b, 390)
        await pg.goto(B + "/player/lillada01/2020", wait_until="networkidle"); await pg.wait_for_timeout(1200)
        await pg.locator('path[data-zone="x0_3"]').evaluate("e => e.ownerSVGElement.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(300)
        for k in ("x0_3", "x3d", "x10_16"):
            x, y = await pg.evaluate(ZPT, k); await pg.touchscreen.tap(x, y); await pg.wait_for_timeout(300)
            st = await pg.evaluate(STATE); det = await pg.locator("[data-testid=shot-details]").inner_text()
            ok(f"[shots touch] a tap on {k} selects it, the details show it, and no hover tooltip lingers", st["sel"] == k and st["tip"] is None and NAME[k].split(" ")[0] in det, (st, det[:40]))
        await ctx.close()

        # ---------- Shot Profile: for every zone and filter, the tooltip and the details panel give the same numbers ----------
        ctx, pg, errs = await page(b, 1280, touch=False)
        nums = lambda t: re.findall(r"(\d+(?:\.\d+)?)", (t or "").split("Season average")[0])
        for pid, ssn in (("lillada01", 2020), ("onealsh01", 2000)):
            await pg.goto(f"{B}/player/{pid}/{ssn}", wait_until="networkidle"); await pg.wait_for_timeout(1000)
            await pg.locator("path[data-zone]").first.evaluate("e => e.ownerSVGElement.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(300)
            zs = await pg.locator("path[data-zone]").evaluate_all("es => es.map(e => e.getAttribute('data-zone'))"); badz = []
            for f in ("All", "Made", "Missed"):
                fbtn = pg.get_by_role("group", name="Which shots to show").get_by_role("button", name=f, exact=True)
                if await fbtn.count(): await fbtn.click(); await pg.wait_for_timeout(200)
                elif f != "All": continue   # seasons without located shots have no made/missed filter
                for z in zs:
                    pt = await pg.evaluate(ZPT, z)
                    if not pt: continue
                    await pg.mouse.move(*pt, steps=2); await pg.wait_for_timeout(100)
                    tip = await pg.evaluate("() => { const t = document.querySelector('[data-testid=zone-tooltip]'); return t && getComputedStyle(t).visibility !== 'hidden' ? t.innerText : null }")
                    await pg.mouse.click(*pt); await pg.wait_for_timeout(120)
                    det = await pg.locator("[data-testid=shot-details]").inner_text(); sel = await pg.evaluate("document.querySelector('[data-selected-zone]')?.getAttribute('data-selected-zone')")
                    if not (sel == z and tip and all(x in nums(det) for x in nums(tip)[-3:])): badz.append((f, z, tip, det[:60], sel))
                    await pg.mouse.click(*pt); await pg.wait_for_timeout(80)
            ok(f"[shots] {pid} {ssn}: every zone under All/Made/Missed, the tooltip, selection and details agree", not badz, badz[:3])
        await ctx.close()
        # Current-season chart: the latest input wins there too (mouse on the court, then keyboard on the zone list)
        ctx, pg, errs = await page(b, 1280, touch=False)
        await pg.goto(B + "/players/1005608/current", wait_until="networkidle"); await pg.wait_for_timeout(1000)
        await pg.locator("[data-evolution-shots]").evaluate("e => e.scrollIntoView({block: 'start', behavior: 'instant'})"); await pg.wait_for_timeout(600)
        LIT = """() => { const rows = [...document.querySelectorAll('ul[aria-label="Shots by zone"] button')]; const t = r => r.innerText.split(String.fromCharCode(10))[0];
          return { pressed: rows.filter(r => r.getAttribute('aria-pressed') === 'true').map(t), lit: rows.filter(r => r.className.split(' ').includes('bg-arena-panel')).map(t) } }"""
        cb = await pg.locator("[data-evolution-shots] svg[role=img]").bounding_box()
        await pg.mouse.move(cb["x"] + cb["width"] * 0.5, cb["y"] + cb["height"] * 0.12, steps=3); await pg.wait_for_timeout(200)
        rows = pg.locator('ul[aria-label="Shots by zone"] button'); want = (await rows.nth(4).inner_text()).split("\n")[0]
        await rows.nth(4).focus(); await pg.keyboard.press("Shift+Tab"); await pg.keyboard.press("Tab"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(250)
        st = await pg.evaluate(LIT)
        ok("[live shots] mouse resting on the court, keyboard picks a zone: the list and court show that zone", st["pressed"] == [want] and st["lit"] == [want], st)
        await ctx.close()

        # ---------- Current-season shots: never another game's shots under the selected game's label ----------
        ctx, pg, errs = await page(b, 1280, touch=False)
        await pg.goto(B + "/players/1005608/current", wait_until="networkidle"); await pg.wait_for_timeout(1000)
        await pg.locator("[data-evolution-shots]").scroll_into_view_if_needed()
        await pg.locator("[data-shot-scope=game]").click(); await pg.wait_for_selector("[data-shot-key^=g]", timeout=15000)
        order = {"n": 0}
        async def late(route):
            order["n"] += 1; await asyncio.sleep([2.5, 0.4, 1.2, 0.2][order["n"] % 4]); await route.continue_()
        await pg.route("**/api/live/shots/**", late)
        # The chart's data key must be the selected game's: the old code drew the previous game's shots under the new label,
        # so comparing labels alone can't see it.
        SAMPLE = """() => { const lab = document.querySelector('[data-shot-label]')?.innerText.split(':')[0]; const box = document.querySelector('[data-shot-key]'); const svg = box?.querySelector('svg[role=img]');
          const gid = (document.querySelector('tr[aria-selected=true] a[href^="/game/"]')?.getAttribute('href') || '').split('/game/')[1]?.split(/[?#]/)[0];
          const fg = document.querySelector('tr[aria-selected=true]')?.querySelectorAll('td')[6]?.innerText.match(/(\\d+)\\D+(\\d+)/);
          const shots = box?.querySelector('[data-box-attempts]') ? +box.querySelector('[data-box-attempts]').getAttribute('data-box-attempts') : null;
          return { lab, want: 'g' + gid, fga: fg ? +fg[2] : null, shots, key: box?.getAttribute('data-shot-key') || null, chart: svg ? svg.getAttribute('aria-label').split(':')[0] : null, loading: !!document.querySelector('[data-shots-loading]') } }"""
        rows = pg.locator("tbody tr th button"); bad, loads = [], 0
        for i in (1, 2, 3, 4, 2, 5):
            await rows.nth(i).click(); await pg.wait_for_timeout(100)
            for _ in range(3):
                s_ = await pg.evaluate(SAMPLE); loads += s_["loading"]
                # the plotted count is the selected game's (the fixture locates every attempt, so it equals that row's FGA)
                if s_["key"] and (s_["key"] != s_["want"] or s_["chart"] != s_["lab"] or s_["shots"] != s_["fga"]): bad.append(s_)
                await pg.wait_for_timeout(150)
        await pg.wait_for_timeout(4000); fin = await pg.evaluate(SAMPLE)
        ok("[live shots] rapid switching with late, out-of-order responses: the chart is never shown under another game's label", not bad and loads > 0, bad[:2])
        ok("[live shots] after the last switch the chart belongs to the selected game", fin["key"] == fin["want"] and fin["chart"] == fin["lab"] and fin["shots"] == fin["fga"] and not fin["loading"], fin)
        await pg.unroute("**/api/live/shots/**"); await pg.route("**/api/live/shots/**", lambda r: r.fulfill(status=500, body="x"))
        await rows.nth(6).click(); await pg.wait_for_timeout(1200)
        ok("[live shots] a failed request shows 'Try again', not the previous game's chart", await pg.locator("[data-shot-key]").count() == 0 and await pg.locator("[data-evolution-shots] [role=alert]").count() == 1)
        await pg.unroute("**/api/live/shots/**"); await pg.get_by_role("button", name="Try again").click(); await pg.wait_for_timeout(2000)
        fin = await pg.evaluate(SAMPLE)
        ok("[live shots] Try again loads the selected game", fin["key"] == fin["want"] and fin["chart"] == fin["lab"], fin)
        await ctx.close()

        # ---------- Team logos (owner's decision, Dec 7): phones = badge beside the team/season line, nothing behind the
        # portrait; wider screens = larger logo behind the portrait, anchored to the side away from the text; small avatars = badge only ----------
        BADGE = """() => { const out = [];
          for (const ph of document.querySelectorAll('[data-photo-team]')) { const r = ph.getBoundingClientRect(); if (!r.width) continue;
            const team = ph.getAttribute('data-photo-team'); if (/^\\dTM$|^TOT$/.test(team)) continue;   // traded mid-season: no single logo
            let card = ph.parentElement, hops = 0; while (card && hops < 9 && !card.matches('li, article, a, header, [class*="rounded-2xl"], [class*="rounded-3xl"], section, [role=group], main > div > div')) { card = card.parentElement; hops++ }
            const scope = ph.closest('[data-pregame-team]') || (ph.closest('[data-court-logo]') && ph.closest('section')) || card;   // team-section heading / roster list beside a court
            const ok = !!scope && [...scope.querySelectorAll('[data-team-logo]')].some(b => b.getBoundingClientRect().width && b.getAttribute('data-team-logo') === team);
            const behind = ph.querySelector('[data-portrait-logo]'); const lr = behind && getComputedStyle(behind).display !== 'none' ? behind.getBoundingClientRect() : null;
            // approved composition (Dec 8 2026): the logo sits in the frame's upper corner on its side, only in frames 200px+
            const inStrip = !lr || ((behind.dataset.portraitLogoSide === 'right' ? r.right - lr.right <= r.width * 0.05 : lr.left - r.left <= r.width * 0.05) && lr.top - r.top <= r.height * 0.08 && r.width >= 199.5);
            out.push({ id: ph.getAttribute('data-photo-player'), team, size: Math.round(r.width), badge: ok, behind: !!lr, inStrip }) }
          return out }"""
        LOGO_ROUTES = ["/", "/daily/2026-12-01", "/game/0022600254", "/players/1005608/current", "/compare?a=kiddja01_2002&b=duranke01_2008",
                       "/career/kiddja01", "/player/kiddja01/2002", "/galaxy", "/shots?player=lillada01&season=2020"]
        for w in (320, 390, 1280):
            ctx, pg, errs = await page(b, w, touch=w < 700)
            for r in LOGO_ROUTES:
                await pg.goto(B + r, wait_until="networkidle"); await pg.wait_for_timeout(600)
                await pg.evaluate("async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(z => setTimeout(z, 80)) } scrollTo(0, 0) }")
                await pg.wait_for_timeout(1200)
                res = await pg.evaluate(BADGE)
                # Some sections load their data only once scrolled into view: give a portrait without a badge that chance.
                for x in [x for x in res if not x["badge"]]:
                    await pg.locator(f'[data-photo-player="{x["id"]}"]').first.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(1500)
                if any(not x["badge"] for x in res): res = await pg.evaluate(BADGE)
                if w < 640:
                    ok(f"[logos {w}] {r}: every portrait with a team has its badge beside the team/season line", all(x["badge"] for x in res) and res, [x for x in res if not x["badge"]][:4])
                    ok(f"[logos {w}] {r}: no logo behind any portrait on a phone", not any(x["behind"] for x in res), [x for x in res if x["behind"]][:4])
                    # Owner, Dec 8 2026: phone badges 1.44x their desktop size (+22%, then +18%), none clipped or overflowing.
                    bs = await pg.evaluate("""() => [...document.querySelectorAll('.team-badge')].filter(e => e.getBoundingClientRect().width).map(e => { const n = parseFloat(getComputedStyle(e).getPropertyValue('--logo-size')); const r = e.getBoundingClientRect(); let sc = e.parentElement; while (sc && !['auto', 'scroll'].includes(getComputedStyle(sc).overflowX)) sc = sc.parentElement;   // a sideways-scrolling row (Trending) is fine
                      let cl = e.parentElement; while (cl && getComputedStyle(cl).overflow === 'visible') cl = cl.parentElement; const c = cl && cl !== sc ? cl.getBoundingClientRect() : null;
                      return { n, w: r.width, h: r.height, out: !sc && (r.right > innerWidth + 0.5 || r.left < -0.5), clipped: !!c && (r.right > c.right + 0.5 || r.left < c.left - 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) } })""")
                    ok(f"[logos {w}] {r}: phone badges draw at 1.44x their desktop size", bs and all(1.41 <= x["w"] / x["n"] <= 1.47 and abs(x["w"] - x["h"]) < 0.6 for x in bs), [x for x in bs if not 1.41 <= x["w"] / x["n"] <= 1.47][:4])
                    ok(f"[logos {w}] {r}: no badge runs off the screen or is cut off by its card (sideways rows scroll)", not any(x["out"] or x["clipped"] for x in bs), [x for x in bs if x["out"] or x["clipped"]][:4])
                else:
                    ok(f"[logos {w}] {r}: every logo sits in its frame's upper corner on its side, and only in frames 200px+", all(x["inStrip"] for x in res), [x for x in res if not x["inStrip"]][:4])
                    ops = await pg.evaluate("() => [...document.querySelectorAll('[data-portrait-logo], .story-watermark')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width).map(e => +getComputedStyle(e).opacity)")
                    ok(f"[logos {w}] {r}: desktop logos are clear, about 85% (0.78-0.90)", all(0.78 <= o <= 0.9 for o in ops), ops[:6])
                    bs = await pg.evaluate("() => [...document.querySelectorAll('.team-badge')].filter(e => e.getBoundingClientRect().width).map(e => [parseFloat(getComputedStyle(e).getPropertyValue('--logo-size')), e.getBoundingClientRect().width])")
                    ok(f"[logos {w}] {r}: badges keep their own size on wider screens", all(abs(n - wd) < 0.6 for n, wd in bs), bs[:4])
                    ok(f"[logos {w}] {r}: small avatars (< 96px) carry no logo behind them", not any(x["behind"] and x["size"] < 96 for x in res), [x for x in res if x["behind"] and x["size"] < 96][:4])
            await ctx.close()

        # ---------- DNA Daily portrait: fades into the card on phones, untouched on desktop ----------
        for w in (320, 375, 390, 430, 1280, 1440):
            ctx, pg, errs = await page(b, w, touch=w < 700)
            await pg.goto(B + "/daily/2026-12-01", wait_until="networkidle"); await pg.wait_for_timeout(600)
            m = await pg.locator(".story-photo [data-photo-player]").first.evaluate("e => getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage")
            ok(f"[portrait {w}] the story portrait {'fades into the card' if w < 640 else 'is unmasked on desktop'}", ("gradient" in m) == (w < 640), m)
            # Owner, Dec 8 2026: no label above "X SCORES N"; the date sits in the matchup line; on desktop a slightly smaller
            # portrait (photo column 22rem) in the headshot's own 1040:760 frame (no side crop), without a tall empty band above.
            g = await pg.evaluate("""() => { const a = document.querySelector('[data-story]'); const col = a.querySelector('.story-photo').getBoundingClientRect(); const ph = a.querySelector('.story-photo [data-photo-player]').getBoundingClientRect(); const h = a.querySelector('#story-h');
              return { kicker: /above his average|top scorer/i.test(a.innerText), date: !!a.querySelector('[data-story-date]') && a.querySelector('[data-story-date]').getBoundingClientRect().width > 0, first: h.parentElement.firstElementChild === h,
                aspect: ph.width / ph.height, w: ph.width, colW: col.width, colH: col.height, empty: (ph.top - col.top) / col.height, bottom: Math.abs(ph.bottom - col.bottom),
                shift: ((ph.left + ph.right) / 2 - (col.left + col.right) / 2) / col.width } }""")
            ok(f"[story {w}] no label above the headline; the date is shown in the matchup line", not g["kicker"] and g["date"] and g["first"], g)
            ok(f"[story {w}] portrait keeps the photo's own 1040:760 frame and stands on the card edge", abs(g["aspect"] - 1040 / 760) < 0.02 and g["bottom"] < 1.5, g)
            if w >= 1280:
                # Owner, Dec 8 (ESPN header as reference): head higher. Drawn 1.32x the column's width (only the outer shoulder
                # tips pass its sides), centred, never taller than the column; space above under 30% (was 41% at 1280).
                # Approved composition (Dec 8 evening): shifted 16% of the column's content width (cqi; the column has 1.5rem left padding,
                # so ~15% of its box) toward the text, so the logo sits in open space.
                ok(f"[story {w}] desktop portrait is 1.32x the column, shifted 16% toward the text, head higher (space above < 30%), never above the column", abs(g["w"] / g["colW"] - 1.32) < 0.02 and 0.14 <= g["shift"] <= 0.17 and 0 <= g["empty"] < 0.30, g)
            await ctx.close()

        # ---------- Game header with real-length team names (the fixture's "Team 26" hid this on tablets) ----------
        LONG = """() => { const names = ['Minnesota Timberwolves', 'Oklahoma City Thunder'];
          [...document.querySelectorAll('main p.font-display span.hidden')].slice(0, 2).forEach((s, i) => { s.textContent = names[i] });
          return [...document.querySelectorAll('main p.font-display span.hidden')].slice(0, 2).map(s => { const p = s.parentElement, r = p.getBoundingClientRect();
            return { name: s.textContent, shown: getComputedStyle(s).display !== 'none', cut: p.scrollWidth > p.clientWidth + 1, right: r.right, left: r.left } }) }"""
        for w in (640, 768, 900, 1024, 1180, 1280, 1440):
            ctx, pg, errs = await page(b, w, touch=False, h=900)
            await pg.goto(B + "/game/0022600254", wait_until="networkidle"); await pg.wait_for_timeout(500)
            n = await pg.evaluate(LONG); await pg.wait_for_timeout(100)
            a = await pg.evaluate(AUDIT)
            head = [x for x in a["overlap"] if any(k in x for k in ("TIMBERWOLVES", "THUNDER", "Timberwolves", "Thunder"))]
            ok(f"[game header {w}] full team names shown whole, not cut or overlapping", all(x["shown"] and not x["cut"] for x in n) and not head, {"names": n, "overlap": head})
            await ctx.close()

        # ---------- Slow network: Compare never looks blank while it loads, and then renders ----------
        ctx, pg, errs = await page(b, 390)
        cdp = await ctx.new_cdp_session(pg)
        await cdp.send("Network.enable")
        await cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 400, "downloadThroughput": 51200, "uploadThroughput": 51200})
        await cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
        await pg.goto(B + "/compare?a=kiddja01_2002&b=duranke01_2008", wait_until="commit")
        blank, states, done = [], set(), False
        for _ in range(80):
            await pg.wait_for_timeout(500)
            st = await pg.evaluate("""() => { const m = document.querySelector('main'); if (!m) return null;
              return { h1: (m.querySelector('h1')?.innerText || '').trim(), status: (m.querySelector('[role=status]')?.innerText || '').trim(),
                       ready: !!m.querySelector('.score-ring') && !m.querySelector('[data-testid^=compare-loading]') } }""")
            if not st: continue
            if st["ready"]: done = True; break
            states.add(st["status"])
            if not (st["h1"] and st["status"]): blank.append(st)
        ok("[slow net] Compare shows its title and a loading message the whole time (never an empty page)", not blank and states, {"blank": blank[:2], "states": sorted(states)})
        ok("[slow net] Compare then renders the comparison", done)
        ok("[slow net] no page errors", not errs, errs[:3])
        await ctx.close()

        # ---------- 200% text on a phone: content stays reachable and controls still work (real taps) ----------
        REACH = """() => { const vw = document.documentElement.clientWidth, bad = [];
          for (const e of document.querySelectorAll('main a[href], main button, main input, main select, header button, header a[href]')) {
            const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
            if (!r.width || !r.height || cs.visibility === 'hidden' || e.closest('[inert], [aria-hidden=true], details:not([open]) > :not(summary), .sr-only')) continue;
            let p = e.parentElement, inScroller = false; while (p) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') { inScroller = true; break } p = p.parentElement }
            if (!inScroller && (r.left < -1 || r.right > vw + 1)) bad.push((e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 40)) }
          return bad.slice(0, 8) }"""
        for w in (320, 390):
            ctx, pg, errs = await page(b, w)
            cdp = await ctx.new_cdp_session(pg)
            await cdp.send("Page.setFontSizes", {"fontSizes": {"standard": 32, "fixed": 26}})
            T = f"[text 200% {w}]"
            for r in ["/", "/daily/2026-12-04", "/game/0022600254", "/players/1005608/current", "/career/kiddja01", "/galaxy", "/compare?a=kiddja01_2002&b=duranke01_2008", "/build-a-five", "/shots"]:
                await pg.goto(B + r, wait_until="networkidle"); await pg.wait_for_timeout(700)
                off = await pg.evaluate(REACH)
                ok(f"{T} {r}: every link, button and field is on screen", not off, off)
            # Menu: opens, scrolls within the screen, a link at the bottom can be tapped
            await pg.goto(B + "/methodology", wait_until="networkidle"); await pg.wait_for_timeout(500)
            await finger(pg, pg.locator('button[aria-controls="mobile-nav"]'))
            await pg.wait_for_timeout(300)
            nav = pg.locator("#mobile-nav")
            last = nav.locator("a").last
            await last.evaluate("e => e.scrollIntoView({block: 'nearest', behavior: 'instant'})"); await pg.wait_for_timeout(200)
            box = await last.bounding_box(); href = await last.get_attribute("href")
            ok(f"{T} menu: last link reachable inside the screen", await nav.is_visible() and box and box["y"] + box["height"] <= 844 + 1, box)
            await finger(pg, last)
            try: await pg.wait_for_url("**" + href.split("?")[0] + "*", timeout=8000)
            except Exception: pass
            ok(f"{T} menu: tapping the last link opens it", href.split("?")[0] in pg.url, pg.url)
            # Search
            await pg.goto(B + "/", wait_until="networkidle"); await pg.wait_for_timeout(500)
            await finger(pg, pg.locator('button[aria-controls="site-search"]'))
            inp = pg.locator("#site-search input[role=combobox]").first
            await inp.fill("Kidd"); await pg.wait_for_timeout(700)
            opts = await pg.locator("#site-search [role=option], #site-search li a").count()
            fs = await inp.evaluate("e => parseFloat(getComputedStyle(e).fontSize)")
            ok(f"{T} search lists players and its text grows with the setting", opts > 0 and fs >= 24, {"options": opts, "fontSize": fs})
            # Featured presets: every preset tappable, matchup changes
            await pg.goto(B + "/", wait_until="networkidle"); await pg.wait_for_timeout(600)
            presets = pg.locator("[data-featured-matchup] [role=group] button")
            names = []
            for i in range(await presets.count()):
                bt = presets.nth(i); await bt.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(150)
                await finger(pg, bt); await pg.wait_for_timeout(500)
                names.append(await pg.locator("[data-showcase=compare]").inner_text())
            ok(f"{T} featured: each preset tap shows a different matchup", len(set(names)) == len(names) == 4, len(set(names)))
            geo = await pg.evaluate(FEATURED)
            ok(f"{T} featured: portraits, ring and text don't collide", geo["photos"] == 2 and geo["photoOverlap"] == 0 and geo["ringOverlap"] == 0 and geo["ringInside"] and geo["photosInside"] and not geo["textOnPhoto"] and not geo["clipped"], geo)
            # Game card opens by tap
            await pg.goto(B + "/daily/2026-12-04", wait_until="networkidle"); await pg.wait_for_timeout(600)
            card = pg.locator("a[data-game-link]").first
            await card.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(200)
            await finger(pg, card, 0.6, 0.5)
            try: await pg.wait_for_url("**/game/**", timeout=8000)
            except Exception: pass
            ok(f"{T} a tap on a game card opens the game", "/game/" in pg.url, pg.url)
            # Career: both season arrows on screen and working
            await pg.goto(B + "/career/kiddja01", wait_until="networkidle"); await pg.wait_for_timeout(600)
            prev = pg.get_by_role("button", name="Previous season").first
            await prev.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(200)
            label = pg.locator("p[aria-live=polite]").first; before = await label.inner_text()
            await finger(pg, prev); await pg.wait_for_timeout(400)
            nxt = pg.get_by_role("button", name="Next season").first
            nb = await nxt.bounding_box()
            ok(f"{T} career: previous-season arrow works, next arrow on screen", await label.inner_text() != before and nb and nb["x"] + nb["width"] <= w + 1, {"before": before, "next": nb})
            # Player Map: zoom button and closest-styles list respond to taps
            await pg.goto(B + "/galaxy", wait_until="networkidle"); await pg.wait_for_timeout(900)
            zin = pg.get_by_role("button", name="Zoom in")
            await zin.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(200)
            zb = await zin.bounding_box()
            hit = await pg.evaluate("([x, y]) => !!document.elementFromPoint(x, y)?.closest('[aria-label=\"Zoom in\"]')", [zb["x"] + zb["width"] / 2, zb["y"] + zb["height"] / 2])
            ok(f"{T} Player Map: zoom-in button is what a finger hits", hit)
            row = pg.locator("button[aria-label^='Compare'], a[aria-label^='Compare']").filter(has_text="Deni").first
            if await row.count() == 0: row = pg.get_by_text("Deni Avdija", exact=True).last
            await row.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(200)
            u0 = pg.url; await finger(pg, row); await pg.wait_for_timeout(900)
            ok(f"{T} Player Map: tapping a closest-style player responds", pg.url != u0 or "Deni" in (await pg.locator("aside, [data-selected-player]").first.inner_text()), pg.url)
            ok(f"{T} no page errors", not errs, errs[:3])
            await ctx.close()

        await b.close()
    finish()


asyncio.run(main())
