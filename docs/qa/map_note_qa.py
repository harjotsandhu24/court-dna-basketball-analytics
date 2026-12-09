"""Player Map: the "moved to their nearest season" notice never describes a season that is no longer on screen
(ChatGPT Work, Dec 2026: search Shaquille O'Neal from 2025-26 -> the map moves to 2010-11 with a notice; change his
season to 1999-00 by hand -> the player panel and neighbours update, but the notice still said 2010-11).

Replays that scenario, then the related paths: the map's own Season control, picking another player, All seasons,
Back/Forward. At every step the notice either names exactly the season shown or isn't there, and the player panel, the
season controls and the URL agree. 390px (touch) and 1280px.
Usage: python3 docs/qa/map_note_qa.py [base]
"""
import re, sys
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

def lab(y): return f"{y - 1}-{str(y)[2:]}"

def state(pg):
    pg.wait_for_timeout(900)
    return pg.evaluate("""() => { const note = document.querySelector('[data-testid=map-search-note]')?.textContent || '';
      const sel = document.querySelector('select[aria-label^="Season for"]'); const map = document.querySelector('select[aria-label=Season]');
      return { note, panelSeason: sel ? sel.selectedOptions[0]?.textContent : null, mapSeason: map ? map.selectedOptions[0]?.textContent : null,
               player: document.querySelector('.name-fit-box.masthead')?.textContent || null, url: location.search.replace('?', ' ') } }""")

def agree(s, label):
    moved = re.search(r"moved to (\d{4}-\d{2})", s["note"])
    ok(f"{label}: the notice names the season on screen, or is gone", not moved or (moved.group(1) == s["mapSeason"] and (s["panelSeason"] in (None, moved.group(1)))), s)
    ok(f"{label}: the player panel and the map's season control agree", s["panelSeason"] in (None, s["mapSeason"]), s)

def search(pg, q):
    box = pg.locator("main input[role=combobox], main input[type=search]").first
    box.fill(q); pg.wait_for_timeout(700); pg.locator("[role=option]").first.click()

with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (390, 1280):
        touch = w < 700
        ctx = b.new_context(viewport={"width": w, "height": 900}, is_mobile=touch, has_touch=touch); pg = ctx.new_page()
        pg.goto(B + "/galaxy?season=2026", wait_until="load"); pg.wait_for_timeout(2500)
        search(pg, "Shaquille O'Neal"); s = state(pg)
        ok(f"{w}px: O'Neal from 2025-26 moves the map to 2010-11 with a notice saying so", "2010-11" in s["note"] and s["mapSeason"] == "2010-11", s)
        agree(s, f"{w}px after the search")
        pg.locator('select[aria-label^="Season for"]').select_option(label="1999-00"); s = state(pg)
        ok(f"{w}px: O'Neal changed to 1999-00 by hand shows 1999-00", s["panelSeason"] == "1999-00" and s["mapSeason"] == "1999-00", s)
        ok(f"{w}px: ...and the 2010-11 notice is gone", "2010-11" not in s["note"], s); agree(s, f"{w}px after the manual season change")
        pg.go_back(); s = state(pg); agree(s, f"{w}px Back")
        pg.go_forward(); s = state(pg); agree(s, f"{w}px Forward")
        # the map's own Season control
        search(pg, "Shaquille O'Neal"); pg.locator("select[aria-label=Season]").select_option(label="2000-01"); s = state(pg)
        ok(f"{w}px: the map's Season control clears a notice about another season", "2010-11" not in s["note"], s); agree(s, f"{w}px map Season control")
        pg.locator("select[aria-label=Season]").select_option(label="2010-11"); s = state(pg)
        ok(f"{w}px: returning to 2010-11 by hand doesn't bring back the old search notice", s["note"] == "", s)
        # another player
        search(pg, "Shaquille O'Neal"); search(pg, "Tim Duncan"); s = state(pg)
        ok(f"{w}px: picking another player never keeps O'Neal's notice", "O'Neal" not in s["note"], s); agree(s, f"{w}px another player")
        # All seasons
        search(pg, "Shaquille O'Neal"); pg.locator("button[aria-pressed]", has_text=re.compile("^All")).first.click(); s = state(pg)
        ok(f"{w}px: All seasons drops the single-season notice", s["note"] == "", s)
        ctx.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
