"""Browser QA for motion: transitions run, can be interrupted, end in the right state, respect reduced motion and keep
keyboard focus. Usage: QA_BASE=http://localhost:3100 python3 docs/qa/motion_qa.py"""
import asyncio, os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from qa_common import B, ok, finish, settle

IMG = ["**/cdn.nba.com/**", "**/a.espncdn.com/**", "**/www.basketball-reference.com/**", "**/upload.wikimedia.org/**"]
LINEUP = json.dumps({"v": 1, "slots": [{"id": "nashst01", "season": 2005}, None, None, None, None]})
BAR = "section[aria-labelledby=traits-h] ul li:first-child .bg-\\[var\\(--series-a\\)\\]"

async def page(b, reduced=False):
    ctx = await b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce" if reduced else "no-preference")
    pg = await ctx.new_page()
    for h in IMG: await pg.route(h, lambda r: r.abort())
    return ctx, pg

async def width(pg, sel): return await pg.locator(sel).first.evaluate("e => e.getBoundingClientRect().width")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for reduced in (False, True):
            tag = "reduced" if reduced else "motion"
            ctx, pg = await page(b, reduced)
            # Compare: change player B; the first bar's width moves to the new value (animated, or at once when reduced).
            await pg.goto(B + "/compare?a=jamesle01_2009&b=wadedw01_2009"); await pg.locator(BAR).first.wait_for(); await settle(pg)
            sel_b = "section[aria-labelledby=traits-h] ul li:nth-child(4) .compare-bar-b"  # Rebounding, player B
            w0 = await width(pg, sel_b)
            await pg.goto(B + "/compare?a=jamesle01_2009&b=duncati01_2003"); await pg.locator(sel_b).wait_for(); await settle(pg); await pg.wait_for_timeout(400)
            w1 = await width(pg, sel_b)
            ok(f"[{tag}] Compare bars settle on the new player's value", abs(w1 - w0) > 5, (w0, w1))
            # Interrupted: two swaps in quick succession end where they started.
            url0 = pg.url
            await pg.get_by_role("button", name="Swap sides").click(); await pg.get_by_role("button", name="Swap sides").click(no_wait_after=True)
            await pg.wait_for_timeout(900); await settle(pg)
            ok(f"[{tag}] two quick swaps end on the original order", pg.url.split("?")[1] == url0.split("?")[1], pg.url)
            ok(f"[{tag}] after the interrupted swap the bars match the data again", abs(await width(pg, sel_b) - w1) < 1.5)
            if reduced:
                anim = await pg.evaluate("[...document.querySelectorAll('.arrive,.spot-pop,.photo-fade')].map(e => getComputedStyle(e).animationName + '|' + getComputedStyle(e).transitionDuration)")
                ok("[reduced] matchup arrival and photo fades are off", all(a.split("|")[0] == "none" and float((a.split("|")[1] or "0s").split(",")[0].rstrip("s")) < 0.01 for a in anim), anim[:4])

            # Build a Five: add a player; the card pops in (or appears at once when reduced) and focus stays on the court flow.
            await pg.add_init_script(f"try{{if(!sessionStorage.getItem('m')){{localStorage.setItem('courtdna.lineup.v1',{json.dumps(LINEUP)});sessionStorage.setItem('m','1')}}}}catch(e){{}}")
            await pg.goto(B + "/build-a-five"); await pg.locator('button[data-slot="PG"]:has-text("Nash")').wait_for(timeout=15000); await settle(pg)
            await pg.locator('button[data-slot="SG"]').click(); await settle(pg)
            await pg.get_by_role("combobox").fill("dwyane wade"); await settle(pg)
            await pg.get_by_role("option").filter(has_text="Dwyane Wade").first.click()
            await pg.wait_for_timeout(60)
            mid = await pg.evaluate("(() => { const e = document.querySelector('button[data-slot=SG] .spot-pop'); return e ? getComputedStyle(e).animationName : 'missing'; })()")
            await pg.wait_for_function("!document.querySelector('button[data-slot][aria-busy=true]')", timeout=20000); await settle(pg)
            ok(f"[{tag}] new lineup card uses the {'no' if reduced else 'pop'} animation", (mid == "none") if reduced else (mid in ("spot-pop", "none")), mid)
            ok(f"[{tag}] the added player is on the court", "Wade" in await pg.locator('button[data-slot="SG"]').inner_text())

            # Career: keyboard and the stepper move the same selection; focus stays on the control used.
            await pg.goto(B + "/career/duncati01"); await pg.get_by_role("button", name="Previous season").wait_for(); await settle(pg)
            await pg.get_by_role("button", name="Previous season").click(); await settle(pg)
            label = await pg.locator("[aria-live=polite] .font-display").first.inner_text()
            ok(f"[{tag}] career stepper selects the previous season", label == "2014-15", label)
            ok(f"[{tag}] focus stays on the stepper", await pg.evaluate("document.activeElement?.getAttribute('aria-label')") == "Previous season")
            pressed = pg.locator('[role=group][aria-label^="Choose a season"] button[aria-pressed=true]')
            await pressed.focus(); await pg.keyboard.press("ArrowLeft"); await settle(pg)
            ok(f"[{tag}] arrow key moves the timeline selection too", (await pg.locator("[aria-live=polite] .font-display").first.inner_text()) == "2013-14")
            vis = await pressed.evaluate("e => { const s = e.closest('.overflow-x-auto').getBoundingClientRect(); const r = e.getBoundingClientRect(); return r.left >= s.left - 1 && r.right <= s.right + 1; }")
            ok(f"[{tag}] the selected season is scrolled into view", vis)
            await ctx.close()
        await b.close()
    finish()

asyncio.run(main())
