"""Career Explorer's scoring timeline and the Playing Style bars (Phase 2).

Career Explorer, against each player's own career file:
  - every PPG bar is that season's points per game (same value as before), drawn on ONE shared zero-based scale:
    the bar's height over the plot height equals pts / axis max (within a pixel), the axis is round, labelled,
    starts at 0 and never clips his best season, and the gridlines sit exactly at the tick values;
  - the small radar shapes are gone; picking a season (click, tap, keyboard) moves the orange highlight and updates
    the selected-season panel, whose PPG and seven Playing Style values are that season's stored numbers.
Playing Style bars (profile, career panel):
  - seven rows, each value the stored percentile, each fill = value% of its track, the dashed middle line at 50%;
  - the scale and reference group are stated; nothing radar-shaped is left on the profile or Compare.
Layout at 320/375/390/430/768/1024/1280/1353/1440: no sideways page scroll, names not clipped, and on phones the
portrait/name header is followed directly by the bars (no large gap, portrait not stranded below).
Usage: python3 docs/qa/style_qa.py [base]
"""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
ROOT = Path(__file__).resolve().parents[2]
def career(pid): return json.loads((ROOT / f"public/data/career/{pid}.json").read_text())
def timeline(pid):
    """Analytics seasons plus seasons played under 250 minutes (box score only), as Career Explorer shows them."""
    bp = ROOT / f"public/data/career_basic/{pid}.json"
    extra = json.loads(bp.read_text()) if bp.exists() else []
    return sorted(career(pid) + extra, key=lambda r: r["season"])
fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

CAREERS = ["curryst01", "onealsh01", "jordami01", "jamesle01", "wembavi01", "rosede01"]
PROFILES = [("curryst01", 2016), ("hendrta01", 2026), ("antetgi01", 2026), ("gilgesh01", 2026), ("demineg01", 2026), ("onealsh01", 2000)]
WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1353, 1440]

BARS = """() => { const plot = document.querySelector('[data-ppg-bar] > span'); const ph = plot.getBoundingClientRect().height;
  const max = Number(document.querySelector('[data-ppg-max]').dataset.ppgMax);
  const bars = [...document.querySelectorAll('[data-ppg-bar]')].map(b => { const f = b.querySelector('[data-ppg-fill]');
    return { season: Number(b.dataset.ppgBar), v: b.dataset.ppgValue === '' ? null : Number(b.dataset.ppgValue), h: f ? f.getBoundingClientRect().height : 0,
             on: b.getAttribute('aria-pressed') === 'true', orange: f ? getComputedStyle(f).backgroundColor : '' } });
  const plotBox = document.querySelector('[data-ppg-axis] > div').getBoundingClientRect();
  const ticks = [...document.querySelectorAll('[data-ppg-tick]')].map(t => { const r = t.getBoundingClientRect(); return { v: Number(t.dataset.ppgTick), y: r.top + r.height / 2 } });
  const base = plot.getBoundingClientRect().bottom;
  return { ph, max, bars, ticks, base, plotTop: plotBox.top, plotBottom: plotBox.bottom, axisTitle: document.querySelector('[data-ppg-chart]').innerText.includes('Points per game'),
           prints: document.querySelectorAll('[data-ppg-chart] svg').length } }"""

ROWS = """(sel) => [...document.querySelectorAll(sel + ' [data-style-row]')].map(r => { const t = r.querySelector('[data-style-track]').getBoundingClientRect();
  const f = r.querySelector('[data-style-fill]'); const m = r.querySelector('[data-style-median]').getBoundingClientRect();
  return { dim: r.dataset.styleRow, v: r.dataset.styleValue === '' ? null : Number(r.dataset.styleValue), w: t.width, fw: f ? f.getBoundingClientRect().width : 0, mid: (m.left - t.left) / t.width, text: r.innerText } })"""

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce"); pg = ctx.new_page()
    # ---------------- Career Explorer ----------------
    for pid in CAREERS:
        c = timeline(pid); name = career(pid)[0]["player"]
        pg.goto(f"{B}/career/{pid}", wait_until="load"); pg.wait_for_selector("[data-ppg-bar]"); pg.wait_for_timeout(600)
        s = pg.evaluate(BARS)
        ok(f"{name}: one bar per season on record, each showing that season's PPG", [x["season"] for x in s["bars"]] == [r["season"] for r in c] and all(x["v"] == r["basic"]["pts"] for x, r in zip(s["bars"], c)), s["bars"][:3])
        best = max(r["basic"]["pts"] or 0 for r in c)
        ok(f"{name}: the axis starts at 0, is round, and its top ({s['max']}) is at or above his best season ({best})", s["ticks"][0]["v"] == 0 and s["ticks"][-1]["v"] == s["max"] and s["max"] >= best and len(s["ticks"]) <= 6, s["ticks"])
        bad = [x for x in s["bars"] if x["v"] is not None and abs(x["h"] - x["v"] / s["max"] * s["ph"]) > 1.01]
        ok(f"{name}: every bar's height is its PPG on the same shared scale (±1px)", not bad, bad[:3])
        tick_bad = [t for t in s["ticks"] if abs(t["y"] - (s["plotBottom"] - t["v"] / s["max"] * (s["plotBottom"] - s["plotTop"]))) > 1.5]
        ok(f"{name}: axis labels sit at their values", not tick_bad, tick_bad[:3])
        ok(f"{name}: the chart is labelled 'Points per game' and has no radar shapes", s["axisTitle"] and s["prints"] == 0, s["prints"])
        on = [x for x in s["bars"] if x["on"]]
        ok(f"{name}: opens on his latest season, highlighted in orange", len(on) == 1 and on[0]["season"] == c[-1]["season"] and on[0]["orange"].startswith("rgb(255, 138, 61"), on)
    # interaction and the selected-season panel (Curry)
    c = career("curryst01")
    pg.goto(f"{B}/career/curryst01", wait_until="load"); pg.wait_for_selector("[data-ppg-bar]")
    pg.locator("[data-ppg-bar='2016']").click(); pg.wait_for_timeout(400)
    r16 = next(r for r in c if r["season"] == 2016)
    panel = pg.locator("[data-career-season]")
    ok("click 2015-16: the panel shows 2015-16 and his 30.1 PPG", panel.get_attribute("data-career-season") == "2016" and pg.locator("[data-career-ppg]").inner_text() == f"{r16['basic']['pts']:.1f}")
    rows = pg.evaluate(ROWS, "[data-testid=career-style]")
    ok("the panel's seven Playing Style values are 2015-16's stored percentiles", len(rows) == 7 and all(x["v"] == r16["traits"][x["dim"]] for x in rows), rows[:2])
    ok("the panel says what changed since 2014-15 (PPG 23.8 → 30.1)", "since 2014-15" in panel.inner_text().lower() and "23.8 → 30.1" in panel.inner_text(), panel.inner_text()[:300])
    pg.locator("[data-ppg-bar='2016']").focus(); pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(300)
    ok("keyboard: Arrow Right moves to 2016-17", panel.get_attribute("data-career-season") == "2017")
    for _ in range(3): pg.keyboard.press("ArrowRight")
    pg.wait_for_timeout(300)
    # Phase 2 review: 2019-20 (5 games) is a season he played, so it's in the timeline, box score only.
    ok("keyboard: three more steps reach 2019-20, shown as 5 games with no archetype (under 250 minutes)", panel.get_attribute("data-career-season") == "2020" and pg.locator("[data-career-archetype=none]").count() == 1 and "5 games" in panel.inner_text() and pg.locator("[data-career-ppg]").inner_text() == "20.8", panel.inner_text()[:300])
    pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(300)
    ok("keyboard: 2020-21 compares with 2018-19 and says 2019-20 had too few minutes", panel.get_attribute("data-career-season") == "2021" and "2019-20 had too few minutes" in panel.inner_text().lower().replace("2019-20 had", "2019-20 had"), panel.inner_text()[-400:])
    pg.goto(f"{B}/career/onealsh01", wait_until="load"); pg.wait_for_selector("[data-ppg-bar]")
    ok("O'Neal: the header says the data starts in 1996-97 (his career began earlier)", "data starts in 1996-97" in pg.locator("[data-career-span]").inner_text())
    pg.locator("[data-ppg-bar='1997']").click(); pg.wait_for_timeout(300)
    ok("O'Neal 1996-97: no invented comparison for his first season in the data", pg.locator("[data-career-change=first]").count() == 1)

    # ---------------- Playing Style on profiles ----------------
    for pid, yr in PROFILES:
        rec = next(r for r in career(pid) if r["season"] == yr)
        pg.goto(f"{B}/player/{pid}/{yr}", wait_until="load"); pg.wait_for_selector("[data-testid=profile-style] [data-style-row]"); pg.wait_for_timeout(500)
        rows = pg.evaluate(ROWS, "[data-testid=profile-style]")
        ok(f"{rec['player']} {rec['season_label']}: seven rows with the stored percentiles", len(rows) == 7 and all(x["v"] == rec["traits"][x["dim"]] for x in rows), [(x["dim"], x["v"]) for x in rows])
        badw = [x for x in rows if x["v"] is not None and abs(x["fw"] - x["v"] / 100 * x["w"]) > 1.01]
        ok(f"{rec['player']}: each bar's fill is its value on the 0-100 track (±1px)", not badw, badw[:2])
        ok(f"{rec['player']}: the dashed middle line is at the 50th percentile on every row", all(abs(x["mid"] - 0.5) < 0.01 for x in rows), [x["mid"] for x in rows])
        ref = pg.locator("[data-testid=profile-style] [data-style-reference]").inner_text()
        ok(f"{rec['player']}: a short key: the comparison group once, the tap hint, tendencies not quality", "eligible players" in ref and "Tap a category for his numbers" in ref and "not better" in ref and len(ref) < 200, ref)
        ok(f"{rec['player']}: no figures under the bars until a category is tapped", pg.locator("[data-testid=profile-style] [data-stat-row]").count() == 0)
        # Under each bar: the rating's measured inputs, his value, the recomputed eligible-player average, the recounted rank
        INPUTS = {"Scoring": ["usg", "pts100"], "Efficiency": ["ts"], "Playmaking": ["ast_pct", "tov_pct"], "Rebounding": ["trb_pct"], "Defensive Activity": ["stl_pct", "blk_pct"], "Rim Pressure": ["rim", "ftr"], "Perimeter Profile": ["three", "dist"]}
        FMT = {"usg": lambda v: f"{v:.1f}%", "pts100": lambda v: f"{v:.1f}", "ts": lambda v: f"{v*100:.1f}%", "ast_pct": lambda v: f"{v:.1f}%", "tov_pct": lambda v: f"{v:.1f}%", "trb_pct": lambda v: f"{v:.1f}%", "stl_pct": lambda v: f"{v:.1f}%", "blk_pct": lambda v: f"{v:.1f}%", "rim": lambda v: f"{round(v*100+1e-9)}%", "ftr": lambda v: f"{v*10:.1f}", "three": lambda v: f"{round(v*100+1e-9)}%", "dist": lambda v: f"{v:.1f} ft"}
        recs = json.loads((ROOT / f"public/data/seasons/{yr}.json").read_text())
        elig = [o["player_id"] for o in recs if o["mp"] >= 500 and o["g"] >= 20]
        EXP = {e: json.loads((ROOT / f"public/data/career_explain/{e}.json").read_text())[str(yr)] for e in set(elig + [pid])}
        pg.wait_for_selector("[data-testid=profile-style] [data-style-toggle]")
        bad = []
        for row in pg.locator("[data-testid=profile-style] [data-style-row]").all():
            dim = row.get_attribute("data-style-row")
            tg = row.locator("[data-style-toggle]")
            if tg.get_attribute("aria-expanded") != "false": bad.append((dim, "not collapsed")); continue
            tg.click(); pg.wait_for_timeout(80)
            if tg.get_attribute("aria-expanded") != "true": bad.append((dim, "didn't expand")); continue
            keys = [m.get_attribute("data-stat-row") for m in row.locator("[data-stat-row]").all()]
            if keys != INPUTS[dim]: bad.append((dim, keys)); continue
            for m in row.locator("[data-stat-row]").all():
                k = m.get_attribute("data-stat-row"); v = EXP[pid][k][0]; pool = [EXP[e][k][0] for e in elig if k in EXP[e]]
                lower = k == "tov_pct"; rk = 1 + sum(1 for x in pool if (x < v - 1e-9 if lower else x > v + 1e-9)); tied = sum(1 for x in pool if abs(x - v) <= 1e-9) > 1
                sfx = ["th", "st", "nd", "rd"][rk % 10] if rk % 10 < 4 and rk % 100 not in (11, 12, 13) else "th"
                want = (FMT[k](v), FMT[k](sum(pool) / len(pool)), f"{'T-' if tied else ''}{rk}{sfx}" if pid in elig else "—")
                got = (m.locator("[data-stat-value]").inner_text(), m.locator("[data-stat-avg]").inner_text(), m.locator("[data-stat-rank]").inner_text())
                if got != want: bad.append((dim, k, got, want))
        ok(f"{rec['player']} {rec['season_label']}: tapping each category shows its measured inputs with the recomputed average and recounted rank", not bad, bad[:3])
        tg0 = pg.locator("[data-testid=profile-style] [data-style-toggle]").first
        tg0.click(); pg.wait_for_timeout(80)
        ok(f"{rec['player']}: tapping again hides the numbers", tg0.get_attribute("aria-expanded") == "false")
        ok(f"{rec['player']}: no radar shape left on the profile", pg.locator("svg[aria-label*='Court Print' i], [data-testid=court-print]").count() == 0)
    pg.goto(f"{B}/compare?a=curryst01_2016&b=nashst01_2005", wait_until="load"); pg.wait_for_selector("[data-compare-scale]")
    ok("Compare: the paired bars carry the 0 / 50 middle / 100 scale and the 'Style shapes' radars are gone", "50 · middle" in pg.locator("[data-compare-scale]").inner_text() and pg.get_by_text("Style shapes").count() == 0)
    ctx.close()

    # ---------------- layout at every width ----------------
    for w in WIDTHS:
        touch = w < 700
        ctx = b.new_context(viewport={"width": w, "height": 900}, is_mobile=touch, has_touch=touch, reduced_motion="reduce"); pg = ctx.new_page()
        for path in ["/career/curryst01", "/career/jamesle01", "/player/antetgi01/2026", "/player/gilgesh01/2026", "/player/hendrta01/2026", "/compare?a=antetgi01_2026&b=gilgesh01_2026"]:
            pg.goto(B + path, wait_until="load"); pg.wait_for_timeout(1500)
            ok(f"{w}px {path}: no sideways page scroll", pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"), pg.evaluate("() => document.documentElement.scrollWidth"))
            clipped = pg.evaluate("""() => [...document.querySelectorAll('[data-style-row] > span:first-of-type + span, [data-style-row] span.text-sm')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)""")
            ok(f"{w}px {path}: Playing Style labels aren't clipped", not clipped, clipped)
            if path.startswith("/player/"):
                g = pg.evaluate("""() => { const h = document.querySelector('[data-profile-header]').getBoundingClientRect(); const s = document.querySelector('[data-profile-style]').getBoundingClientRect();
                  const ph = document.querySelector('[data-profile-photo]').getBoundingClientRect(); const n = document.querySelector('h1');
                  return { gap: s.top - h.bottom, side: s.left >= h.right - 1, photoInHeader: ph.top >= h.top - 1 && ph.bottom <= h.bottom + 1, nameFits: n.scrollWidth <= n.clientWidth + 1 } }""")
                ok(f"{w}px {path}: portrait sits in the header with the name", g["photoInHeader"], g)
                ok(f"{w}px {path}: the Playing Style bars follow the header directly (beside it on desktop, under it on phones, no big gap)", g["side"] or 0 <= g["gap"] <= 48, g)
                ok(f"{w}px {path}: the name isn't clipped", g["nameFits"], g)
            if path.startswith("/career/"):
                ok(f"{w}px {path}: the selected season stays in view in the timeline", pg.evaluate("""() => { const b = document.querySelector('[data-ppg-bar][aria-pressed=true]').getBoundingClientRect(); const sc = document.querySelector('[data-ppg-bar]').closest('.overflow-x-auto').getBoundingClientRect(); return b.left >= sc.left - 1 && b.right <= sc.right + 1 }"""))
                ok(f"{w}px {path}: season buttons are at least 44px tall", pg.evaluate("() => [...document.querySelectorAll('[data-ppg-bar]')].every(b => b.getBoundingClientRect().height >= 44)"))
        ctx.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
