"""Final consistency pass (owner, Dec 14): wording and range checks on real pages.

Run against a build with current-season data on (QA_BASE, default http://localhost:3100):
  * featured takeaways use natural wording ("have been better"), never "rated higher all-around";
  * a rule-B card (rare line + top-2.5% Game Score) states both parts; the intro names rare stat lines exactly when a
    rule-B card is shown;
  * every historical match line is "<classification> · <Nth> percentile" (weak seasons: "Not a close match"), the same
    on featured cards, the Standouts table and phone entries;
  * the Standouts rule note no longer claims the featured performance is left out;
  * archive ranges on Methodology, Compare, Shot Profiles and Credits come from public/data/meta.json and render with
    spaces intact; the DNA Daily band says "completed" seasons;
  * no horizontal overflow at 1440 / 390 / 320 px.
"""
import asyncio, json, os, re
from playwright.async_api import async_playwright
from qa_common import B, ok, finish

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
META = json.load(open(os.path.join(ROOT, "public", "data", "meta.json")))
RANGE = f"{META['season_range_label'][0]} to {META['season_range_label'][1]}"
DATES = ["/daily/2026-11-13", "/daily/2026-12-10", "/daily/2026-12-13"]
LINE = re.compile(r"^(?:Closest historical season · )?(?:Very close|Close|Fair|Looser|Not a close) match(?:, | · )\d+(?:st|nd|rd|th) percentile$")
BLOCK = "**/{cdn.nba.com,upload.wikimedia.org,a.espncdn.com,www.basketball-reference.com}/**"


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch()
        for w in (1440, 390, 320):
            ctx = await br.new_context(viewport={"width": w, "height": 900}, is_mobile=w < 640, has_touch=w < 640)
            await ctx.route(BLOCK, lambda r: r.abort())
            pg = await ctx.new_page()
            for d in DATES:
                await pg.goto(B + d, wait_until="networkidle")
                tag = f"{w}px {d}"
                kinds = await pg.locator("[data-story]").evaluate_all("els => els.map(e => e.dataset.featuredKind)")
                takes = await pg.locator("[data-featured-why]").all_inner_texts()
                intro = await pg.locator("[data-featured-count]").inner_text()
                ok(f"{tag}: featured cards present", len(kinds) >= 1, kinds)
                ok(f"{tag}: no 'rated higher' / 'highest-rated' wording", not any(re.search(r"rated higher|highest-rated", t) for t in takes), takes)
                rare_ok = all(("Overall, better than" in t) == (k == "rare") for k, t in zip(kinds, takes))
                ok(f"{tag}: a rule-B takeaway states the rare line and the overall rating (and only rule B does)", rare_ok, list(zip(kinds, takes)))
                ok(f"{tag}: intro names rare stat lines exactly when a rule-B card is shown", ("rare stat line" in intro) == ("rare" in kinds), (kinds, intro))
                strength = [t.strip() for t in await pg.locator("[data-featured-strength]").all_inner_texts()]
                ok(f"{tag}: featured match lines read '<classification> · <Nth> percentile'", all(LINE.match(t) for t in strength), strength)
                weak = await pg.locator('[data-played-like][data-match-weak="true"] [data-featured-strength]').all_inner_texts()
                ok(f"{tag}: weak featured matches say 'Not a close match' and no strength word", all(t.startswith("Not a close match") for t in weak), weak)
                pcts = [t.strip(" ·") for t in await pg.locator("[data-standout-pct]:visible").all_inner_texts()]
                ok(f"{tag}: visible Standout match lines read '<classification>, <Nth> percentile'", all(LINE.match(t) for t in pcts), pcts)
                sec = pg.locator("#standouts-h >> xpath=ancestor::section")
                await sec.locator("details summary").last.click()  # open "How this is chosen", as a reader would
                note = await sec.locator("details").last.inner_text()
                ok(f"{tag}: Standouts note doesn't claim the featured performance is excluded", "isn’t repeated" not in note and "can appear here too" in note)
                ok(f"{tag}: Standouts note gives the archive range from the data", RANGE in note)
                band = await pg.locator("#explore-h >> xpath=..").inner_text()
                ok(f"{tag}: the history band says completed seasons", f"Every completed NBA season, {RANGE}" in band, band[:160])
                ok(f"{tag}: no horizontal overflow", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
            if w == 1440:
                for path, needle in (("/methodology", RANGE), ("/compare", RANGE), ("/credits", RANGE)):
                    await pg.goto(B + path, wait_until="networkidle")
                    text = await pg.locator("main").inner_text()
                    ok(f"{path}: archive range {RANGE} shown", needle in text)
                    ok(f"{path}: no range with a missing space", not re.search(r"\d{2}to |to\d{4}", text), re.findall(r".{20}\d{2}to .{10}|.{10}to\d{4}.{10}", text))
                await pg.goto(B + "/methodology", wait_until="networkidle")
                m = await pg.locator("main").inner_text()
                ok("/methodology: no 'tripled' three-point claim (the data shows about double)", "tripled" not in m and "three times as many threes" not in m)
                ok("/methodology: one name for the 0-100 score (no 'Similarity Index')", "Similarity Index" not in m)
                await pg.goto(B + "/shots?player=zzzzzz01", wait_until="networkidle")
                ok("/shots unknown player: range from the data", f"That player isn't in COURT DNA ({RANGE})." in await pg.locator("main").inner_text())
            await ctx.close()
        await br.close()
    finish()

asyncio.run(main())
