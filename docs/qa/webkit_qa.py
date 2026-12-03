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

d.quit()
bad = res.count(False)
print(f"\n{len(res) - bad}/{len(res)} checks passed  (engine: WebKitGTK {os.popen("dpkg-query -W -f='${Version}' libwebkit2gtk-4.1-0 libwebkitgtk-6.0-4 2>/dev/null").read()})")
sys.exit(1 if bad else 0)
