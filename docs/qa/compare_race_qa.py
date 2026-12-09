"""Compare keeps both players when they are picked in quick succession (owner / ChatGPT Work, Dec 8 2026: on the
current-season Compare, picking Coby White as A and then Taylor Hendricks as B reset A to "Not selected", 3 of 3 tries).

Nothing waits for a navigation to settle between picks. Checks, at 390px (touch) and 1280px (mouse):
  current season (/compare/current): A then B at 0/50/150 ms, 3 tries each; keyboard (type + Enter); swap; replacing A
  keeps B; Back/Forward and reload show the same pair the URL holds.
  historical (/compare): Player 1 then Player 2 picked through search and confirmed back to back; both kept.
With --webkit, the current-season case also runs in WebKitGTK (Selenium; run under xvfb-run).
Usage: python3 docs/qa/compare_race_qa.py [base] [--webkit]
"""
import sys, time
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
B = ARGS[0] if ARGS else "http://localhost:3100"
fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

SET = """([sel, v]) => { const el = document.querySelectorAll('input[list]')[sel]; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }"""
SHOWN = "() => [...document.querySelectorAll('[data-picked], label + p.truncate')].filter((e, i, all) => all.indexOf(e) === i).map(p => p.textContent)"
q = lambda url: {k: v[0] for k, v in parse_qs(urlparse(url).query).items()}

def settle(pg, want, t=12):
    end = time.time() + t
    while time.time() < end:
        if q(pg.url) == want: break
        pg.wait_for_timeout(150)
    pg.wait_for_timeout(600)

with sync_playwright() as p:
    br = p.chromium.launch()
    for w in (390, 1280):
        touch = w < 700
        ctx = br.new_context(viewport={"width": w, "height": 900}, is_mobile=touch, has_touch=touch); pg = ctx.new_page()
        pg.goto(B + "/compare/current", wait_until="load"); pg.wait_for_timeout(1500)
        opts = pg.eval_on_selector_all("datalist:first-of-type option", "e => e.map(o => o.value)")
        ids = {}
        pick_names = opts[:3]
        ok(f"{w}px current: has current players to pick", len(pick_names) == 3, opts[:3])
        A, Bn, C = pick_names
        # 1. rapid A then B
        for delay in (0, 50, 150):
            for tr in range(3):
                pg.goto(B + "/compare/current", wait_until="load"); pg.wait_for_timeout(800)
                pg.evaluate(SET, [0, A]); pg.wait_for_timeout(delay); pg.evaluate(SET, [1, Bn])
                pg.wait_for_timeout(250)
                early = pg.evaluate(SHOWN)
                end = time.time() + 12
                while time.time() < end and not ("a" in q(pg.url) and "b" in q(pg.url)): pg.wait_for_timeout(150)
                pg.wait_for_timeout(800)
                shown = pg.evaluate(SHOWN); qs = q(pg.url)
                ok(f"{w}px current: A then B {delay} ms apart (try {tr + 1}) keeps both, in the URL and on screen", "a" in qs and "b" in qs and qs["a"] != qs["b"] and A.split(" (")[0] in shown[0] and Bn.split(" (")[0] in shown[1], (pg.url, shown))
                ok(f"{w}px current: both names show right away, before the page catches up (try {tr + 1}, {delay} ms)", A.split(" (")[0] in early[0] and Bn.split(" (")[0] in early[1], early)
                ids = qs
        # 2. keyboard: type a unique name and press Enter, twice in a row
        pg.goto(B + "/compare/current", wait_until="load"); pg.wait_for_timeout(800)
        ins = pg.locator("input[list]")
        ins.nth(0).fill(A.split(" (")[0]); ins.nth(0).press("Enter"); ins.nth(1).fill(Bn.split(" (")[0]); ins.nth(1).press("Enter")
        settle(pg, ids)
        ok(f"{w}px current: keyboard picks (type + Enter) back to back keep both", q(pg.url) == ids, pg.url)
        # 3. swap, then replace A: B stays
        pg.get_by_role("button", name="Swap players").click(); settle(pg, {"a": ids["b"], "b": ids["a"]})
        ok(f"{w}px current: swap exchanges the two", q(pg.url) == {"a": ids["b"], "b": ids["a"]}, pg.url)
        pg.evaluate(SET, [0, C]); end = time.time() + 12
        while time.time() < end and q(pg.url).get("a") in (ids["b"], None): pg.wait_for_timeout(150)
        pg.wait_for_timeout(800)
        ok(f"{w}px current: replacing A keeps B", q(pg.url).get("b") == ids["a"] and q(pg.url).get("a") not in (ids["a"], ids["b"]), pg.url)
        after_replace = q(pg.url)
        # 4. Back / Forward / reload: what's shown matches the URL
        for step in ("back", "forward", "reload"):
            getattr(pg, "go_" + step if step != "reload" else "reload")(); pg.wait_for_timeout(2500)
            qs = q(pg.url); shown = pg.evaluate(SHOWN)
            want = {"back": {"a": ids["b"], "b": ids["a"]}, "forward": after_replace, "reload": after_replace}[step]
            ok(f"{w}px current: {step} restores the URL's pair on screen", qs == want and all(s != "Not selected" for s in shown), (pg.url, shown))
        # 5. historical Compare: Player 1 and Player 2 picked and confirmed back to back
        pg.goto(B + "/compare", wait_until="load"); pg.wait_for_timeout(1200)
        def pick(slot, name):
            box = pg.locator("[data-compare-pickers] > div").nth(slot)  # 0 = Player 1, 2 = Player 2 (1 is the VS ring)
            box.locator("input").first.fill(name); pg.wait_for_timeout(500)
            pg.locator("[role=option]").first.click()
            box.locator("button.btn-primary").first.click()
        pick(0, "LeBron James"); pick(2, "Kevin Durant")  # no wait between the two confirms
        end = time.time() + 15
        while time.time() < end and not ("a" in q(pg.url) and "b" in q(pg.url)): pg.wait_for_timeout(200)
        qs = q(pg.url)
        ok(f"{w}px historical: Player 1 then Player 2 confirmed back to back keeps both", qs.get("a", "").startswith("jamesle01") and qs.get("b", "").startswith("duranke01"), pg.url)
        ctx.close()
    br.close()

if "--webkit" in sys.argv:
    from selenium import webdriver
    from selenium.webdriver.webkitgtk.options import Options
    o = Options(); o.add_argument("--automation"); d = webdriver.WebKitGTK(options=o)
    try:
        d.set_window_size(1024, 900)
        for tr in range(3):
            d.get(B + "/compare/current"); time.sleep(2.5)
            opts = d.execute_script("return [...document.querySelectorAll('datalist:first-of-type option')].map(o => o.value).slice(0, 2)")
            d.execute_script(f"({SET})([0, arguments[0]]); ({SET})([1, arguments[1]])", opts[0], opts[1])
            end = time.time() + 12
            while time.time() < end and not ("a" in q(d.current_url) and "b" in q(d.current_url)): time.sleep(0.2)
            time.sleep(1)
            shown = d.execute_script(f"return ({SHOWN})()")
            ok(f"WebKit current: A then B with no wait keeps both (try {tr + 1})", "a" in q(d.current_url) and "b" in q(d.current_url) and "Not selected" not in shown, (d.current_url, shown))
    finally:
        d.quit()

print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
