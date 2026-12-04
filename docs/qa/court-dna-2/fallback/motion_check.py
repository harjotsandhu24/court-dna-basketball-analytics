"""Reduced-motion and mobile checks on the live pages (served from a local build reading the TEST-ONLY fixture source)."""
import asyncio, json, sys
from playwright.async_api import async_playwright
B = sys.argv[1]
async def path_samples(pg, click_text):
    await pg.evaluate("""(t)=>{window.__s=[];const p=document.querySelector('svg[role=slider] path[stroke="var(--court-orange-bright)"]');const t0=performance.now();
      [...document.querySelectorAll('button')].find(b=>b.textContent===t).click();
      const tick=()=>{window.__s.push([Math.round(performance.now()-t0), p.getAttribute('d')]); if(performance.now()-t0<400) requestAnimationFrame(tick)}; requestAnimationFrame(tick);}""", click_text)
    await pg.wait_for_timeout(600)
    s = await pg.evaluate("window.__s")
    distinct = len({d for _, d in s})
    print("  frames", [(t, hash(d) % 1000) for t, d in s][:14])
    return distinct, s[0][0] if s else None
async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for rm in ("no-preference", "reduce"):
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, reduced_motion=rm, device_scale_factor=2)
            pg = await ctx.new_page()
            await pg.goto(B + "/players/1003700/current"); await pg.wait_for_selector("svg[role=slider]")
            frames, _ = await path_samples(pg, "Last 5")
            await pg.goto(B + "/compare/current?a=1003700&b=1003701"); await pg.wait_for_selector(".compare-bar")
            dur = await pg.evaluate("getComputedStyle(document.querySelector('.compare-bar')).transitionDuration")
            overflow = {}
            for path in ["/", "/game/0022600010", "/players/1003700/current", "/compare/current?a=1003700&b=1003701", "/daily/2026-11-25"]:
                await pg.goto(B + path); await pg.wait_for_load_state("networkidle")
                overflow[path] = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            small = await pg.evaluate("""()=>[...document.querySelectorAll('a,button,[role=slider]')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.height<24||r.width<24)}).slice(0,8).map(e=>(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,40)+' '+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height))""")
            out[rm] = {"timeline_distinct_frames_after_window_change": frames, "compare_bar_transition": dur, "horizontal_overflow_px": overflow, "targets_under_24px_on_daily_edition": small}
            await ctx.close()
        await b.close()
    print(json.dumps(out, indent=1))
asyncio.run(main())
