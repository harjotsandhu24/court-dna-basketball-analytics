"""Browser QA for the final refinements and Shot Profiles.
Usage: QA_BASE=http://localhost:3100 [QA_BASE_OFF=http://localhost:3101] python3 docs/qa/final_qa.py

Covers: scoreboard previous/next buttons (real scrolling, disabled ends, card opens Game DNA), the pregame-average
label above its line, clickable Standout rows with "Played like" (desktop column, phone line, Game DNA opens on that
player), team-color comparison charts (readable, distinct, names and bars agree), shared portrait frames and cut-out
photo sets, collision-free map labels, the plain Career note and clickable season bars, lineup team logos, the Player
Map example (not written into the link; a deep link wins), the Compare picking areas and example, Shot Profiles
(nav, homepage showcase, search, seasons, make/miss filter, unknown player, failed shot file, phone), and no
horizontal overflow at six widths."""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from qa_common import B, ok, finish, settle, PHOTO_PNG

OFF = os.environ.get("QA_BASE_OFF")
HOSTS = ["**/cdn.nba.com/headshots/**", "**/a.espncdn.com/**", "**/www.basketball-reference.com/**", "**/upload.wikimedia.org/**"]
LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>'

async def page(b, w=1440, reduced=False, touch=False):
    ctx = await b.new_context(viewport={"width": w, "height": 900}, reduced_motion="reduce" if reduced else "no-preference", has_touch=touch, is_mobile=touch)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    for h in HOSTS: await pg.route(h, lambda r: r.fulfill(status=200, content_type="image/png", body=PHOTO_PNG))
    await pg.route("**/cdn.nba.com/logos/**", lambda r: r.fulfill(status=200, content_type="image/svg+xml", body=LOGO))
    return ctx, pg, errs

async def scroll_all(pg):
    h = await pg.evaluate("document.body.scrollHeight")
    for y in range(0, h + 600, 500): await pg.evaluate(f"window.scrollTo(0,{y})"); await pg.wait_for_timeout(90)
    await settle(pg)

def lum(hexs):
    r, g, b = (int(hexs[i:i + 2], 16) / 255 for i in (1, 3, 5))
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)

def contrast(h, bg="#1c2130"):
    a, b = lum(h), lum(bg)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # ---------- Daily: scoreboard, chart label, standouts ----------
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await settle(pg)
        strip = pg.locator("[data-game-strip] ul")
        prev, nxt = pg.locator("[data-strip=prev]"), pg.locator("[data-strip=next]")
        await nxt.wait_for(timeout=10000)  # the buttons appear once the strip has measured its overflow after hydration
        ok("scoreboard shows previous and next buttons", await prev.count() == 1 and await nxt.count() == 1)
        ok("at the start, 'Earlier games' is disabled and 'More games' is enabled", await prev.is_disabled() and not await nxt.is_disabled())
        x0 = await strip.evaluate("e => e.scrollLeft")
        await nxt.click(); await pg.wait_for_timeout(700)
        x1 = await strip.evaluate("e => e.scrollLeft")
        ok("'More games' really scrolls the strip", x1 > x0 + 100, (x0, x1))
        ok("after scrolling, 'Earlier games' is enabled", not await prev.is_disabled())
        for _ in range(12):
            if await nxt.is_disabled(): break
            await nxt.click(); await pg.wait_for_timeout(500)
        ok("at the end, 'More games' is disabled", await nxt.is_disabled())
        bg0 = await nxt.evaluate("e => getComputedStyle(e).color")
        await prev.hover(); await pg.wait_for_timeout(250)
        ok("an arrow turns white on hover", await prev.evaluate("e => getComputedStyle(e).color") == "rgb(255, 255, 255)", bg0)
        card = pg.locator("[data-score-card]").first
        await card.scroll_into_view_if_needed()
        href = await card.locator("a[data-game-link]").get_attribute("href")
        ok("each game card opens that game's Game DNA", bool(re.match(r"^/game/\d+$", href or "")), href)

        chip = pg.locator("[data-avg-chip]")
        if await chip.count():
            box = await chip.bounding_box()
            line_y = await pg.evaluate("""() => { const l=[...document.querySelectorAll('svg line')].find(l=>l.getAttribute('stroke-dasharray')==='5 4'); return l.getBoundingClientRect().top + window.scrollY; }""")
            top = box["y"] + await pg.evaluate("window.scrollY")
            ok("the pregame-average label sits fully above its dashed line", top + box["height"] <= line_y + 0.5, (top + box["height"], line_y))
            order = await pg.evaluate("() => { const c=document.querySelector('[data-avg-chip]'); const paths=[...c.ownerSVGElement.querySelectorAll('path[stroke]')]; return paths.every(p => (p.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)); }")
            ok("the label chip is drawn above the season's line (nothing runs through the text)", order)

        await scroll_all(pg)
        feat = await pg.locator("[data-story-hit]").get_attribute("href")
        fg, fp = re.search(r"/game/(\d+)\?player=(\d+)", feat).groups()
        row_links = await pg.locator("[data-standout-row] a.ix-hit").evaluate_all("els => els.map(e => e.getAttribute('href'))")
        # Featured players stay eligible for Standouts (owner, Dec 14 [119]); the list ranks up to ten (five shown) [124].
        ok("Standout performances fills from the day's ranking (up to ten rows)", 1 <= len(row_links) <= 10, len(row_links))
        # The same rule on an earlier date (a different featured player).
        prev_day = await pg.locator('a[href^="/daily/"][aria-label^="Previous"]').first.get_attribute("href") if await pg.locator('a[href^="/daily/"][aria-label^="Previous"]').count() else None
        if prev_day:
            pg2 = await ctx.new_page()
            for h in HOSTS: await pg2.route(h, lambda r: r.fulfill(status=200, content_type="image/png", body=PHOTO_PNG))
            await pg2.goto(B + prev_day); await settle(pg2)
            if await pg2.locator("[data-story-hit]").count():
                f2 = re.search(r"/game/(\d+)\?player=(\d+)", await pg2.locator("[data-story-hit]").get_attribute("href")).groups()
                l2 = await pg2.locator("[data-standout-row] a.ix-hit").evaluate_all("els => els.map(e => e.getAttribute('href'))")
                ok(f"{prev_day}: its standouts list ranks up to ten rows", 1 <= len(l2) <= 10, (f2, l2))
            await pg2.close()
        rows = pg.locator("[data-standout-row]")
        n = await rows.count()
        ok("Standout performances lists rows", n >= 3, n)
        ok("eligible standouts show a 'Played like' season with a photo", await pg.locator("[data-standout-match]").count() >= 1)
        # Phase 3 Task 1: every row says why it stands out, with numbers that match its own box-score cells, and the
        # Played-like percentile is labelled as match strength (similarity), never as a bare performance percentile.
        rr = await rows.evaluate_all("""els => els.map(r => ({reason: r.querySelector('[data-standout-reason]')?.innerText || '',
            pts: r.children[3].innerText, reb: r.children[4].innerText, ast: r.children[5].innerText,
            pct: [...r.querySelectorAll('[data-standout-pct]')].map(e => e.innerText)}))""")
        ok("every standout row has a one-line reason", all(x["reason"] for x in rr), rr)
        spill = await rows.evaluate_all("els => els.flatMap(r => [...r.children].filter(c => getComputedStyle(c).display !== 'none' && c.scrollWidth > c.clientWidth + 1).map(c => c.innerText.slice(0, 60)))")
        ok("no standout cell spills into the next column (e.g. 'Too small a sample' over Game)", not spill, spill)
        ok("each reason ends with this season's count of games that reached those numbers", all(re.search(r"\d[\d,]* of [\d,]+ player games this season reached", x["reason"]) for x in rr), [x["reason"] for x in rr])
        def agrees(x):
            for v, word in ((x["pts"], "point"), (x["reb"], "rebound"), (x["ast"], "assist")):
                m = re.search(r"(\d+) " + word, x["reason"])
                if m and m.group(1) != v.strip(): return False
            return True
        ok("each reason's numbers match the row's PTS/REB/AST cells", all(agrees(x) for x in rr), rr)
        # Final consistency pass (Dec 14): one line, the match classification then its percentile, never a bare percentile.
        ok("every Played-like percentile carries its match classification", all(all(re.search(r"^(?:Closest historical season · )?(?:Very close|Close|Fair|Looser|Not a close) match(?:, | · )\\d+(?:st|nd|rd|th) percentile$", t.strip(" ·")) for t in x["pct"]) for x in rr), [x["pct"] for x in rr])
        ov = await rows.evaluate_all("""els => els.map(r => { const td = r.children[1], g = r.children[2]; if (getComputedStyle(td).display === 'none') return true;
            const right = Math.max(...[...td.querySelectorAll('span')].map(e => e.getBoundingClientRect().right)); return right <= g.getBoundingClientRect().left + 1; })""")
        ok("the Played-like text stays inside its column (the longer match-strength label wraps)", all(ov), ov)
        final_cards = await pg.locator("[data-standouts-incomplete]").count()
        ok("an incomplete night says so; a complete one doesn't", final_cards in (0, 1))
        sh = await pg.locator("#standouts-h").inner_text()
        ok("provisional nights are titled 'Standouts so far', complete ones 'Standout performances' (Dec 14)", ("so far" in sh.lower()) == (final_cards == 1), sh)
        row = rows.nth(1)
        await row.scroll_into_view_if_needed(); await pg.mouse.move(0, 0); await pg.wait_for_timeout(200)
        b0 = await row.evaluate("e => getComputedStyle(e).backgroundColor")
        box = await row.bounding_box()
        await pg.mouse.move(box["x"] + box["width"] * 0.6, box["y"] + box["height"] / 2); await pg.wait_for_timeout(250)
        ok("a standout row lightens on hover", await row.evaluate("e => getComputedStyle(e).backgroundColor") != b0)
        ok("a standout row shows a pointer", await row.evaluate("e => getComputedStyle(e).cursor") == "pointer")
        target = await row.locator("a.ix-hit").get_attribute("href")
        pid = re.search(r"player=(\d+)", target or "")
        await pg.mouse.click(box["x"] + box["width"] * 0.6, box["y"] + box["height"] / 2)
        await pg.wait_for_url(re.compile(r"/game/\d+\?player=\d+"), timeout=15000)
        ok("clicking anywhere on the row opens that player's game in Game DNA", pid is not None and f"player={pid.group(1)}" in pg.url, pg.url)
        await pg.locator("#played-like").wait_for(timeout=15000); await settle(pg)
        sel = await pg.locator('[role=group][aria-label=Player] button[aria-pressed=true]').count()
        # Owner, Dec 11: the selector showed Kelly Oubre Jr. as "Jr.". A button never starts with a suffix.
        btns = await pg.locator('[role=group][aria-label=Player] button').all_inner_texts()
        ok("Game DNA player selector shows surnames, never a bare suffix (Jr., Sr., III)", not any(re.match(r"^(jr|sr|ii|iii|iv|v)\.?\b", t.strip(), re.I) for t in btns), btns)
        miss = await pg.locator("[data-match-missing]").count()
        ok("Game DNA opens on that player's match, or says why there is none", sel == 1 or miss == 1 or await pg.locator("[data-match-name]").count() >= 1)
        ok("no page errors (Daily, Game DNA)", not errs, errs[:2])
        await ctx.close()

        ctx, pg, errs = await page(b, w=390, touch=True)
        await pg.goto(B + "/"); await scroll_all(pg)
        # Phone layout (owner's iPhone review, Dec 11): the table is replaced by one stacked entry per player.
        ok("phone: the standouts table is hidden; stacked entries show instead", await pg.locator("[data-standouts]").is_hidden() and await pg.locator("[data-standout-card]").count() >= 1)
        ok("phone: standouts fit without sideways scrolling", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        cards = await pg.locator("[data-standout-card]").evaluate_all("""els => els.map(c => ({stat: c.querySelector('[data-standout-statline]')?.innerText.replace(/\\s+/g, ' ') || '',
            rare: c.querySelector('[data-standout-rarity]')?.innerText || '', reason: c.querySelector('[data-standout-reason]') ? 'present' : '',
            clip: [...c.querySelectorAll('p, a')].some(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis'),
            pct: [...c.querySelectorAll('[data-standout-pct]')].map(e => e.innerText)}))""")
        ok("phone: every entry has one stat line and one short rarity line, without the long reason sentence", all(re.match(r"^\d+ PTS · \d+ REB · \d+ AST( · \d+ (STL|BLK))*$", x["stat"]) and re.match(r"^(Only [\d,]+ matching player-games|The only matching player-game) this season$", x["rare"]) and not x["reason"] for x in cards), cards)
        ok("phone: nothing in an entry is clipped", not any(x["clip"] for x in cards), cards)
        pl = await pg.locator("[data-standout-card]").evaluate_all("els => els.map(c => { const m = c.querySelector('[data-standout-match-card]'); return m ? (m.dataset.standoutWeak ? 'weak:' : 'match:') + m.innerText : (c.querySelector('[data-standout-match-none]')?.innerText || '') })")
        ok("phone: every entry shows Played like: the match, the nearest season marked not close, or the honest reason there is none", all(x.startswith("match:Played like ") or (x.startswith("weak:Closest historical season: ") and "Not a close match" in x) or re.match(r"^Played like: (No past season close enough|Too small a sample \(needs 20 min, 8 shots\)|Not available yet)$", x) for x in pl), pl)
        ok("phone: a nearest season that isn't close never carries a strength word", all(not re.search(r"(Very close|\bClose|Fair|Looser) match", x) for x in pl if x.startswith("weak:")), pl)
        ok("phone: Played-like percentiles carry their match classification", all(all(re.search(r"^(?:Closest historical season · )?(?:Very close|Close|Fair|Looser|Not a close) match(?:, | · )\\d+(?:st|nd|rd|th) percentile$", t.strip(" ·")) for t in x["pct"]) for x in cards), cards)
        await ctx.close()

        # ---------- Homepage showcases ----------
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await scroll_all(pg)
        srcs = await pg.evaluate("Object.fromEntries([...document.querySelectorAll('[data-showcase=compare] [data-photo-player], [data-showcase=lineup] [data-photo-player]')].map(e=>[e.dataset.photoPlayer, e.dataset.photoSource]))")
        # Consistency rule (Dec 3 2026, evening): every homepage matchup and lineup portrait is a studio cut-out.
        ok("homepage matchup and lineup photos: one portrait style, studio cut-outs (no game photos, no white rectangles)", srcs and all(v in ("nba", "espn") for v in srcs.values()), srcs)
        for tag in ["2008-09", "Scorers", "Twin Towers", "Point guards"]:
            await pg.get_by_role("button", name=tag).click(); await pg.wait_for_timeout(1200)
            m = pg.locator("[data-series-a]").first
            a, bb = await m.get_attribute("data-series-a"), await m.get_attribute("data-series-b")
            ok(f"[{tag}] both chart colors read on the page (4.5:1) and differ", contrast(a) >= 4.5 and contrast(bb) >= 4.5 and a != bb, (a, bb))
            name = await pg.locator("[data-showcase=compare] .masthead").first.evaluate("e => getComputedStyle(e).color")
            bar = await pg.locator("[data-featured-matchup] .bg-\\[var\\(--series-a\\)\\]").first.evaluate("e => getComputedStyle(e).backgroundColor")
            ok(f"[{tag}] player A's name and bars share his team color", name == bar, (name, bar))
        boxes = await pg.evaluate("[...document.querySelectorAll('[data-map-label]')].map(t=>{const r=t.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})")
        clash = any(not (a[2] <= c[0] or c[2] <= a[0] or a[3] <= c[1] or c[3] <= a[1]) for i, a in enumerate(boxes) for c in boxes[i + 1:])
        ok("map preview labels don't overlap each other", len(boxes) >= 2 and not clash, boxes)
        note = await pg.locator("[data-showcase=career] [data-career-note]").inner_text()
        ok("Career preview speaks plainly (no percentiles)", "percentile" not in note and len(note) > 20, note)
        ok("Career preview heading is about his scoring, season by season", "season by season" in (await pg.locator("#career-show-h").inner_text()).lower())
        bar = pg.locator("[data-career-bar='2006']")
        await bar.hover(); await pg.wait_for_timeout(200)
        ok("hovering a season bar names that season", "2005-06" in await pg.locator("[data-showcase=career] [aria-live]").inner_text())
        await bar.click(); await pg.wait_for_url(re.compile(r"/career/nowitdi01\?season=2006"), timeout=15000)
        ok("clicking a season bar opens that exact season", "season=2006" in pg.url)
        await pg.go_back(); await scroll_all(pg)
        ok("lineup court cards carry the season's team identity", await pg.locator("[data-showcase=lineup] [data-court-logo]").count() == 5)
        # Owner's decision, Dec 8 2026: on wider screens a larger, recognizable logo sits behind the portrait, anchored to the
        # side away from the text so it shows around the head and shoulders; phones show a badge instead (mobile_qa [logos *]).
        logos = await pg.evaluate("""[...document.querySelectorAll('[data-portrait-logo]')].filter(l => getComputedStyle(l).display !== 'none' && l.getBoundingClientRect().width).map(l => { const f = l.closest('[data-photo-player]').getBoundingClientRect(); const r = l.getBoundingClientRect(); const right = l.dataset.portraitLogoSide === 'right';
          return { team: l.dataset.portraitLogoTeam, share: r.width / f.width, opacity: +getComputedStyle(l).opacity, beside: right ? f.right - r.right <= f.width * 0.05 : r.left - f.left <= f.width * 0.05, low: (r.bottom - f.top) / f.height } })""")
        # Approved composition (Dec 8 2026): large and clear (about half the frame, ~85%), upper corner on its side.
        good = lambda x: 0.4 <= x["share"] <= 0.55 and 0.75 <= x["opacity"] <= 0.92 and x["beside"] and x["low"] <= 0.75
        ok("every visible portrait logo is large and clear, in the frame's upper corner on its side, above the waist", logos and all(good(x) for x in logos), [x for x in logos if not good(x)][:4])
        lineup_marks = await pg.evaluate("Object.fromEntries([...document.querySelectorAll('[data-showcase=lineup] [data-court-logo]')].map(e => [e.dataset.courtLogo, (e.querySelector('[data-portrait-logo]') || {dataset: {}}).dataset.portraitLogoSrc || null]))")
        ok("homepage five: real logos for Bulls, Lakers, Thunder, Timberwolves", all(lineup_marks.get(t) and i in (lineup_marks.get(t) or "") for t, i in [("CHI", "1610612741"), ("LAL", "1610612747"), ("OKC", "1610612760"), ("MIN", "1610612750")]), lineup_marks)
        shot = pg.locator("[data-showcase=shots]")
        ok("Shot Profiles has a homepage showcase with the real court", await shot.locator("[data-shot-preview] path[data-kind=made]").count() == 1)
        ok("the showcase opens Lillard's 2019-20 shot profile", await shot.locator('a[href="/shots?player=lillada01&season=2020"]').count() == 1)
        ok("no page errors (homepage)", not errs, errs[:2])
        await ctx.close()

        # ---------- Compare ----------
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/compare"); await settle(pg)
        ok("Compare opens with two picking areas", await pg.locator("[data-compare-pickers] [data-testid^=compare-slot]").count() == 2)
        ok("Compare shows a labelled real example matchup", await pg.locator("[data-compare-example] [data-showcase=compare]").count() == 1)
        ok("the first search box has focus", await pg.evaluate("document.activeElement?.getAttribute('placeholder')") == "Search for the first player…")
        await pg.goto(B + "/compare?a=paulch01_2008&b=kiddja01_2002"); await settle(pg); await pg.wait_for_timeout(1000)
        fits = await pg.locator("[data-compare-side] [data-photo-fit]").evaluate_all("els => els.map(e => e.dataset.photoFit)")
        masked = await pg.locator("[data-compare-side] [data-photo-masked]").count()
        # Consistency rule (Dec 3 2026, evening): both sides are studio cut-outs, drawn the same way (no framed cards).
        ok("both hero portraits share one style: studio cut-outs, no portrait boxes", fits == ["fill", "fill"] and masked == 0 and await pg.locator("[data-compare-side] [data-photo-positioned]").count() == 0, (fits, masked))
        ok("a shared comparison link still opens the comparison", await pg.get_by_role("button", name="Swap sides").count() == 1)
        ok("each court links to that player's full shot profile", await pg.locator('a[href="/shots?player=paulch01&season=2008"]').count() >= 1)
        await pg.goto(B + "/compare?a=mariosh01_2005&b=jamisan01_2005"); await settle(pg); await pg.wait_for_timeout(1000)
        fits = await pg.locator("[data-compare-side] [data-photo-fit]").evaluate_all("els => els.map(e => e.dataset.photoFit)")
        masked = await pg.locator("[data-compare-side] [data-photo-masked]").count()
        ok("older full-bleed photos are drawn as masked cut-outs like the NBA headshots (no portrait boxes)", fits == ["fill", "fill"] and masked == 2, (fits, masked))
        await ctx.close()

        # ---------- Player Map ----------
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/galaxy"); await pg.locator("[data-testid=map-selected]").wait_for(timeout=20000)
        ok("Player Map opens with a real example in the panel", await pg.locator("[data-testid=map-example]").count() == 1)
        ok("the example is not written into the link", "player=" not in pg.url, pg.url)
        await pg.goto(B + "/galaxy?season=2016&player=curryst01"); await pg.locator("[data-testid=map-selected]").wait_for(timeout=20000)
        ok("a deep link wins over the example", await pg.locator("[data-testid=map-example]").count() == 0 and "Stephen Curry" in (await pg.locator("[data-testid=map-selected]").text_content() or ""))
        await ctx.close()

        # ---------- Shot Profiles ----------
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await settle(pg)
        await pg.locator("nav[aria-label=Primary]").get_by_role("link", name="Shot Profiles").click()
        await pg.wait_for_url(re.compile(r"/shots$"), timeout=15000); await settle(pg)
        ok("Shot Profiles is in the main navigation", True)
        await pg.locator("[data-testid=shot-dots]").wait_for(timeout=20000)
        ok("the page opens on a labelled example with every shot drawn", await pg.locator("[data-shots-example]").count() == 1 and await pg.locator("[data-testid=shot-dots] path").count() >= 2)
        all_n = await pg.locator("[data-testid=shot-dots] path[data-kind=missed]").count()
        await pg.get_by_role("button", name="Made", exact=True).click(); await pg.wait_for_timeout(300)
        ok("'Made' hides the misses", await pg.locator("[data-testid=shot-dots] path[data-kind=missed]").count() == 0 and all_n >= 1)
        await pg.get_by_role("button", name="All", exact=True).click()
        await pg.get_by_role("button", name="2015-16").click()
        await pg.wait_for_url(re.compile(r"player=lillada01&season=2016"), timeout=15000); await settle(pg)
        ok("a season chip opens that season (shareable link)", await pg.locator("[data-season-chips] button[aria-pressed=true]").inner_text() == "2015-16")
        inp = pg.get_by_role("combobox").first
        await inp.fill("Nowitzki"); await pg.wait_for_timeout(600); await inp.press("Enter")
        await pg.wait_for_url(re.compile(r"player=nowitdi01&season=\d{4}"), timeout=15000); await settle(pg)
        ok("searching opens that player's shots", "Dirk Nowitzki" in (await pg.locator("[data-shots-name]").text_content() or ""))
        ok("the player-season link goes to his season page", await pg.locator('a[href^="/player/nowitdi01/"]').count() >= 1)
        await pg.goto(B + "/shots?player=zzzzzz01"); await settle(pg)
        ok("an unknown player is explained", "isn't in COURT DNA" in await pg.locator("[data-shots-controls]").inner_text())
        ok("no page errors (Shot Profiles)", not errs, errs[:2])
        await ctx.close()

        ctx, pg, errs = await page(b)
        await pg.route("**/data/shots/2020/lillada01.json", lambda r: r.abort())
        await pg.goto(B + "/shots?player=lillada01&season=2020"); await settle(pg); await pg.wait_for_timeout(1500)
        ok("a failed shot file shows a plain message with Try again (no endless spinner)", await pg.get_by_role("button", name="Try again").count() == 1)
        await ctx.close()

        ctx, pg, errs = await page(b, w=390, touch=True)
        await pg.goto(B + "/shots?player=lillada01&season=2020"); await pg.locator("[data-testid=shot-dots]").wait_for(timeout=20000)
        court = await pg.locator("[data-shots-court] svg[role=group]").bounding_box()
        ok("phone: the court is usable (at least 330 px wide)", court and court["width"] >= 330, court)
        ok("phone: no sideways scrolling", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        await ctx.close()

        # ---------- Whole feature surfaces, the Daily story and chart tooltips ----------
        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await scroll_all(pg)
        for sel in ["[data-featured-matchup]", "[data-showcase=shots]", "[data-showcase=map]", "[data-showcase=career]", "[data-showcase=lineup]"]:
            el = pg.locator(sel).first
            await el.scroll_into_view_if_needed(); await pg.mouse.move(0, 0); await pg.wait_for_timeout(250)
            b0 = await el.evaluate("e => getComputedStyle(e).borderTopColor")
            bx = await el.bounding_box()
            await pg.mouse.move(bx["x"] + 12, bx["y"] + bx["height"] - 12); await pg.wait_for_timeout(300)
            b1 = await el.evaluate("e => getComputedStyle(e).borderTopColor")
            ok(f"{sel}: hovering any part of the surface turns its border soft white", b0 != b1 and re.search(r"255, 255, 255", b1) is not None, (b0, b1))
        # Daily story: only the performance region lights up; the chart and the historical matches don't.
        main = pg.locator("[data-story] .story-main")
        await main.scroll_into_view_if_needed(); await pg.mouse.move(0, 0); await pg.wait_for_timeout(250)
        m0 = await main.evaluate("e => getComputedStyle(e).boxShadow")
        mb = await main.bounding_box()
        await pg.mouse.move(mb["x"] + mb["width"] * 0.7, mb["y"] + mb["height"] * 0.3); await pg.wait_for_timeout(300)
        ok("story: hovering the performance highlights that region", await main.evaluate("e => getComputedStyle(e).boxShadow") != m0)
        cb = await pg.locator("[data-story-chart]").bounding_box()
        await pg.mouse.move(cb["x"] + cb["width"] / 2, cb["y"] + cb["height"] / 2); await pg.wait_for_timeout(300)
        ok("story: hovering the chart doesn't highlight the performance or the whole story", await main.evaluate("e => getComputedStyle(e).boxShadow") == m0 and await pg.locator("[data-story]").evaluate("e => getComputedStyle(e).cursor") != "pointer")
        # Compare showcase: a click on the chart side opens the comparison; a pill switches without navigating.
        await pg.goto(B + "/"); await scroll_all(pg)
        fm = pg.locator("[data-featured-matchup]")
        await fm.scroll_into_view_if_needed()
        await pg.get_by_role("button", name="Point guards").click(); await pg.wait_for_timeout(1200)
        ok("a matchup pill switches the example without navigating", pg.url.rstrip("/") == B.rstrip("/"))
        chart = fm.locator("ul").last
        cb = await chart.bounding_box()
        await pg.mouse.click(cb["x"] + cb["width"] * 0.3, cb["y"] + cb["height"] * 0.5)
        await pg.wait_for_url(re.compile(r"/compare\?a=paulch01_2008&b=willide01_2008"), timeout=15000)
        ok("clicking the comparison chart area opens that exact comparison", "willide01_2008" in pg.url, pg.url)
        await ctx.close()

        ctx, pg, errs = await page(b)
        await pg.goto(B + "/"); await settle(pg)
        story = pg.locator("[data-story]")
        game = await story.locator("a.btn-primary").get_attribute("href")
        await story.locator("p.leading-relaxed").first.scroll_into_view_if_needed()
        pb = await story.locator("p.leading-relaxed").first.bounding_box()
        await pg.mouse.click(pb["x"] + pb["width"] / 2, pb["y"] + pb["height"] / 2)  # the open surface over the text
        await pg.wait_for_url(re.compile(re.escape(game) + r"$"), timeout=15000)
        ok("clicking the story's performance opens the exact game in Game DNA, for that player", pg.url.endswith(game) and re.search(r"/game/\d+\?player=\d+$", pg.url) is not None, (pg.url, game))
        await pg.locator("tr.box-focus").wait_for(timeout=15000)
        pid = re.search(r"player=(\d+)", pg.url).group(1)
        ok("Game DNA marks his line in the box score", await pg.locator(f"tr.box-focus[data-box-player='{pid}']").count() == 1)
        await pg.wait_for_timeout(1200)
        rb = await pg.locator("tr.box-focus").bounding_box()
        hdr = await pg.evaluate("() => { const h=document.querySelector('header'); return h ? h.getBoundingClientRect().bottom : 0 }")
        vh = await pg.evaluate("innerHeight")
        ok("his box-score row is scrolled into view, below the sticky header", rb and rb["y"] >= hdr - 1 and rb["y"] + rb["height"] <= vh + 1, (rb, hdr, vh))
        await pg.goto(B + game.split("?")[0]); await settle(pg); await pg.wait_for_timeout(1000)
        ok("a plain game link (no ?player) doesn't jump to the box score", await pg.evaluate("scrollY") < 50 and await pg.locator("tr.box-focus").count() == 0)
        await pg.goto(B + game); await settle(pg)
        ok("Game DNA shows the final score and both box scores", await pg.locator("#box-h").count() == 1 and await pg.locator("table").count() >= 2)
        await pg.goto(B + "/"); await settle(pg)
        prim = pg.locator("[data-match-primary] a[data-match-season-link]").first
        if await prim.count():
            h = await prim.get_attribute("href")
            await pg.locator("[data-match-primary]").first.scroll_into_view_if_needed()
            mb = await prim.bounding_box()
            await pg.mouse.click(mb["x"] + mb["width"] * 0.6, mb["y"] + mb["height"] / 2)
            await pg.wait_for_url(re.compile(r"/player/"), timeout=15000)
            ok("clicking the historical match opens that player's season, not the game", "/player/" in pg.url and pg.url.endswith(h), pg.url)
            await pg.goto(B + "/"); await settle(pg)
        await pg.locator("[data-story] a", has_text="His season").click()
        await pg.wait_for_url(re.compile(r"/players/\d+/current"), timeout=15000)
        ok("'His season' keeps its own destination", True)
        await pg.goto(B + "/"); await settle(pg)
        svg = pg.locator("[data-points-chart] svg").first
        await svg.scroll_into_view_if_needed()
        bx = await svg.bounding_box()
        n = await pg.evaluate("document.querySelector('[data-points-chart] svg').getAttribute('aria-label').match(/each of (\\d+) games/)[1]")
        seen = set()
        for i in range(int(n) * 3):
            await pg.mouse.move(bx["x"] + bx["width"] * (30 + i * (474 / (int(n) * 3 - 1))) / 520, bx["y"] + bx["height"] * 0.85); await pg.wait_for_timeout(25)
            if await pg.locator("[data-points-tip]").count(): seen.add(await pg.locator("[data-points-tip]").text_content())
        ok("hovering along the chart (not on the dots) shows a tooltip for games across the season", len(seen) >= min(int(n), 8), (n, len(seen)))
        tip = list(seen)[0]
        ok("tooltips read date, points and opponent", re.search(r"\d{4}\d+ PTS(vs\.|at|against) ", tip) is not None, tip)
        await pg.mouse.click(bx["x"] + bx["width"] * 0.5, bx["y"] + bx["height"] * 0.5); await pg.wait_for_timeout(500)
        ok("clicking inside the chart doesn't navigate (the chart sits above the story link)", pg.url.rstrip("/") == B.rstrip("/"))
        await pg.mouse.move(bx["x"] - 40, bx["y"] - 60); await pg.wait_for_timeout(200)
        ok("leaving the chart closes the tooltip", await pg.locator("[data-points-tip]").count() == 0)
        chip = await pg.locator("[data-avg-chip]").bounding_box()
        line_y = await pg.evaluate("[...document.querySelectorAll('[data-points-chart] svg line')].find(l=>l.getAttribute('stroke-dasharray')==='5 4').getBoundingClientRect().top")
        ok("the pregame label still sits above its line", chip["y"] + chip["height"] <= line_y + 0.5)
        await svg.focus(); await pg.keyboard.press("ArrowLeft"); await pg.wait_for_timeout(150)
        k1 = await pg.locator("[data-points-tip]").text_content()
        await pg.keyboard.press("ArrowLeft"); await pg.wait_for_timeout(150)
        k2 = await pg.locator("[data-points-tip]").text_content()
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
        ok("keyboard: arrows step through games, Escape closes", k1 != k2 and await pg.locator("[data-points-tip]").count() == 0, (k1, k2))
        ok("no page errors (story and chart)", not errs, errs[:2])
        await ctx.close()

        ctx, pg, errs = await page(b, w=390, touch=True)
        await pg.goto(B + "/"); await settle(pg)
        svg = pg.locator("[data-points-chart] svg").first
        await svg.scroll_into_view_if_needed(); bx = await svg.bounding_box()
        await pg.touchscreen.tap(bx["x"] + bx["width"] * 0.4, bx["y"] + bx["height"] * 0.6); await pg.wait_for_timeout(300)
        ok("phone: tapping the chart shows that game's tooltip", await pg.locator("[data-points-tip]").count() == 1)
        tb = await pg.locator("[data-points-tip]").bounding_box()
        ok("phone: the tooltip stays on screen", tb["x"] >= 0 and tb["x"] + tb["width"] <= 390, tb)
        await ctx.close()

        # ---------- Overflow at six widths ----------
        for w in [320, 390, 768, 1024, 1440, 1920]:
            ctx, pg, errs = await page(b, w=w)
            bad = []
            for path in ["/", "/shots", "/compare", "/galaxy", "/build-a-five"]:
                await pg.goto(B + path); await scroll_all(pg)
                if not await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"): bad.append(path)
            ok(f"{w}px: no horizontal overflow on Daily, Shot Profiles, Compare, Player Map, Build a Five", not bad, bad)
            ok(f"{w}px: no page errors", not errs, errs[:2])
            await ctx.close()

        if OFF:
            ctx, pg, errs = await page(b)
            await pg.goto(OFF + "/"); await scroll_all(pg)
            ok("[live off] the historical homepage has all five showcases", await pg.locator("[data-showcase]").count() >= 5)
            ok("[live off] Shot Profiles works without live data", await pg.locator("[data-showcase=shots] [data-shot-preview] path[data-kind=made]").count() == 1)
            await ctx.close()
        await b.close()
    finish()

asyncio.run(main())
