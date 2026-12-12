"""Player names render in the right typeface, whole and unclipped (owner, Dec 8 2026: "DONČIĆ SCORES 41" drew Č and Ć from
a fallback font because the self-hosted display font only had Basic Latin).

Uses the browser's own record of which font drew each element's characters (DevTools CSS.getPlatformFontsForNode),
not DOM measurements: every element set in the display face (Anton) whose text has letters outside Basic Latin must
be drawn entirely in Anton. Also: no name's text box (font ascent to descent, which holds the accents) is cut by an
overflow-clipping ancestor; no long or hyphenated name overflows its box or breaks mid-word.
Pages: player profile, Compare, Career, Shot Profiles and the home page for accented, hyphenated, apostrophe and suffix
names; 320/390/1280/1440 and 200% text. Chromium (the DevTools protocol is Chromium-only); WebKit is checked visually.
Usage: python3 docs/qa/typography_qa.py [base]
"""
import json, sys
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
PAGES = ["/player/doncilu01/2026", "/player/jokicni01/2026", "/player/porzikr01/2026", "/player/vucevni01/2026", "/player/sengual01/2026",
         "/player/valanjo01/2026", "/player/gilgesh01/2026", "/player/alexani01/2026", "/player/russeda01/2026", "/player/jacksja02/2026",
         "/player/antetgi01/2026", "/compare?a=doncilu01_2026&b=jokicni01_2026", "/compare?a=porzikr01_2026&b=alexani01_2026",
         "/career/doncilu01", "/career/porzikr01", "/career/gilgesh01", "/shots?player=jokicni01&season=2026", "/"]
NAMES = ["Dončić", "Jokić", "Porziņģis", "Vučević", "Şengün", "Valančiūnas", "Gilgeous-Alexander", "Alexander-Walker", "D'Angelo", "Jackson Jr.", "Antetokounmpo"]

MARK = """() => { let i = 0; const out = [];
  for (const e of document.querySelectorAll('body *')) {
    if (!e.getClientRects().length || e.closest('.sr-only')) continue;
    const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('');
    if (!own.trim()) continue;
    const cs = getComputedStyle(e);
    if (!/anton/i.test(cs.fontFamily)) continue;
    const nonAscii = /[^\\x00-\\x7F]/.test(own.replace(/[\\u2018\\u2019\\u201C\\u201D\\u2013\\u2014\\u2026\\u00B7\\u2192\\u2190\\u00A0\\u2011]/g, ''));
    const named = __NAMES__.some(n => own.includes(n) || own.toUpperCase().includes(n.toUpperCase()));
    if (!nonAscii && !named) continue;
    if (e.closest('[data-photo-player]')) continue;  // a photo's initials placeholder (only when the photo can't load)
    e.setAttribute('data-typo-i', String(i));
    // text box (font ascent..descent) vs every clipping ancestor
    const r = document.createRange(); r.selectNodeContents(e); const tb = r.getBoundingClientRect();
    let clip = null; for (let a = e.parentElement; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.overflow !== 'visible' || s.overflowY !== 'visible' || s.overflowX !== 'visible') { const ar = a.getBoundingClientRect(); if (tb.top < ar.top - 1 || tb.bottom > ar.bottom + 1 || tb.left < ar.left - 1 || tb.right > ar.right + 1) { clip = a.tagName + '.' + String(a.className).slice(0, 40); break } } }
    const overflow = e.scrollWidth > e.clientWidth + 1 && cs.overflow !== 'visible';
    // a hyphenated or long name broken inside a word (a line break between two letters)
    const lines = r.getClientRects(); let midWord = false;
    if (lines.length > 1) { const t = own; for (const n of __NAMES__) { const idx = t.toUpperCase().indexOf(n.toUpperCase()); if (idx < 0) continue; const rr = document.createRange(); const tn = [...e.childNodes].find(x => x.nodeType === 3 && x.textContent.toUpperCase().includes(n.toUpperCase())); if (!tn) continue; const j = tn.textContent.toUpperCase().indexOf(n.toUpperCase()); const parts = n.split(/[ -]/); let off = j; for (const p of parts) { rr.setStart(tn, off); rr.setEnd(tn, off + p.length); if (rr.getClientRects().length > 1) midWord = true; off += p.length + 1 } } }
    // covered: another element (a photo, a card) painted on top of any part of the text box, accents included
    e.scrollIntoView({ block: 'center', behavior: 'instant' });
    let covered = null;
    // sample where each accented letter's accent is drawn (Anton: 0.08-0.3em below the text box's top; cedillas below)
    const pts = []; const fs = parseFloat(cs.fontSize);
    for (const tn of [...e.childNodes].filter(n => n.nodeType === 3)) for (let k = 0; k < tn.textContent.length; k++) {
      const ch = tn.textContent[k]; if (!/[^\x00-\x7F]/.test(ch) || /[\u2018\u2019\u00B7\u00A0\u2011]/.test(ch)) continue;
      const cr = document.createRange(); cr.setStart(tn, k); cr.setEnd(tn, k + 1); const q = cr.getBoundingClientRect(); if (!q.width) continue;
      const below = /[ŅņĢģŞşȘșŢţĻļĶķ]/.test(ch); pts.push([q.left + q.width / 2, below ? q.bottom - 0.12 * fs : q.top + 0.15 * fs]) }
    for (const [x, y] of pts) { if (y < 0 || y > innerHeight || covered) continue;
      const prev = []; document.querySelectorAll('*').forEach(el => { if (getComputedStyle(el).pointerEvents === 'none') { prev.push(el); el.style.setProperty('pointer-events', 'auto', 'important') } });
      const stack = document.elementsFromPoint(x, y); prev.forEach(el => el.style.removeProperty('pointer-events'));
      for (const top of stack) { if (top === e || e.contains(top)) break; if (top.contains(e)) continue;
        const ts = getComputedStyle(top);
        // another element's text paints only where its letters are (the middle of its line, not the line box's leading)
        const textHere = [...top.childNodes].some(n => { if (n.nodeType !== 3 || !n.textContent.trim()) return false; const rr = document.createRange(); rr.selectNodeContents(n); const f2 = parseFloat(ts.fontSize); return [...rr.getClientRects()].some(q => { const m = (q.top + q.bottom) / 2; return x >= q.left && x <= q.right && Math.abs(y - m) <= f2 * 0.45 }) });
        const paints = top.tagName === 'IMG' || top.tagName === 'svg' || (ts.backgroundColor !== 'rgba(0, 0, 0, 0)' && ts.backgroundColor !== 'transparent') || ts.backgroundImage !== 'none' || textHere;
        if (paints && +ts.opacity > 0.05 && ts.visibility !== 'hidden') { covered = top.tagName + '.' + String(top.className.baseVal ?? top.className).slice(0, 30) + ' over ' + e.textContent.trim().slice(0, 20); break } } }
    out.push({ i: i++, text: own.trim().slice(0, 50), clip, overflow, midWord, covered, size: cs.fontSize, transform: cs.textTransform, style: cs.fontStyle });
  } return out }""".replace("__NAMES__", json.dumps(NAMES))

fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:400]}"))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch()
    for w, zoom in ((320, 1), (390, 1), (1024, 1), (1200, 1), (1280, 1), (1353, 1), (1440, 1), (390, 2)):
        ctx = b.new_context(viewport={"width": w, "height": 900}); pg = ctx.new_page(); cdp = ctx.new_cdp_session(pg)
        cdp.send("DOM.enable"); cdp.send("CSS.enable")
        seen = 0
        for u in PAGES:
            pg.goto(B + u, wait_until="load"); pg.wait_for_timeout(1500)
            if zoom != 1: pg.evaluate(f"document.documentElement.style.fontSize = '{16 * zoom}px'"); pg.wait_for_timeout(300)
            pg.evaluate("document.fonts.ready")
            els = pg.evaluate(MARK)
            root = cdp.send("DOM.getDocument", {"depth": -1})["root"]["nodeId"]
            wrong = []
            for e in els:
                nid = cdp.send("DOM.querySelector", {"nodeId": root, "selector": f"[data-typo-i='{e['i']}']"})["nodeId"]
                fonts = cdp.send("CSS.getPlatformFontsForNode", {"nodeId": nid})["fonts"]
                other = [f["familyName"] for f in fonts if "anton" not in f["familyName"].lower() and f["glyphCount"] > 0]
                if other: wrong.append((e["text"], fonts))
            seen += len(els)
            tag = f"{w}px{' 200% text' if zoom != 1 else ''} {u}"
            ok(f"{tag}: every display-font name is drawn entirely in Anton ({len(els)} elements)", not wrong, wrong[:3])
            ok(f"{tag}: no name clipped (accents included) or overflowing its box", not [e for e in els if e["clip"] or e["overflow"]], [e for e in els if e["clip"] or e["overflow"]][:3])
            ok(f"{tag}: no hyphenated or long name broken inside a word", not [e for e in els if e["midWord"]], [e["text"] for e in els if e["midWord"]][:3])
            cov = [(e["text"], e["covered"]) for e in els if e["covered"]]
            ok(f"{tag}: nothing painted over any name (accents included)", not cov, cov[:3])
        ok(f"{w}px{' 200% text' if zoom != 1 else ''}: names with accents were actually checked", seen >= 10, seen)
        ctx.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
