"""Scoreboard cards: nothing overlaps, nothing important is cut off (owner / ChatGPT Work, Dec 8 2026: an NBA Cup label
overlapped the second team's score and was truncated).

Every game card on DNA Daily, across final, overtime, upcoming, NBA Cup and international (neutral-site) games, at phone,
tablet and desktop widths:
  - no two pieces of text in a card overlap (team, score, status, event label): bounding boxes of every text leaf;
  - the event label is shown in full (no ellipsis) on a row of its own, below both teams;
  - scores sit inside the card; the follow stars line up with their team rows.
Needs the fixture with event metadata and live statuses (docs/qa/court-dna-2/fallback/make_fixture_source.py, v6+), generated so
that its last final day is yesterday (DAYS = days from Oct 20 to today).
Usage: python3 docs/qa/scoreboard_qa.py [base]
"""
import sys
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100"
# fixture: Cup game every day, Mexico City every third day from Oct 20, OT finals on even days, last final Dec 5, Dec 6-8 upcoming
# Fixed past days (Cup, Mexico City, overtime finals) plus the fixture's live days, taken relative to today's league date
# (ET) so the suite doesn't drift with the calendar: today (in progress, postponed, past tip-off) and the next two days.
import datetime as _dt
try:
    from zoneinfo import ZoneInfo
    _today = _dt.datetime.now(ZoneInfo("America/New_York")).date()
except Exception:
    _today = _dt.date.today()
DATES = ["2026-10-20", "2026-10-22", "2026-11-06", "2026-11-07"] + [(_today + _dt.timedelta(days=k)).isoformat() for k in (-1, 0, 1, 2)]
WIDTHS = [320, 375, 390, 430, 768, 1280, 1353, 1440]

AUDIT = """() => [...document.querySelectorAll('[data-score-card]')].map(c => {
  const cr = c.getBoundingClientRect();
  const leaves = [...c.querySelectorAll('*')].filter(e => !e.children.length && e.textContent.trim() && e.getClientRects().length && !e.closest('.sr-only'));
  const over = [];
  for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
    const a = leaves[i].getBoundingClientRect(), b = leaves[j].getBoundingClientRect();
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) over.push(leaves[i].textContent.trim().slice(0, 16) + ' X ' + leaves[j].textContent.trim().slice(0, 16)) }
  const trunc = leaves.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 24));
  const scores = [...c.querySelectorAll('.text-2xl')].map(e => e.getBoundingClientRect());
  const outside = scores.filter(r => r.right > cr.right + 0.5 || r.left < cr.left - 0.5).length;
  const note = c.querySelector('[data-score-note]'); const teams = [...c.querySelectorAll('[data-score-team]')].map(e => e.getBoundingClientRect());
  const noteBelow = !note || teams.every(t => note.getBoundingClientRect().top >= t.bottom - 0.5);
  const stars = [...c.querySelectorAll('[data-score-stars] > *')].map(e => e.getBoundingClientRect());
  const starsAligned = !stars.length || stars.every((s, k) => teams[k] && Math.abs((s.top + s.bottom) / 2 - (teams[k].top + teams[k].bottom) / 2) < 6);
  // status readability (Dec 2026: "In progress (9:41 PM ET)" broke into several short lines): the status itself on one
  // line, any update time / caveat on its own line below (at most two lines)
  // lines of text: a new line only where the text drops by more than half a line (the status mark sits a few px off)
  const lines = (e) => { if (!e) return 0; const r = document.createRange(); r.selectNodeContents(e); const fs = parseFloat(getComputedStyle(e).fontSize);
    const mids = [...r.getClientRects()].filter(q => q.width > 1 && q.height > 1).map(q => (q.top + q.bottom) / 2).sort((x, y) => x - y);
    let n = mids.length ? 1 : 0; for (let i = 1; i < mids.length; i++) if (mids[i] - mids[i - 1] > fs * 0.6) n++; return n };
  const st = c.querySelector('[data-score-status]'), det = c.querySelector('[data-score-status-detail]');
  const statusLines = st ? lines(st) : lines(c.querySelector('.status-chip'));
  return { text: c.innerText.replace(/\\s+/g, ' ').slice(0, 80), hasNote: !!note || /Cup|Mexico/.test(c.innerText), over, trunc, outside, noteBelow, starsAligned, statusLines, detailLines: lines(det) };
})"""

fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:400]}"))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch()
    for w in WIDTHS:
        pg = b.new_page(viewport={"width": w, "height": 900})
        kinds = set()
        for d in DATES:
            pg.goto(f"{B}/daily/{d}", wait_until="load"); pg.wait_for_timeout(1500)
            cards = pg.evaluate(AUDIT)
            if not cards: ok(f"{w}px {d}: scoreboard has cards", False); continue
            for c in cards:
                t = c["text"]
                kinds |= {k for k, s in (("cup", "Cup"), ("international", "Mexico"), ("overtime", "OT"), ("upcoming", " ET"), ("final", "Final"), ("in progress", "In progress"), ("postponed", "Postponed"), ("pending result", "awaiting result")) if s in t}
            bad = [c for c in cards if c["over"] or c["outside"]]
            ok(f"{w}px {d}: no text overlaps in any of {len(cards)} cards; scores inside the card", not bad, [(c["text"], c["over"][:2]) for c in bad][:3])
            tr = [c for c in cards if c["trunc"]]
            ok(f"{w}px {d}: nothing truncated (event labels shown in full)", not tr, [(c["text"], c["trunc"]) for c in tr][:3])
            nb = [c for c in cards if c["hasNote"] and not c["noteBelow"]]
            ok(f"{w}px {d}: event labels sit on their own row below both teams", not nb, [c["text"] for c in nb][:3])
            sl = [c for c in cards if c["statusLines"] > 1 or c["detailLines"] > 2]
            ok(f"{w}px {d}: every status reads on one line (update time or caveat on its own line)", not sl, [(c["text"], c["statusLines"], c["detailLines"]) for c in sl][:3])
            sa = [c for c in cards if not c["starsAligned"]]
            ok(f"{w}px {d}: follow stars line up with their team rows", not sa, [c["text"] for c in sa][:3])
        ok(f"{w}px: covered final, overtime, upcoming, in-progress, postponed, pending-result, Cup and international games", {"cup", "international", "overtime", "upcoming", "final", "in progress", "postponed", "pending result"} <= kinds, kinds)
        pg.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
