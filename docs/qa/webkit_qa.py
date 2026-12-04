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
  out.rows = [...document.querySelectorAll('[data-standout-row]')].slice(0, 4).map(row => { window.scrollTo({top: row.getBoundingClientRect().top + scrollY - 300, behavior: 'instant'});
    const own = row.querySelector('a').getAttribute('href'); return [...row.cells].filter(td => td.getBoundingClientRect().width > 0).every(td => { const b = td.getBoundingClientRect(); return at(b.left + b.width / 2, b.top + b.height / 2) === own }) });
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

d.quit()
bad = res.count(False)
print(f"\n{len(res) - bad}/{len(res)} checks passed  (engine: WebKitGTK {os.popen("dpkg-query -W -f='${Version}' libwebkit2gtk-4.1-0 libwebkitgtk-6.0-4 2>/dev/null").read()})")
sys.exit(1 if bad else 0)
