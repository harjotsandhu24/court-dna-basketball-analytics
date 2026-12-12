"""WebKit (Safari's engine) pass over the main destinations, via WebKitGTK's WebDriver (WebKitWebDriver + Selenium).

Playwright's own WebKit and Firefox builds can't be downloaded in this environment (their CDN is blocked), so this runs
the system WebKitGTK engine under Xvfb:  xvfb-run -a python3 docs/qa/webkit_qa.py
WebKitGTK windows can't be narrower than about 450 CSS px, so phone widths (320-430) are covered by the Chromium suites;
this checks layout (no horizontal overflow, nothing past the edge), rendering of every destination, and the key
interactions in a second engine.
"""
import json, os, re, sys, time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select, WebDriverWait
from selenium.webdriver.webkitgtk.options import Options

B = os.environ.get("QA_BASE", "http://localhost:3100")
res = []
def ok(name, cond, detail=""):
    res.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name + ("" if cond else f" -- {str(detail)[:300]}"), flush=True)

o = Options(); o.add_argument("--automation")
d = webdriver.WebKitGTK(options=o)
wait = WebDriverWait(d, 30)
LONG5 = {"v": 1, "slots": [{"id": "prospol01", "season": 2026}, {"id": "gilgesh01", "season": 2026}, {"id": "luwawti01", "season": 2019}, {"id": "abdursh01", "season": 2001}, {"id": "antetgi01", "season": 2020}]}

CHECK = """
const vw = document.documentElement.clientWidth, bad = [];
const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
const clipped = e => { for (let a = e; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) return true; } return false; };
for (let n = tw.nextNode(); n; n = tw.nextNode()) {
  if (!n.textContent.trim()) continue; const e = n.parentElement; if (!e || clipped(e)) continue;
  const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'fixed' || e.closest('[aria-hidden=true],.sr-only')) continue;
  const r = document.createRange(); r.selectNodeContents(n);
  for (const q of r.getClientRects()) if (q.width && (q.right > vw + 1 || q.left < -1)) { bad.push(n.textContent.trim().slice(0, 30)); break; }
}
return { sw: document.documentElement.scrollWidth, vw, bad: bad.slice(0, 4), err: !!document.querySelector('[data-error-boundary]') || /Something went wrong/.test(document.body.innerText) };
"""

def load(path, ready_css, lineup=None):
    d.get(B + "/credits")
    if lineup is not None: d.execute_script("localStorage.setItem('courtdna.lineup.v1', arguments[0])", json.dumps(lineup))
    d.get(B + path)
    wait.until(lambda x: x.find_elements(By.CSS_SELECTOR, ready_css))
    time.sleep(1.2)

PAGES = [("/", "[data-story], main h1"), ("/compare?a=abdursh01_2001&b=kiddja01_2002", "[data-style-match]"), ("/galaxy?season=2016&player=curryst01", "[data-testid=map-selected]"),
         ("/career/kiddja01", "main h1"), ("/shots?player=lillada01&season=2020", "[data-shots-court]"), ("/build-a-five", "[data-spot-name]"),
         ("/player/kiddja01/2002", "[data-testid=season-picker]"), ("/methodology", "#style-match-scale"), ("/credits", "#cr-logos")]

for w in [1440, 1024, 768, 470]:
    d.set_window_size(w, 900)
    for path, css in PAGES:
        try:
            load(path, css, LONG5 if "build" in path else None)
            r = d.execute_script(CHECK)
            ok(f"[webkit {d.execute_script('return innerWidth')}] {path}: renders, no horizontal overflow, no text off the edge", r["sw"] <= r["vw"] + 1 and not r["bad"] and not r["err"], r)
        except Exception as e:
            ok(f"[webkit {w}] {path}: renders", False, repr(e)[:200])

# Key interactions in WebKit
d.set_window_size(1440, 900)
load("/compare?a=abdursh01_2001&b=kiddja01_2002", "[data-compare-season=b]")
band = d.find_element(By.CSS_SELECTOR, "[data-style-match-band]").text
ok("[webkit] Style Match shows its plain-language description", band in ("Very similar styles", "Similar styles", "Some similarities, some differences", "Different playing styles"), band)
Select(d.find_element(By.CSS_SELECTOR, "[data-compare-season=b]")).select_by_value("2003")
wait.until(lambda x: "b=kiddja01_2003" in x.current_url)
ok("[webkit] changing a season on Compare updates the comparison", "a=abdursh01_2001" in d.current_url, d.current_url)

load("/build-a-five", "[data-spot-name]", LONG5)
names = [e.text for e in d.find_elements(By.CSS_SELECTOR, "[data-spot-name]")]
clip = d.execute_script("return [...document.querySelectorAll('[data-spot-name]')].some(n => n.scrollHeight > n.clientHeight + 1)")
ok("[webkit] Build a Five shows all five full names unclipped", len(names) == 5 and not clip, names)
wait.until(lambda x: len(x.find_elements(By.CSS_SELECTOR, "[data-testid=sim-lineup-summary] li")) == 5)
ok("[webkit] the simulator lists the five player-seasons", True)

load("/shots?player=lillada01&season=2020", "[data-shots-court]")
wait.until(lambda x: x.find_elements(By.CSS_SELECTOR, "[data-testid=shot-dots] path[data-kind=made]"))
ok("[webkit] Shot Profiles draws the shots", True)

load("/galaxy?season=2016&player=curryst01", "[data-testid=map-selected]")
try:
    wait.until(lambda x: "Curry" in x.find_element(By.CSS_SELECTOR, "[data-testid=map-selected]").get_attribute("textContent"))
    ok("[webkit] Player Map selects the player from the link", True)
except Exception as e:
    ok("[webkit] Player Map selects the player from the link", False, d.find_element(By.CSS_SELECTOR, "[data-testid=map-selected]").get_attribute("textContent")[:120])

# ---------- Hit testing (Dec 3 2026): what a tap actually reaches in WebKit ----------
# iPhone Safari couldn't open games: a stretched row link inside <tr class="relative"> (WebKit doesn't let a table row
# contain it) covered the page. Chromium hit-tests the same page correctly, so this check only means something here.
HIT = """const at = (x, y) => { const e = document.elementFromPoint(x, y); return e ? (e.closest('a')?.getAttribute('href') || e.tagName) : null };
  const out = {}; const c = document.querySelector('[data-score-card]'); c.scrollIntoView({block: 'center', behavior: 'instant'});
  let r = c.getBoundingClientRect(); out.card = at(r.left + r.width / 2, r.top + r.height / 2); out.cardHref = c.querySelector('a').getAttribute('href');
  // Below 640px the standouts are stacked entries (Dec 11); every visible part of an entry must open its game too.
  const units = [...document.querySelectorAll('[data-standout-row], [data-standout-card]')].filter(e => e.getBoundingClientRect().height > 0);
  out.rows = units.slice(0, 4).map(row => { window.scrollTo({top: row.getBoundingClientRect().top + scrollY - 300, behavior: 'instant'});
    const own = row.querySelector('a').getAttribute('href'); const parts = row.cells ? [...row.cells] : [...row.children];
    return parts.filter(td => td.getBoundingClientRect().width > 0).every(td => { const b = td.getBoundingClientRect(); return at(b.left + b.width / 2, b.top + b.height / 2) === own }) });
  window.scrollTo({top: 0, behavior: 'instant'}); const h = document.querySelector('h1').getBoundingClientRect(); out.headline = at(h.left + 4, h.top + h.height / 2);
  // every stretched link must attach to its own card/row, never to the page
  out.loose = [...document.querySelectorAll('.ix-hit')].filter(a => { let p = a.parentElement; while (p && p !== document.body) { const cs = getComputedStyle(p); if (cs.position !== 'static' || cs.transform !== 'none') break; p = p.parentElement } return !p || p === document.body }).map(a => a.getAttribute('href'));
  return out"""
for w in [470, 1024]:
    d.set_window_size(w, 900)
    for path in ["/daily/2026-12-04", "/"]:
        d.get(B + path); time.sleep(2.5)
        h = d.execute_script("return (() => {" + HIT + "})()")
        ok(f"[webkit {w}] {path}: a tap on a game card reaches that game", h["card"] == h["cardHref"], h)
        ok(f"[webkit {w}] {path}: every visible cell of a standout row opens that row's game", h["rows"] and all(h["rows"]), h["rows"])
        ok(f"[webkit {w}] {path}: the page headline isn't covered by a link", h["headline"] == "H1", h["headline"])
        ok(f"[webkit {w}] {path}: no stretched link attaches to the whole page", not h["loose"], h["loose"])
    # a real click through WebDriver on the card opens the game
    d.get(B + "/daily/2026-12-04"); time.sleep(2.5)
    card = d.find_element(By.CSS_SELECTOR, "[data-score-card] a[data-game-link]"); href = card.get_attribute("href")
    d.execute_script("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'})", card); time.sleep(0.3)
    card.click(); time.sleep(2.5)
    ok(f"[webkit {w}] clicking a scheduled game card opens its preview", d.current_url == href, d.current_url)
    # navigation opens at the top; Back restores
    d.get(B + "/"); time.sleep(2.5); d.execute_script("window.scrollTo({top: 4000, behavior: 'instant'})"); time.sleep(0.5)
    link = d.find_element(By.CSS_SELECTOR, 'main a[href^="/compare?"]'); d.execute_script("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'})", link); time.sleep(0.4)
    y0 = d.execute_script("return scrollY"); link.click(); time.sleep(0.5)
    ok(f"[webkit {w}] a link opens the next page at the top", d.execute_script("return scrollY") < 5)
    d.back(); time.sleep(2.5)
    ok(f"[webkit {w}] Back restores the position", abs(d.execute_script("return scrollY") - y0) < 40, [y0, d.execute_script("return scrollY")])
d.set_window_size(1440, 900)

# ---------- Round 3 (Dec 7): search panel, Shot Profile input precedence, portrait mask ----------
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.keys import Keys
for w in (470, 1024):
    d.set_window_size(w, 760)
    d.get(B + "/methodology"); time.sleep(2.5)
    d.execute_script("window.scrollTo({top: 900, behavior: 'instant'})"); time.sleep(0.4)
    d.find_element(By.CSS_SELECTOR, 'button[aria-controls="site-search"]').click(); time.sleep(0.5)
    inp = d.find_element(By.CSS_SELECTOR, "#site-search input[role=combobox]"); inp.send_keys("Damian"); time.sleep(1.2)
    g = d.execute_script("""const h = document.querySelector('header').getBoundingClientRect(), i = document.querySelector('#site-search input[role=combobox]').getBoundingClientRect(), l = document.querySelector('#site-search [role=listbox]').getBoundingClientRect();
      const opts = [...document.querySelectorAll('#site-search [role=option]')].map(o => { const r = o.getBoundingClientRect(); return [o.innerText.split(String.fromCharCode(10))[0], r.bottom <= l.bottom + 1 && document.elementFromPoint(r.left + 20, r.top + r.height / 2)?.closest('[role=option]') === o] });
      return { inputTop: i.top, headerBottom: h.bottom, listBottom: l.bottom, vh: innerHeight, opts }""")
    vis = {n for n, v in g["opts"] if v}
    ok(f"[webkit {w}] search 'Damian': Damian Jones and Damian Lillard both visible and hittable, input below the header", {"Damian Jones", "Damian Lillard"} <= vis and g["inputTop"] >= g["headerBottom"] and g["listBottom"] <= g["vh"], g)
    inp.send_keys(Keys.ESCAPE); time.sleep(0.5)
    ok(f"[webkit {w}] Escape closes search, keeps the scroll position, focus on the search button",
       not d.find_elements(By.CSS_SELECTOR, "#site-search") and d.execute_script("return scrollY") == 900 and d.execute_script("return document.activeElement?.getAttribute('aria-controls')") == "site-search")
    d.find_element(By.CSS_SELECTOR, 'button[aria-controls="site-search"]').click(); time.sleep(0.5)
    d.find_element(By.CSS_SELECTOR, "#site-search input[role=combobox]").send_keys("Damian"); time.sleep(1.2)
    d.find_element(By.XPATH, "//*[@id='site-search']//*[@role='option'][contains(., 'Damian Lillard')]").click(); time.sleep(2.5)
    ok(f"[webkit {w}] clicking Damian Lillard opens his page at the top", "/player/lillada01/" in d.current_url and d.execute_script("return scrollY") < 5, d.current_url)
# Shot Profile: keyboard focus on the zone before Deep threes, mouse resting over the rim, then Tab + Enter
d.set_window_size(1280, 900)
d.get(B + "/player/lillada01/2020"); time.sleep(3)
d.execute_script("document.querySelector('[data-zone=x0_3]').ownerSVGElement.scrollIntoView({block: 'center', behavior: 'instant'})"); time.sleep(0.4)
d.execute_script("document.querySelector('[data-zone=x3p]').focus()")
d.find_element(By.CSS_SELECTOR, "[data-zone=x3p]").send_keys(Keys.TAB); time.sleep(0.2)          # keyboard focus on Deep threes
ActionChains(d).move_to_element(d.find_element(By.CSS_SELECTOR, "[data-zone=x0_3]")).perform(); time.sleep(0.4)   # mouse comes to rest over Rim
d.find_element(By.CSS_SELECTOR, "[data-zone=x3d]").send_keys(Keys.ENTER); time.sleep(0.5)       # Enter on the focused Deep threes
st = d.execute_script("""const tip = document.querySelector('[data-testid=zone-tooltip]'); const desc = document.querySelector('[data-zone][aria-describedby]');
  return { sel: document.querySelector('[data-selected-zone]')?.getAttribute('data-selected-zone'), tip: tip && getComputedStyle(tip).visibility !== 'hidden' ? tip.innerText : null, described: desc?.getAttribute('data-zone') }""")
ok("[webkit] Shot Profile: mouse over Rim, keyboard picks Deep threes: selection, tooltip and description all Deep threes",
   st["sel"] == "x3d" and st["described"] == "x3d" and "Deep threes" in (st["tip"] or ""), st)
# Portrait mask (Safari uses -webkit-mask-image)
d.set_window_size(470, 900); d.get(B + "/daily/2026-12-01"); time.sleep(2.5)
mk = d.execute_script("const e = document.querySelector('.story-photo [data-photo-player]'); const cs = getComputedStyle(e); return (cs.webkitMaskImage || '') + ' ' + (cs.maskImage || '')")
ok("[webkit 470] the story portrait fades into the card (mask applied in WebKit)", "gradient" in mk, mk)
# Team logos (Dec 7): narrow = badge beside the team/season line and nothing behind the portrait; wide = beside the head
LOGOJS = """const out = []; for (const ph of document.querySelectorAll('[data-photo-team]')) { const r = ph.getBoundingClientRect(); if (!r.width) continue;
  const lg = ph.querySelector('[data-portrait-logo]'); const shown = lg && getComputedStyle(lg).display !== 'none'; const lr = shown ? lg.getBoundingClientRect() : null;
  out.push({ id: ph.getAttribute('data-photo-player'), size: Math.round(r.width), behind: !!shown, inStrip: !lr || ((lg.dataset.portraitLogoSide === 'right' ? r.right - lr.right <= r.width * 0.05 : lr.left - r.left <= r.width * 0.05) && lr.top - r.top <= r.height * 0.08) }) } return out"""
for w in (470, 1280):
    d.set_window_size(w, 900)
    for path in ("/", "/player/kiddja01/2002", "/compare?a=jamesle01_2009&b=wadedw01_2009"):
        d.get(B + path); time.sleep(3)
        lres = d.execute_script(LOGOJS)
        if w < 640:
            badges = d.execute_script("return document.querySelectorAll('[data-team-logo]').length")
            ok(f"[webkit {w}] {path}: no logo behind portraits, team badges plresent", lres and not any(x["behind"] for x in lres) and badges > 0, (lres[:3], badges))
        else:
            ok(f"[webkit {w}] {path}: every logo in its frame's upper corner on its side, none in frames under 200px", all(x["inStrip"] for x in lres) and not any(x["behind"] and x["size"] < 199.5 for x in lres), [x for x in lres if not x["inStrip"] or (x["behind"] and x["size"] < 96)][:3])
d.set_window_size(1440, 900)

# ---- Phase 2 in WebKit: shared PPG axis, Playing Style bars, player-specific season lists ----
CAREER = json.load(open(os.path.join(os.path.dirname(__file__), "..", "..", "public", "data", "career", "curryst01.json")))
# Phase 2 review: Career Explorer also shows seasons he played under 250 minutes (Curry 2019-20, box score only).
CAREER = sorted(CAREER + json.load(open(os.path.join(os.path.dirname(__file__), "..", "..", "public", "data", "career_basic", "curryst01.json"))), key=lambda r: r["season"])
for w in (470, 1024, 1440):
    d.set_window_size(w, 900)
    d.get(B + "/career/curryst01"); time.sleep(3)
    s = d.execute_script("""const max = Number(document.querySelector('[data-ppg-max]').dataset.ppgMax); const ph = document.querySelector('[data-ppg-bar] > span').getBoundingClientRect().height;
      return { max, ticks: [...document.querySelectorAll('[data-ppg-tick]')].map(t => Number(t.dataset.ppgTick)), bars: [...document.querySelectorAll('[data-ppg-bar]')].map(b => { const f = b.querySelector('[data-ppg-fill]'); return { v: Number(b.dataset.ppgValue), h: f.getBoundingClientRect().height, ph } }), sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }""")
    ok(f"[webkit {w}] Career: 0-40 PPG axis, each bar its season's PPG on that shared scale", s["ticks"] == [0, 10, 20, 30, 40] and [x["v"] for x in s["bars"]] == [r["basic"]["pts"] for r in CAREER] and all(abs(x["h"] - x["v"] / s["max"] * x["ph"]) <= 1.01 for x in s["bars"]), s["bars"][:2])
    rows = d.execute_script("""return [...document.querySelectorAll('[data-testid=career-style] [data-style-row]')].map(r => { const t = r.querySelector('[data-style-track]').getBoundingClientRect(); const f = r.querySelector('[data-style-fill]'); const m = r.querySelector('[data-style-median]').getBoundingClientRect();
      return { v: Number(r.dataset.styleValue), fw: f ? f.getBoundingClientRect().width : 0, w: t.width, mid: (m.left - t.left) / t.width } })""")
    ok(f"[webkit {w}] Career: seven Playing Style bars, fills on the 0-100 track, middle line at 50", len(rows) == 7 and all(abs(x["fw"] - x["v"] / 100 * x["w"]) <= 1.01 and abs(x["mid"] - 0.5) < 0.01 for x in rows), rows[:2])
    ok(f"[webkit {w}] Career: no sideways page scroll", s["sw"] <= s["vw"] + 1, s["sw"])
    d.get(B + "/player/gilgesh01/2026"); time.sleep(3)
    g = d.execute_script("""const h = document.querySelector('[data-profile-header]').getBoundingClientRect(); const st = document.querySelector('[data-profile-style]').getBoundingClientRect(); const n = document.querySelector('h1');
      return { gap: st.top - h.bottom, side: st.left >= h.right - 1, rows: document.querySelectorAll('[data-testid=profile-style] [data-style-row]').length, fit: n.scrollWidth <= n.clientWidth + 1, sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }""")
    ok(f"[webkit {w}] Profile (Gilgeous-Alexander): bars beside or right under the header, name fits, no sideways scroll", g["rows"] == 7 and (g["side"] or 0 <= g["gap"] <= 48) and g["fit"] and g["sw"] <= g["vw"] + 1, g)
    d.get(B + "/galaxy?player=onealsh01"); time.sleep(4)
    opts = d.execute_script("const s = document.querySelector('select[aria-label=Season]'); return s ? [...s.options].map(o => o.value) : null")
    ok(f"[webkit {w}] Player Map: O'Neal's Season list is 1996-97 to 2010-11 only", opts == [str(y) for y in range(2011, 1996, -1)], opts)
d.set_window_size(1440, 900)

# ---- Phase 2 review in WebKit: the timeline scrolls and holds, baseline and archetype explanation ----
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.actions.wheel_input import ScrollOrigin
BMK = json.load(open(os.path.join(os.path.dirname(__file__), "..", "..", "public", "data", "season_benchmarks.json")))
for w in (470, 1024):
    d.set_window_size(w, 900)
    for pid in ("curryst01", "jamesle01"):
        d.get(B + f"/career/{pid}"); time.sleep(3)
        d.execute_script("document.querySelector('[data-ppg-scroller]').scrollIntoView({block:'center'}); const s = document.querySelector('[data-ppg-scroller]'); window.__log = []; s.addEventListener('scroll', () => window.__log.push(s.scrollLeft));"); time.sleep(0.4)
        el = d.find_element(By.CSS_SELECTOR, "[data-ppg-scroller]")
        start, mx = d.execute_script("return [arguments[0].scrollLeft, arguments[0].scrollWidth - arguments[0].clientWidth]", el)
        if mx <= 0:
            ok(f"[webkit {w}] {pid}: the whole timeline fits", True); continue
        # reset_actions: WebKitGTK's driver only delivers the first wheel gesture of a session otherwise.
        ac = ActionChains(d); ac.scroll_from_origin(ScrollOrigin.from_element(el), -250, 0).perform(); ac.reset_actions(); time.sleep(1.2)
        after, log = d.execute_script("return [arguments[0].scrollLeft, window.__log]", el)
        ok(f"[webkit {w}] {pid}: scrolling the timeline moves it and it stays (no snap-back)", start - after >= min(200, start - 1) and all(c <= a + 0.5 for a, c in zip(log, log[1:])), (start, after, log[:12]))
        marks = d.execute_script("""const max = Number(document.querySelector('[data-ppg-max]').dataset.ppgMax);
          return [...document.querySelectorAll('[data-ppg-bar]')].map(b => { const pr = b.querySelector('span').getBoundingClientRect(); const m = b.querySelector('[data-ppg-baseline-mark]').getBoundingClientRect();
            return { s: b.dataset.ppgBar, h: pr.bottom - (m.top + m.height / 2), ph: pr.height, max } })""")
        ok(f"[webkit {w}] {pid}: each season's marker sits at its eligible-player average PPG", all(abs(x["h"] - BMK[x["s"]]["mean_ppg"] / x["max"] * x["ph"]) <= 1.5 for x in marks), marks[:2])
    d.get(B + "/career/jamesle01?season=2013"); time.sleep(3)
    t = d.execute_script("const c = document.querySelector('[data-career-archetype]'); return c ? [c.dataset.careerArchetype, c.innerText] : null")
    ok(f"[webkit {w}] LeBron 2012-13: Interior Scorer, with the plain reason, real stats and the change from 2011-12", t and t[0] == "Interior Scorer" and "A big man who" in t[1] and "New role: he was" in t[1] and "How this was decided" in t[1], t)
    d.get(B + "/career/curryst01?season=2020"); time.sleep(3)
    ok(f"[webkit {w}] Curry 2019-20: in the timeline (5 games), box score only", d.execute_script("return !!document.querySelector('[data-career-archetype=none]') && document.querySelector('[data-career-ppg]').textContent === '20.8'"))
d.set_window_size(1440, 900)

d.quit()
bad = res.count(False)
print(f"\n{len(res) - bad}/{len(res)} checks passed  (engine: WebKitGTK {os.popen("dpkg-query -W -f='${Version}' libwebkit2gtk-4.1-0 libwebkitgtk-6.0-4 2>/dev/null").read()})")
sys.exit(1 if bad else 0)
