"""Player-specific season controls offer only the player's own seasons (owner, Phase 2: Shaquille O'Neal's selectors
ran to 2025-26, fourteen seasons after he retired).

For real players with early, late, interrupted and ongoing careers, every player-specific control (Player Map once a
player is followed, the map's player panel, Career Explorer, the season profile, Shot Profiles, Compare) lists exactly
the seasons in that player's own records, checked against public/data/players_index.json. Then the paths around them:
search, mouse and keyboard selection, switching players, clearing the player (the map's global list comes back), deep
links with a season the player never played (corrected, with a note when a real season was asked for), Back/Forward,
and the current season still reachable. 390px (touch) and 1280px.
Usage: python3 docs/qa/seasons_qa.py [base]
"""
import json, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
ROOT = Path(__file__).resolve().parents[2]
IDX = json.loads((ROOT / "public/data/players_index.json").read_text())
PLAYERS = ["onealsh01", "jordami01", "curryst01", "jamesle01", "rosede01", "livinsh01", "wembavi01"]
fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

def lab(y): return f"{y - 1}-{str(y)[2:]}"
def labels(ys): return [lab(y) for y in sorted(ys, reverse=True)]

def opts(pg, sel):
    return pg.evaluate("(s) => { const e = document.querySelector(s); return e ? [...e.options].map(o => o.textContent.replace(/ \\(.*$| · .*$/, '').trim()) : null }", sel)

def chips(pg, sel):
    return pg.evaluate("(s) => [...document.querySelectorAll(s)].map(e => e.textContent.trim())", sel)

def note(pg):
    return pg.evaluate("() => document.querySelector('[data-testid=map-search-note]')?.textContent || ''")

def search(pg, q):
    box = pg.locator("main input[role=combobox], main input[type=search]").first
    box.fill(q); pg.wait_for_timeout(800); pg.locator("[role=option]").first.click(); pg.wait_for_timeout(1200)

def no_overflow(pg):
    return pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")

with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (390, 1280):
        touch = w < 700
        ctx = b.new_context(viewport={"width": w, "height": 900}, is_mobile=touch, has_touch=touch); pg = ctx.new_page()
        T = f"{w}px"
        # ---- every player-specific control lists exactly the player's own seasons ----
        for pid in PLAYERS:
            e = IDX[pid]; name = e["name"]; own = labels(e["seasons"]); mapped = labels(e["qualified_seasons"])
            pg.goto(f"{B}/galaxy?player={pid}", wait_until="load"); pg.wait_for_timeout(2200)
            ok(f"{T} {name}: Player Map's Season control lists only his map seasons", opts(pg, "select[aria-label=Season]") == mapped, (opts(pg, "select[aria-label=Season]"), mapped))
            shown = pg.evaluate("() => document.querySelector('select[aria-label=Season]').selectedOptions[0].textContent")
            ok(f"{T} {name}: a link without a season opens his latest map season, silently", shown == lab(max(e["qualified_seasons"])) and note(pg) == "", (shown, pg.url, note(pg)))
            if len(mapped) > 1:
                ok(f"{T} {name}: the map's player panel lists the same seasons", opts(pg, 'select[aria-label^="Season for"]') == mapped)
            pg.goto(f"{B}/career/{pid}", wait_until="load"); pg.wait_for_timeout(1500)
            strip = [re.search(r"\d{4}-\d{2}", t).group(0) for t in chips(pg, "[aria-label^='Choose a season'] button") if re.search(r"\d{4}-\d{2}", t)]
            # Phase 2 review: Career Explorer also shows seasons he played under the 250-minute analytics floor
            # (box score only, public/data/career_basic); every other control keeps the analytics seasons.
            bp = ROOT / f"public/data/career_basic/{pid}.json"
            played = sorted(set(e["seasons"]) | ({x["season"] for x in json.loads(bp.read_text())} if bp.exists() else set()))
            ok(f"{T} {name}: Career Explorer's timeline has exactly the seasons he played", strip == [lab(y) for y in played], (strip, played))
            latest = max(e["seasons"])
            pg.goto(f"{B}/player/{pid}/{latest}", wait_until="load"); pg.wait_for_timeout(1500)
            prof = opts(pg, "[data-testid=season-picker] select")
            ok(f"{T} {name}: the season profile's picker lists exactly his seasons", (prof or [lab(latest)]) == own if len(own) > 1 else True, (prof, own))
            pg.goto(f"{B}/shots?player={pid}&season={latest}", wait_until="load"); pg.wait_for_timeout(1500)
            ok(f"{T} {name}: Shot Profiles' season chips are exactly his seasons", chips(pg, "[data-season-chips] button") == own, chips(pg, "[data-season-chips] button"))
            pg.goto(f"{B}/compare?a={pid}_{latest}&b=duncati01_2003", wait_until="load"); pg.wait_for_timeout(2500)
            cmp_ = opts(pg, "select[data-compare-season=a]")
            ok(f"{T} {name}: Compare's season control lists exactly his seasons", cmp_ == own if len(own) > 1 else True, (cmp_, own))

        # ---- the map: search, keyboard and mouse selection, switching, clearing ----
        pg.goto(f"{B}/galaxy?season=2026", wait_until="load"); pg.wait_for_timeout(2500)
        ok(f"{T} map with no followed player: the Season control lists every season", len(opts(pg, "select[aria-label=Season]")) == 30)
        search(pg, "Shaquille O'Neal")
        ok(f"{T} after searching O'Neal: the Season control lists 1996-97 to 2010-11 only", opts(pg, "select[aria-label=Season]") == labels(IDX["onealsh01"]["qualified_seasons"]), opts(pg, "select[aria-label=Season]"))
        pg.locator("select[aria-label=Season]").select_option(label="1999-00"); pg.wait_for_timeout(900)
        ok(f"{T} choosing 1999-00 keeps O'Neal selected", "O'NEAL" in (pg.locator(".name-fit-box.masthead").first.text_content() or "").upper() and "season=2000" in pg.url, pg.url)
        if not touch:
            pg.locator("select[aria-label=Season]").focus(); pg.keyboard.press("ArrowUp"); pg.wait_for_timeout(900)
            ok(f"{T} keyboard: Arrow Up on the Season control moves to the next season he played and keeps him", "season=2001" in pg.url and "player=onealsh01" in pg.url, pg.url)
        search(pg, "Stephen Curry")
        cur = opts(pg, "select[aria-label=Season]")
        ok(f"{T} switching to Curry: the control lists his seasons and the season shown is one of them", cur == labels(IDX["curryst01"]["qualified_seasons"]) and pg.evaluate("() => document.querySelector('select[aria-label=Season]').selectedOptions[0].textContent") in cur, cur)
        pg.locator("[data-map-clear-player]").click(); pg.wait_for_timeout(900)
        ok(f"{T} Clear player brings back every season", len(opts(pg, "select[aria-label=Season]")) == 30 and "player=" not in pg.url, pg.url)

        # ---- deep links ----
        pg.goto(f"{B}/galaxy?player=onealsh01&season=2020", wait_until="load"); pg.wait_for_timeout(2500)
        ok(f"{T} map link with a season O'Neal never played opens 2010-11 and says why", "season=2011" in pg.url and "2019-20" in note(pg) and "2010-11" in note(pg), (pg.url, note(pg)))
        pg.goto(f"{B}/galaxy?player=onealsh01&season=abc", wait_until="load"); pg.wait_for_timeout(2500)
        ok(f"{T} map link with a malformed season opens 2010-11 without a note", "season=2011" in pg.url and note(pg) == "", (pg.url, note(pg)))
        pg.goto(f"{B}/galaxy?player=notaplayer99&season=2001", wait_until="load"); pg.wait_for_timeout(2500)
        ok(f"{T} map link with an unknown player drops it and keeps the season", "player=" not in pg.url and "season=2001" in pg.url, pg.url)
        pg.goto(f"{B}/shots?player=onealsh01&season=2020", wait_until="load"); pg.wait_for_timeout(2000)
        ok(f"{T} Shot Profiles link with a season he never played opens 2010-11 (address corrected)", "season=2011" in pg.url and pg.locator("[data-season-chips] button[aria-pressed=true]").first.text_content() == "2010-11", pg.url)
        pg.goto(f"{B}/compare?a=onealsh01_2020&b=jordami01_1997", wait_until="load")
        try: pg.wait_for_url(re.compile(r"a=onealsh01_2011"), timeout=10000); pg.wait_for_timeout(800)
        except Exception: pass
        rep = pg.evaluate("() => document.querySelector('[data-compare-repair]')?.textContent || ''")
        ok(f"{T} Compare link with a season he never played shows his latest and says so", "a=onealsh01_2011" in pg.url and "2019-20" in rep and "2010-11" in rep, (pg.url, rep))
        pg.goto(f"{B}/compare?a=onealsh01_1999&b=jordami01_2000", wait_until="load"); pg.wait_for_timeout(3000)
        ok(f"{T} Compare: Jordan's retirement year (1999-00) becomes his latest season, 2002-03, not an invented one", "b=jordami01_2003" in pg.url, pg.url)
        pg.goto(f"{B}/career/onealsh01?season=2020", wait_until="load"); pg.wait_for_timeout(1800)
        ok(f"{T} Career link with a season he never played opens his latest and drops it from the address", "season=" not in pg.url and pg.locator("[aria-label^='Choose a season'] button[aria-pressed=true]").first.get_attribute("aria-label").startswith("2010-11"), pg.url)
        pg.goto(f"{B}/player/onealsh01/2020", wait_until="load"); pg.wait_for_timeout(1500)
        ok(f"{T} a profile link for a season he never played offers his latest season", pg.locator("a[href='/player/onealsh01/2011']").count() > 0)

        # ---- Back/Forward keep a valid chosen season ----
        pg.goto(f"{B}/career/onealsh01", wait_until="load"); pg.wait_for_timeout(1500)
        pg.locator("[aria-label^='Choose a season'] button[aria-label^='1999-00']").click(); pg.wait_for_timeout(700)
        ok(f"{T} Career: picking 1999-00 puts it in the address", "season=2000" in pg.url, pg.url)
        pg.locator("a[href='/player/onealsh01/2000']").first.click(); pg.wait_for_url(re.compile(r"/player/onealsh01/2000")); pg.wait_for_timeout(1200)
        pg.go_back(); pg.wait_for_url(re.compile(r"/career/onealsh01")); pg.wait_for_timeout(1500)
        ok(f"{T} Career: Back from his 1999-00 profile returns to 1999-00", (pg.locator("[aria-label^='Choose a season'] button[aria-pressed=true]").first.get_attribute("aria-label") or "").startswith("1999-00"), pg.url)
        pg.go_forward(); pg.wait_for_url(re.compile(r"/player/onealsh01/2000")); pg.go_back(); pg.wait_for_timeout(1500)
        ok(f"{T} Career: Forward then Back still 1999-00", (pg.locator("[aria-label^='Choose a season'] button[aria-pressed=true]").first.get_attribute("aria-label") or "").startswith("1999-00"))

        # ---- the current season stays reachable ----
        pg.goto(f"{B}/career/curryst01", wait_until="load"); pg.wait_for_timeout(1500)
        ok(f"{T} Curry's Career Explorer still opens on 2025-26 with the 2026-27 link", (pg.locator("[aria-label^='Choose a season'] button[aria-pressed=true]").first.get_attribute("aria-label") or "").startswith("2025-26") and pg.locator("a[href='/players/from/curryst01']").count() > 0)
        ok(f"{T} no sideways scrolling on the pages checked last", no_overflow(pg))
        ctx.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
