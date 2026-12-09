"""Compare hero on phones: both sides keep the same structure whatever the names and photos (owner's iPhone, Dec 8 2026:
Coby White vs Taylor Hendricks -- Hendricks's two-line name pushed his portrait up, and at 320px the portrait was wider
than its column and cut off).

For long and accented real names (White/Hendricks, Gilgeous-Alexander/Antetokounmpo, Alexander-Walker/Porziņģis,
Dončić/Jokić), at 320/375/390/430 (touch): the two portraits are the same size and start at the same height; each sits
inside its own column; each name fits inside its column, isn't painted over and isn't broken inside a word; the
Style Match score is fully visible and not covered. At 1280/1440 the approved desktop hero is unchanged (320px portraits,
side by side with the names). Usage: python3 docs/qa/compare_mobile_qa.py [base]
"""
import sys
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
PAIRS = ["whiteco01_2026&b=hendrta01_2026", "gilgesh01_2026&b=antetgi01_2026", "alexani01_2026&b=porzikr01_2026", "doncilu01_2026&b=jokicni01_2026"]
GEOM = """() => { const out = { sides: [] };
  // see every painted layer, including ones that let taps through (pointer-events: none)
  const pe = []; document.querySelectorAll('*').forEach(el => { if (getComputedStyle(el).pointerEvents === 'none') { pe.push(el); el.style.setProperty('pointer-events', 'auto', 'important') } });
  for (const s of document.querySelectorAll('[data-compare-side]')) {
    const sr = s.getBoundingClientRect(); const ph = s.querySelector('[data-photo-player]').getBoundingClientRect();
    const h2 = s.querySelector('h2'); const r = document.createRange(); r.selectNodeContents(h2); const t = r.getBoundingClientRect();
    // what's painted at the middle of the name's first line
    const lines = [...r.getClientRects()]; const l0 = lines[0]; const at = document.elementsFromPoint(l0.left + l0.width / 2, (l0.top + l0.bottom) / 2);
    const firstPaint = at.find(e => e === h2 || h2.contains(e) || e.tagName === 'IMG' || (getComputedStyle(e).backgroundImage !== 'none' && !e.contains(h2)));
    const words = h2.textContent.trim().split(/\\s+/); let mid = false;
    const tn = [...h2.querySelectorAll('*')].concat([h2]).flatMap(e => [...e.childNodes]).find(n => n.nodeType === 3 && n.textContent.trim());
    if (tn) { let off = tn.textContent.indexOf(words[0]); for (const w0 of words) { for (const piece of w0.split(/(?<=-)/)) { const rr = document.createRange(); rr.setStart(tn, off); rr.setEnd(tn, off + piece.length); if (rr.getClientRects().length > 1) mid = true; off += piece.length } off += 1 } }
    out.sides.push({ side: s.dataset.compareSide, col: [sr.left, sr.right], photo: [ph.left, ph.top, ph.width, ph.height], name: [t.left, t.right, t.top, t.bottom], nameOnTop: !!firstPaint && (firstPaint === h2 || h2.contains(firstPaint)), mid }) }
  const ring = document.querySelector('.score-ring'); if (ring) { const rr = ring.getBoundingClientRect(); const c = document.elementFromPoint(rr.left + rr.width / 2, rr.top + rr.height / 2); out.ring = { box: [rr.left, rr.right], visible: rr.left >= 0 && rr.right <= innerWidth, own: !!c && (ring === c || ring.contains(c)) } }
  pe.forEach(el => el.style.removeProperty('pointer-events'));
  return out }"""

fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (320, 375, 390, 430, 1280, 1440):
        phone = w < 640
        ctx = b.new_context(viewport={"width": w, "height": 900}, is_mobile=phone, has_touch=phone); pg = ctx.new_page()
        for pair in PAIRS:
            pg.goto(f"{B}/compare?a={pair}", wait_until="load"); pg.wait_for_timeout(1500)
            pg.locator("[data-compare-side]").first.scroll_into_view_if_needed(); pg.wait_for_timeout(300)
            g = pg.evaluate(GEOM); a, bb = g["sides"]
            tag = f"{w}px {pair.split('&b=')[0]} vs {pair.split('&b=')[1]}"
            if phone:
                ok(f"{tag}: both portraits the same size, starting at the same height", abs(a["photo"][2] - bb["photo"][2]) < 1 and abs(a["photo"][3] - bb["photo"][3]) < 1 and abs(a["photo"][1] - bb["photo"][1]) < 1, (a["photo"], bb["photo"]))
                ok(f"{tag}: each portrait inside its own column", all(s["photo"][0] >= s["col"][0] - 0.5 and s["photo"][0] + s["photo"][2] <= s["col"][1] + 0.5 for s in (a, bb)), [(s["photo"], s["col"]) for s in (a, bb)])
            else:
                ok(f"{tag}: desktop hero unchanged (320px portraits)", abs(a["photo"][2] - 320) < 1 and abs(bb["photo"][2] - 320) < 1, (a["photo"], bb["photo"]))
            ok(f"{tag}: each name fits inside its column", all(s["name"][0] >= s["col"][0] - 0.5 and s["name"][1] <= s["col"][1] + 0.5 for s in (a, bb)), [(s["name"], s["col"]) for s in (a, bb)])
            ok(f"{tag}: names aren't painted over and don't break inside a word", all(s["nameOnTop"] and not s["mid"] for s in (a, bb)), [(s["nameOnTop"], s["mid"]) for s in (a, bb)])
            if "ring" in g: ok(f"{tag}: the Style Match score is fully visible and not covered", g["ring"]["visible"] and g["ring"]["own"], g["ring"])
        ctx.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
