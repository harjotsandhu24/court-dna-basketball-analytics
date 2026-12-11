"""Career Explorer after the owner's Phase 2 review (iPhone: Curry's timeline wouldn't scroll).

Real touch swipes (CDP touch events, Chromium with touch emulation, headed under xvfb) at 320/375/390/430 for Curry,
LeBron, O'Neal and Wembanyama:
  - the strip follows the finger and keeps its position (the old code snapped it back every frame: scroll events
    alternated 638, 650, 638, 650...), momentum included; swipe both ways reaches the first and last seasons, whose
    bars and labels are fully inside the strip;
  - the PPG axis doesn't move while the strip scrolls, and its labels line up with the gridlines;
  - tapping a season after a swipe selects it without moving the strip; the stepper scrolls an off-screen season in;
  - opening a season from the address shows it centred on the first frame (no jump) and the page has no layout shift.
Scoring baseline: every column's marker sits at that season's AVERAGE (arithmetic mean) PPG of eligible players on the same axis;
the panel states PPG, baseline, difference and the qualification rule.
Archetype: for real seasons, the panel shows the stored archetype, the rule that produced it, its conditions with the
stored values, and what changed from the previous season, all updating together when another season is picked.
Usage: xvfb-run -a python3 docs/qa/career_qa.py [base]
"""
import json, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
ROOT = Path(__file__).resolve().parents[2]
BM = json.loads((ROOT / "public/data/season_benchmarks.json").read_text())
def career(pid): return json.loads((ROOT / f"public/data/career/{pid}.json").read_text())
fails, n = [], 0
def ok(name, cond, info=""):
    global n; n += 1
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(info)[:300]}"))
    if not cond: fails.append(name)

PLAYERS = ["curryst01", "jamesle01", "onealsh01", "wembavi01"]
GEOM = """() => { const sc = document.querySelector('[data-ppg-scroller]'); const r = sc.getBoundingClientRect(); const ax = document.querySelector('[data-ppg-axis]').getBoundingClientRect();
  return { left: sc.scrollLeft, max: sc.scrollWidth - sc.clientWidth, x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, axisX: ax.left } }"""

with sync_playwright() as p:
    b = p.chromium.launch(headless=False)
    for w in (320, 375, 390, 430):
        ctx = b.new_context(viewport={"width": w, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=3, reduced_motion="no-preference"); pg = ctx.new_page()
        cdp = ctx.new_cdp_session(pg)
        def swipe(x0, x1, y):
            pts = lambda x: [{"x": x, "y": y, "id": 1}]
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts(x0)})
            step = 10 if x1 > x0 else -10
            for x in range(int(x0), int(x1), step):
                cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": pts(x)}); pg.wait_for_timeout(14)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); pg.wait_for_timeout(1100)
        for pid in PLAYERS:
            name = career(pid)[0]["player"]; T = f"{w}px {name}:"
            pg.goto(f"{B}/career/{pid}", wait_until="load"); pg.wait_for_selector("[data-ppg-bar]"); pg.wait_for_timeout(600)
            # Bring the chart on screen first (at 320px it starts just below the fold), as a person would.
            pg.evaluate("() => document.querySelector('[data-ppg-scroller]').scrollIntoView({ block: 'center' })"); pg.wait_for_timeout(300)
            pg.evaluate("() => { const sc = document.querySelector('[data-ppg-scroller]'); window.__log = []; sc.addEventListener('scroll', () => window.__log.push(sc.scrollLeft)); }")
            g0 = pg.evaluate(GEOM)
            if g0["max"] <= 0:
                ok(f"{T} the whole career fits without scrolling", True); continue
            swipe(g0["l"] + 20, g0["r"] - 20, g0["y"])
            g1 = pg.evaluate(GEOM); log = pg.evaluate("() => window.__log")
            back = sum(1 for a, c in zip(log, log[1:]) if c > a + 0.5)  # moves away from the swipe direction
            ok(f"{T} a swipe toward his early seasons scrolls the strip", g0["left"] - g1["left"] > 100, (g0["left"], g1["left"]))
            ok(f"{T} ...smoothly, never pulled back mid-swipe", back == 0, log[:20])
            pg.wait_for_timeout(800)
            ok(f"{T} ...and it stays where the swipe left it", abs(pg.evaluate(GEOM)["left"] - g1["left"]) < 1)
            ok(f"{T} the PPG axis doesn't move while the strip scrolls", abs(g1["axisX"] - g0["axisX"]) < 0.5)
            for _ in range(12):
                if pg.evaluate(GEOM)["left"] < 1: break
                swipe(g0["l"] + 20, g0["r"] - 20, g0["y"])
            first = pg.evaluate("""() => { const sc = document.querySelector('[data-ppg-scroller]').getBoundingClientRect(); const b = document.querySelector('[data-ppg-bar]').getBoundingClientRect(); return { left: document.querySelector('[data-ppg-scroller]').scrollLeft, inside: b.left >= sc.left - 1 && b.right <= sc.right + 1 } }""")
            ok(f"{T} swiping reaches his first season, fully visible", first["left"] < 1 and first["inside"], first)
            # tap a visible season after scrolling: it's selected and the strip doesn't move
            before = pg.evaluate(GEOM)["left"]
            bars = pg.locator("[data-ppg-bar]")
            tgt = bars.nth(1); bb = tgt.bounding_box()
            pg.touchscreen.tap(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2); pg.wait_for_timeout(500)
            ok(f"{T} tapping a season after a swipe selects it and leaves the strip where it is", tgt.get_attribute("aria-pressed") == "true" and abs(pg.evaluate(GEOM)["left"] - before) < 1)
            # the stepper brings an off-screen season into view
            nxt = pg.locator("button[aria-label='Next season']")
            for _ in range(8):
                if nxt.is_disabled(): break
                nxt.tap(); pg.wait_for_timeout(120)
            pg.evaluate("() => document.querySelector('[data-ppg-scroller]').scrollIntoView({ block: 'center' })")
            pg.wait_for_timeout(700)
            vis = pg.evaluate("""() => { const sc = document.querySelector('[data-ppg-scroller]').getBoundingClientRect(); const b = document.querySelector('[data-ppg-bar][aria-pressed=true]').getBoundingClientRect(); return b.left >= sc.left - 1 && b.right <= sc.right + 1 }""")
            ok(f"{T} stepping with › keeps the selected season in view", vis)
            g0 = pg.evaluate(GEOM)
            for _ in range(12):
                gg = pg.evaluate(GEOM)
                if gg["left"] >= gg["max"] - 1: break
                swipe(g0["r"] - 20, g0["l"] + 20, g0["y"])
            last = pg.evaluate("""() => { const s = document.querySelector('[data-ppg-scroller]'); const sc = s.getBoundingClientRect(); const bs = document.querySelectorAll('[data-ppg-bar]'); const b = bs[bs.length - 1].getBoundingClientRect(); return { atEnd: s.scrollLeft >= s.scrollWidth - s.clientWidth - 1, inside: b.left >= sc.left - 1 && b.right <= sc.right + 1 } }""")
            ok(f"{T} swiping the other way reaches his last season, fully visible", last["atEnd"] and last["inside"], last)
            # axis labels line up with the gridlines, and every bar and label sits inside the plot
            al = pg.evaluate("""() => { const ticks = [...document.querySelectorAll('[data-ppg-tick]')].map(t => { const r = t.getBoundingClientRect(); return r.top + r.height / 2 });
              const grid = [...document.querySelectorAll('[data-ppg-scroller] .pointer-events-none > span')].map(g => g.getBoundingClientRect().top);
              return { ticks, grid } }""")
            ok(f"{T} axis labels line up with the gridlines (±1.5px)", len(al["ticks"]) == len(al["grid"]) and all(abs(a - c) <= 1.5 for a, c in zip(al["ticks"], al["grid"])), al)
        ctx.close()

        # ---- a season from the address: centred on the first frame, no layout shift ----
        ctx = b.new_context(viewport={"width": w, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2); pg = ctx.new_page()
        pg.add_init_script("""window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true });
          window.__firstLeft = null; const mo = new MutationObserver(() => { const s = document.querySelector('[data-ppg-scroller]'); if (s && window.__firstLeft === null) { requestAnimationFrame(() => { window.__firstLeft = s.scrollLeft; }); mo.disconnect(); } });
          document.addEventListener('DOMContentLoaded', () => mo.observe(document.body, { childList: true, subtree: true }));""")
        pg.goto(f"{B}/career/curryst01?season=2016", wait_until="load"); pg.wait_for_selector("[data-ppg-bar][aria-pressed=true]"); pg.wait_for_timeout(1500)
        st = pg.evaluate("""() => { const s = document.querySelector('[data-ppg-scroller]'); const sc = s.getBoundingClientRect(); const b = document.querySelector('[data-ppg-bar][aria-pressed=true]').getBoundingClientRect();
          return { first: window.__firstLeft, now: s.scrollLeft, sel: document.querySelector('[data-ppg-bar][aria-pressed=true]').dataset.ppgBar, inside: b.left >= sc.left - 1 && b.right <= sc.right + 1, cls: window.__cls } }""")
        ok(f"{w}px ?season=2016 opens 2015-16 in view", st["sel"] == "2016" and st["inside"], st)
        ok(f"{w}px ...already in place on the first frame (no jump)", st["first"] is not None and abs(st["first"] - st["now"]) < 1, st)
        ok(f"{w}px ...and the page has no layout shift (CLS < 0.1)", st["cls"] < 0.1, st["cls"])
        ok(f"{w}px no sideways page scroll", pg.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1"))
        ctx.close()

    # ---------------- limited-minute bars: even horizontal stripes inside the bar ----------------
    import io
    from PIL import Image
    for w in (320, 375, 390, 1280):
        ctx = b.new_context(viewport={"width": w, "height": 900}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=1, reduced_motion="reduce"); pg = ctx.new_page()
        for sel_season in (None, 2020):
            pg.goto(f"{B}/career/curryst01" + (f"?season={sel_season}" if sel_season else ""), wait_until="load"); pg.wait_for_selector("[data-ppg-basic]"); pg.wait_for_timeout(500)
            pg.evaluate("() => document.querySelector('[data-ppg-basic]').scrollIntoView({ block: 'center', inline: 'center' })"); pg.wait_for_timeout(500)
            fill = pg.locator("[data-ppg-basic] [data-ppg-fill]")
            bb = fill.bounding_box()
            img = Image.open(io.BytesIO(pg.screenshot(clip={"x": bb["x"] - 3, "y": bb["y"] - 3, "width": bb["width"] + 6, "height": bb["height"] + 6}))).convert("L")
            W, H = img.size
            # Skip the eligible-player average marker where it crosses the bar, and the 3px margin around the bar.
            mk = pg.locator("[data-ppg-basic] [data-ppg-baseline-mark]").bounding_box()
            skip = set(range(int(mk["y"] - (bb["y"] - 3)) - 2, int(mk["y"] + mk["height"] - (bb["y"] - 3)) + 3)) if mk else set()
            ys = [y for y in range(6, H - 4) if y not in skip]
            col = [img.getpixel((W // 2, y)) for y in ys]
            hi, lo = max(col), min(col)
            mid = (hi + lo) / 2
            runs, cur, length, prev = [], col[0] > mid, 0, ys[0] - 1
            for y, v in zip(ys, col):
                if y != prev + 1:  # a skipped stretch ends the current run
                    runs.append((cur, -1)); cur, length = v > mid, 0
                if (v > mid) == cur: length += 1
                else: runs.append((cur, length)); cur, length = v > mid, 1
                prev = y
            runs.append((cur, length))
            inner = [r for r in runs[1:-1] if r[1] > 0]
            inner = [r for k, r in enumerate(runs[1:-1]) if r[1] > 0 and runs[k][1] != -1 and (k + 2 >= len(runs) or runs[k + 2][1] != -1)]
            rows_same = all(abs(img.getpixel((x, y)) - img.getpixel((W // 2, y))) <= 12 for y in ys[::5] for x in range(5, W - 5))
            # just outside the bar's left and right edges, between its top and bottom (not the zero line below it)
            outside = [img.getpixel((x, y)) for y in ys for x in (0, W - 1)]
            T = f"{w}px {'selected ' if sel_season else ''}2019-20 bar:"
            ok(f"{T} horizontal stripes: each row is one tone across the bar", rows_same)
            ok(f"{T} evenly spaced (3px stripe, 3px gap)", len(inner) >= 3 and all(2 <= n <= 4 for _, n in inner), runs[:10])
            ok(f"{T} clear contrast between stripe and gap (luminance gap >= 25)", hi - lo >= 25, (hi, lo))
            ok(f"{T} stripes stay inside the bar", max(outside) - min(outside) <= 30, (min(outside), max(outside)))
        sw = pg.evaluate("() => getComputedStyle(document.querySelector('[data-ppg-legend-basic]')).backgroundImage")
        ok(f"{w}px legend swatch uses the same horizontal stripes", "repeating-linear-gradient" in sw and ("0deg" in sw or "to top" in sw), sw)
        ctx.close()

    # ---------------- baseline and archetype explanation (1280) ----------------
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce"); pg = ctx.new_page()
    for pid in ["curryst01", "jamesle01", "onealsh01", "hendrta01", "livinsh01"]:
        pg.goto(f"{B}/career/{pid}", wait_until="load"); pg.wait_for_selector("[data-ppg-bar]"); pg.wait_for_timeout(400)
        m = pg.evaluate("""() => { const max = Number(document.querySelector('[data-ppg-max]').dataset.ppgMax);
          return [...document.querySelectorAll('[data-ppg-bar]')].map(b => { const plot = b.querySelector('span'); const mk = b.querySelector('[data-ppg-baseline-mark]'); const pr = plot.getBoundingClientRect();
            return { s: b.dataset.ppgBar, base: Number(b.dataset.ppgBaseline), h: mk ? pr.bottom - (mk.getBoundingClientRect().top + mk.getBoundingClientRect().height / 2) : null, ph: pr.height, max } }) }""")
        # the marker value is the season's arithmetic mean PPG, recomputed here from the season file (not the median)
        def mean_ppg(sv):
            pts = [o["basic"]["pts"] for o in json.loads((ROOT / f"public/data/seasons/{sv}.json").read_text()) if o["mp"] >= 500 and o["g"] >= 20 and o["basic"]["pts"] is not None]
            return round(sum(pts) / len(pts) + 1e-9, 1)
        okv = all(x["h"] is not None and abs(x["h"] - mean_ppg(x["s"]) / x["max"] * x["ph"]) <= 1.5 and x["base"] == BM[x["s"]]["mean_ppg"] == mean_ppg(x["s"]) for x in m)
        ok(f"{pid}: every season's marker is that season's eligible-player AVERAGE PPG (recomputed mean), on the same axis (±1.5px)", okv, m[:3])
        below = pg.evaluate("""() => [...document.querySelectorAll('[data-ppg-bar]')].filter(b => Number(b.dataset.ppgValue) < Number(b.dataset.ppgBaseline)).map(b => { const f = b.querySelector('[data-ppg-fill]').getBoundingClientRect(); const m = b.querySelector('[data-ppg-baseline-mark]').getBoundingClientRect(); const cs = getComputedStyle(b.querySelector('[data-ppg-baseline-mark]'));
          return { above: m.bottom <= f.top + 1, visible: cs.visibility !== 'hidden' && cs.opacity !== '0' && m.height >= 2 } })""")
        ok(f"{pid}: in seasons below the average, the marker shows above the bar", all(x["above"] and x["visible"] for x in below), below[:3])
        mk = pg.evaluate("""() => [...document.querySelectorAll('[data-ppg-bar]')].map(b => { const f = b.querySelector('[data-ppg-fill]').getBoundingClientRect(); const m = b.querySelector('[data-ppg-baseline-mark]').getBoundingClientRect(); const l = b.querySelector('[data-ppg-label]').getBoundingClientRect();
          return { s: b.dataset.ppgBar, fl: f.left, fr: f.right, ml: m.left, mr: m.right, mt: m.top, mb: m.bottom, lt: l.top, lb: l.bottom } })""")
        ok(f"{pid}: each average marker is confined to its own season's bar (same width, ±1px)", all(x["ml"] >= x["fl"] - 1 and x["mr"] <= x["fr"] + 1 and (x["mr"] - x["ml"]) >= (x["fr"] - x["fl"]) - 1 for x in mk), mk[:2])
        ok(f"{pid}: markers are never joined across the gaps between seasons", all(b2["ml"] - a2["mr"] >= 4 for a2, b2 in zip(mk, mk[1:])), [(round(b2["ml"] - a2["mr"], 1)) for a2, b2 in zip(mk, mk[1:])][:6])
        ok(f"{pid}: no PPG label overlaps its season's average marker", all(x["lb"] <= x["mt"] + 0.5 or x["lt"] >= x["mb"] - 0.5 for x in mk), [x for x in mk if not (x["lb"] <= x["mt"] + 0.5 or x["lt"] >= x["mb"] - 0.5)][:2])
        ok(f"{pid}: the legend's average swatch is the same solid marker", "ppg-avg" in (pg.locator("[data-ppg-legend-baseline] span").first.get_attribute("class") or ""))
        ok(f"{pid}: the legend says average PPG of eligible NBA players (no 'median')", "Average PPG of eligible NBA players" in pg.locator("[data-ppg-legend]").inner_text() and "median" not in pg.locator("[data-ppg-legend]").inner_text().lower())
        ok(f"{pid}: the eligibility rule sits under the legend", pg.locator("[data-ppg-eligibility]").inner_text() == "Eligible: at least 500 minutes and 20 games in that season.")
        lab = pg.locator("[data-ppg-bar]").first.get_attribute("aria-label")
        ok(f"{pid}: each season's accessible label names the eligible-player average", "average of eligible NBA players" in lab and "median" not in lab and "typical" not in lab.lower(), lab)
    # Fan-first archetype card (owner, Phase 2 final review): plain lead, plain reasons with real stats, and the exact
    # percentiles and rule only inside "How this was decided" (closed by default). Guards, wings and bigs.
    CASES = [("curryst01", 2016), ("curryst01", 2011), ("curryst01", 2010), ("jamesle01", 2013), ("duncati01", 2016), ("bryanko01", 1998), ("onealsh01", 2000),
             ("antetgi01", 2026), ("goberru01", 2026), ("bridgmi01", 2026), ("edwaran01", 2026), ("lopezbr01", 2026)]
    for pid, yr in CASES:
        c = career(pid); i = next(k for k, r in enumerate(c) if r["season"] == yr); r = c[i]
        pg.goto(f"{B}/career/{pid}?season={yr}", wait_until="load"); pg.wait_for_selector("[data-career-archetype]")
        T = f"{r['player']} {r['season_label']}:"
        card = pg.locator("[data-career-archetype]")
        ok(f"{T} the panel shows his stored archetype ({r['archetype']})", card.get_attribute("data-career-archetype") == r["archetype"])
        ok(f"{T} the timeline subtitle is the short, player-neutral instruction", pg.locator("[data-career-subtitle]").inner_text() == "Select a season to explore the numbers and playing style.")
        lead = pg.locator("[data-career-archetype-why]").inner_text()
        ok(f"{T} leads with a plain description, no percentiles", len(lead) > 20 and not re.search(r"percentile|\d+(st|nd|rd|th)\b|rule", lead), lead)
        # The card at a glance (owner, Dec 10): name, one sentence, at most two standout lines ranked 15th or better
        # (recounted here), a one-line role note; nothing else outside "How this was decided".
        evl = pg.locator("[data-fan-evidence]").all()
        main = lead + " ".join(e.inner_text() for e in evl) + " " + (pg.locator("[data-career-archetype-context]").inner_text() if pg.locator("[data-career-archetype-context]").count() else "")
        ok(f"{T} no percentile, rule or vague praise on the card face", not re.search(r"percentile|threshold|rule:|\(needs|\ba lot\b|almost anyone|one of the|biggest|elite|\bbest\b|far more", main, re.I), main)
        ok(f"{T} at most two standout lines; the measurement rows are not on the card face", len(evl) <= 2 and not pg.locator("[data-career-archetype-rows]").is_visible())
        ev_ok, ev_seen = True, []
        recs_yr = json.loads((ROOT / f"public/data/seasons/{yr}.json").read_text())
        elig_all = [o["player_id"] for o in recs_yr if o["mp"] >= 500 and o["g"] >= 20]
        for e in evl:
            k = e.get_attribute("data-fan-evidence")
            EX = json.loads((ROOT / f"public/data/career_explain/{pid}.json").read_text())[str(yr)]
            v = EX[k][0]
            pool = [json.loads((ROOT / f"public/data/career_explain/{o}.json").read_text())[str(yr)].get(k, [None])[0] for o in elig_all]
            pool = [x for x in pool if x is not None]
            lower = k == "tov_pct"
            rk = 1 + sum(1 for x in pool if (x < v - 1e-9 if lower else x > v + 1e-9)); tied = sum(1 for x in pool if abs(x - v) <= 1e-9) > 1
            sfx = ["th", "st", "nd", "rd"][rk % 10] if rk % 10 < 4 and rk % 100 not in (11, 12, 13) else "th"
            got = e.locator("[data-fan-evidence-rank]").inner_text()
            want = f"{'tied ' if tied else ''}{rk}{sfx} of {len(pool)} eligible players"
            ev_seen.append((k, got, want))
            if got != want or rk > 15: ev_ok = False
        ok(f"{T} every standout line is a recounted top-15 rank", ev_ok, ev_seen)
        ROWS = {"Scoring": ["usg", "pts100"], "Efficiency": ["ts"], "Playmaking": ["ast_pct", "tov_pct"], "Rebounding": ["trb_pct"], "Defensive Activity": ["stl_pct", "blk_pct"], "Rim Pressure": ["rim", "ftr"], "Perimeter Profile": ["three", "dist"]}
        FMT = {"usg": lambda v: f"{v:.1f}%", "pts100": lambda v: f"{v:.1f}", "ts": lambda v: f"{v*100:.1f}%", "ast_pct": lambda v: f"{v:.1f}%", "tov_pct": lambda v: f"{v:.1f}%", "trb_pct": lambda v: f"{v:.1f}%", "stl_pct": lambda v: f"{v:.1f}%", "blk_pct": lambda v: f"{v:.1f}%", "rim": lambda v: f"{round(v*100+1e-9)}%", "ftr": lambda v: f"{v*10:.1f}", "three": lambda v: f"{round(v*100+1e-9)}%", "dist": lambda v: f"{v:.1f} ft"}
        elig_ids = [o["player_id"] for o in json.loads((ROOT / f"public/data/seasons/{yr}.json").read_text()) if o["mp"] >= 500 and o["g"] >= 20]
        EXP = {pid_: json.loads((ROOT / f"public/data/career_explain/{pid_}.json").read_text()) for pid_ in elig_ids + [pid]}
        detq = pg.locator("[data-archetype-details]")
        if detq.get_attribute("open") is None:
            ok(f"{T} 'How this was decided' starts closed", True)
            detq.locator("summary").click(); pg.wait_for_timeout(150)
        rank_ok, shown = True, []
        for rowel in pg.locator("[data-fan-reason]").all():
            dim = rowel.get_attribute("data-fan-reason")
            keys = [m.get_attribute("data-stat-row") for m in rowel.locator("[data-stat-row]").all()]
            if keys != ROWS[dim]: rank_ok = False; shown.append((dim, keys))
            for m in rowel.locator("[data-stat-row]").all():
                k = m.get_attribute("data-stat-row"); v = EXP[pid][str(yr)][k][0]
                pool = [EXP[e][str(yr)][k][0] for e in elig_ids if k in EXP[e][str(yr)]]
                lower = k == "tov_pct"
                rk = 1 + sum(1 for x in pool if (x < v - 1e-9 if lower else x > v + 1e-9)); tied = sum(1 for x in pool if abs(x - v) <= 1e-9) > 1
                sfx = ["th", "st", "nd", "rd"][rk % 10] if rk % 10 < 4 and rk % 100 not in (11, 12, 13) else "th"
                want = (f"{'T-' if tied else ''}{rk}{sfx}" if pid in elig_ids else "—", FMT[k](v), FMT[k](sum(pool) / len(pool)))
                got = (m.locator("[data-stat-rank]").inner_text(), m.locator("[data-stat-value]").inner_text(), m.locator("[data-stat-avg]").inner_text())
                shown.append((k, got, want))
                if got != want: rank_ok = False
        ok(f"{T} every row shows its rating's inputs: his value, the recomputed eligible-player average and the recounted rank", rank_ok, shown)
        det = pg.locator("[data-archetype-details]")
        rule = pg.locator("[data-archetype-rule] li").all_inner_texts()
        nums = [int(re.search(r"(\d+)(?:st|nd|rd|th) ·", t).group(1)) for t in rule]
        ok(f"{T} the details list the rule with his stored percentiles", det.get_attribute("open") is not None and 1 <= len(rule) <= 3 and all(any(v is not None and round(v) == x for v in r["traits"].values()) for x in nums), rule)
        ok(f"{T} the details hold the full numbers: the sentence, rule rows, every measurement and the methodology link", "not necessarily better overall performance" in det.inner_text() and det.locator("[data-stat-row]").count() >= 1 and det.locator("a[href='/methodology#archetypes']").count() == 1)
        ctxt = pg.locator("[data-career-archetype-context]")
        if i == 0:
            ok(f"{T} first season on record: no comparison", ctxt.count() == 0)
        else:
            prev = c[i - 1]
            kind = ctxt.get_attribute("data-career-archetype-context")
            ok(f"{T} context says {'same as' if prev['archetype'] == r['archetype'] else 'changed from'} {prev['season_label']} ({prev['archetype']})", (kind == "same") == (prev["archetype"] == r["archetype"]) and prev["season_label"] in ctxt.inner_text(), ctxt.inner_text())
        sc = pg.locator("[data-career-vs-baseline]").inner_text()
        avg = BM[str(yr)]["mean_ppg"]
        diff = round(r["basic"]["pts"] - avg, 1)
        want = f"Difference: {abs(diff):.1f} points per game {'above' if diff > 0 else 'below'} average" if diff else "Difference: level with the average"
        ok(f"{T} player {r['basic']['pts']:.1f} | eligible-player average {avg:.1f} | '{want}'", sc.strip() == want and pg.locator("[data-career-vs-player]").inner_text() == f"{r['basic']['pts']:.1f}" and pg.locator("[data-career-vs-avg]").inner_text() == f"{avg:.1f}", sc)
        ok(f"{T} the average is defined once: the mean PPG of the season's eligible players", f"the mean PPG of the {BM[str(yr)]['n']} players with at least 500 minutes and 20 games in {r['season_label']}" in pg.locator("[data-career-baseline-rule]").inner_text())
    for w in (320, 375, 390, 430, 1280):
        pg.set_viewport_size({"width": w, "height": 900})
        pg.goto(f"{B}/career/antetgi01?season=2026", wait_until="load"); pg.wait_for_selector("[data-archetype-details]")
        summ = pg.locator("[data-archetype-details] summary")
        bb = summ.bounding_box(); cb = pg.locator("[data-career-archetype]").bounding_box()
        ok(f"Giannis 2025-26 card at {w}px: fits, no horizontal scroll, 44px 'How this was decided' target", pg.evaluate("document.documentElement.scrollWidth") <= w and cb["x"] >= 0 and cb["x"] + cb["width"] <= w + 0.5 and bb["height"] >= 44, (cb, bb))
        summ.focus(); pg.keyboard.press("Enter"); pg.wait_for_timeout(100)
        o1 = pg.locator("[data-archetype-details]").get_attribute("open") is not None
        pg.keyboard.press("Enter"); pg.wait_for_timeout(100)
        o2 = pg.locator("[data-archetype-details]").get_attribute("open") is not None
        ok(f"Giannis 2025-26 card at {w}px: the details open and close from the keyboard", o1 and not o2)
    pg.set_viewport_size({"width": 390, "height": 844})
    # picking another season updates the number, context and explanation together
    pg.goto(f"{B}/career/jamesle01?season=2012", wait_until="load"); pg.wait_for_selector("[data-career-archetype]")
    pg.locator("[data-ppg-bar='2013']").click(); pg.wait_for_timeout(300)
    ok("LeBron 2011-12 → 2012-13: archetype, reason, PPG and baseline all switch together", pg.locator("[data-career-archetype]").get_attribute("data-career-archetype") == "Interior Scorer" and "New role: he was" in pg.locator("[data-career-archetype-context]").inner_text() and pg.locator("[data-career-ppg]").inner_text() == "26.8" and pg.locator("[data-career-vs-avg]").inner_text() == "9.8" and "17.0 points per game above average" in pg.locator("[data-career-vs-baseline]").inner_text(), pg.locator("[data-career-season]").inner_text()[:400])
    pg.goto(f"{B}/career/curryst01?season=2020", wait_until="load"); pg.wait_for_selector("[data-career-season]")
    ok("Curry 2019-20 (5 games): in the timeline, box score and baseline shown, no archetype or Playing Style", pg.locator("[data-career-archetype=none]").count() == 1 and pg.locator("[data-testid=career-style]").count() == 0 and pg.locator("[data-career-ppg]").inner_text() == "20.8" and "250 minutes" in pg.locator("[data-career-archetype=none]").inner_text())
    ok("Curry's header counts 17 seasons", "17 seasons" in pg.locator("[data-career-span]").inner_text())
    ctx.close()

    # ---------------- which season each number is (profile and current-season page) ----------------
    import datetime as dt
    for w in (390, 1280):
        ctx = b.new_context(viewport={"width": w, "height": 900}, is_mobile=w < 700, has_touch=w < 700, reduced_motion="reduce"); pg = ctx.new_page()
        for pid, yr, active_now in (("hendrta01", 2026, True), ("curryst01", 2026, True), ("onealsh01", 2000, False), ("jordami01", 2003, False), ("curryst01", 2016, False)):
            r = next(x for x in career(pid) if x["season"] == yr); T = f"{w}px {r['player']} {r['season_label']} profile:"
            pg.goto(f"{B}/player/{pid}/{yr}", wait_until="load"); pg.wait_for_selector("[data-profile-stats-season]"); pg.wait_for_timeout(500)
            lab = pg.locator("[data-profile-stats-season]").inner_text().lower()
            ok(f"{T} the averages are labelled '{r['season_label']} per game'", lab == f"{r['season_label']} per game", lab)
            ok(f"{T} the Playing Style heading names the same season", r["season_label"] in pg.locator("#style-h").inner_text())
            cur = pg.locator("[data-profile-current-season]")
            if active_now:
                geo = pg.evaluate("() => { const s = document.querySelector('[data-profile-stats-season]').parentElement.querySelector('[data-profile-stats-season] + div').getBoundingClientRect(); const c = document.querySelector('[data-profile-current-season]').getBoundingClientRect(); return c.top >= s.bottom }")
                ok(f"{T} 2026-27 sits apart, below the 2025-26 averages, and says it isn't on this page", cur.count() == 1 and geo and "2026-27 is in progress and isn\u2019t on this page" in cur.inner_text(), cur.all_inner_texts())
            else:
                ok(f"{T} no current-season note (not his latest season, or retired)", cur.count() == 0)
            ok(f"{T} no sideways scroll", pg.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1"))
        # The current-season page: wherever it links a historical profile, it also says its numbers are this season's and
        # Playing Style covers completed seasons. (The local fixture's players are synthetic and never linked, so this
        # covers real pages only on the preview; the count is printed so a vacuous pass is visible.)
        linked = noted = 0
        for k in range(1, 4):
            d = (dt.date.today() - dt.timedelta(days=k)).isoformat()
            pg.goto(f"{B}/daily/{d}", wait_until="load"); pg.wait_for_timeout(1000)
            for g in list(dict.fromkeys(pg.eval_on_selector_all("a[href^='/game/']", "e => e.map(a => a.getAttribute('href').split('#')[0].split(String.fromCharCode(63))[0])")))[:2]:
                pg.goto(B + g, wait_until="load"); pg.wait_for_timeout(1200)
                for L in [x for x in dict.fromkeys(pg.eval_on_selector_all("a[href^='/players/']", "e => e.map(a => a.getAttribute('href').split(String.fromCharCode(63))[0])")) if x.endswith("/current")][:4]:
                    pg.goto(B + L, wait_until="load"); pg.wait_for_timeout(1200)
                    if pg.locator("[data-evo-views], [data-evo-profile-link]").count():
                        linked += 1
                        noted += pg.locator("[data-current-style-note]").count() == 1 and "Playing Style and archetypes use completed seasons through 2025-26." in pg.locator("[data-current-style-note]").inner_text()
        print(f"   ({w}px current-season pages with a historical link checked: {linked})")
        ok(f"{w}px every current-season page that links a historical profile says its numbers are this season's ({linked} checked)", noted == linked)
        ctx.close()
    # ---------------- Player Evolution hero (current-season page), shared by every player ----------------
    ctx = b.new_context(viewport={"width": 390, "height": 900}); pg = ctx.new_page()
    pages = []
    for k in range(1, 4):
        d = (dt.date.today() - dt.timedelta(days=k)).isoformat()
        pg.goto(f"{B}/daily/{d}", wait_until="load"); pg.wait_for_timeout(800)
        for g in list(dict.fromkeys(pg.eval_on_selector_all("a[href^='/game/']", "e => e.map(a => a.getAttribute('href').split('#')[0].split(String.fromCharCode(63))[0])")))[:2]:
            pg.goto(B + g, wait_until="load"); pg.wait_for_timeout(800)
            pages += [x for x in pg.eval_on_selector_all("a[href^='/players/']", "e => e.map(a => a.getAttribute('href').split(String.fromCharCode(63))[0])") if x.endswith("/current")]
        if len(set(pages)) >= 8: break
    pages = list(dict.fromkeys(pages))[:8]
    names = {}
    for L in pages:
        pg.goto(B + L, wait_until="load"); pg.wait_for_selector("[data-evo-hero]"); names[L] = pg.locator("[data-evo-name]").inner_text()
    pick = sorted(pages, key=lambda L: -len(names[L]))[:2] + sorted(pages, key=lambda L: len(names[L]))[:1]
    ctx.close()
    ok(f"found current-season pages for the hero checks ({len(pages)})", len(pick) >= 2, pages)
    for w in (320, 375, 390, 430, 1280):
        ctx = b.new_context(viewport={"width": w, "height": 900}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=2)
        pg = ctx.new_page()
        pg.add_init_script("window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true });")
        for L in pick:
            pg.goto(B + L, wait_until="load"); pg.wait_for_selector("[data-season-overview]"); pg.wait_for_timeout(1500)
            g = pg.evaluate("""() => { const r = s => document.querySelector(s).getBoundingClientRect(); const hero = r('[data-evo-hero]'), eye = r('[data-evo-eyebrow]'), ph = r('[data-evo-photo]'), nm = r('[data-evo-name]'), ctl = r('[data-evo-controls]'), st = r('[data-season-overview]');
              const btns = [...document.querySelectorAll('[data-evo-controls] > *')].map(e => e.getBoundingClientRect()); const name = document.querySelector('[data-evo-name]');
              const img = document.querySelector('[data-evo-photo] img, [data-evo-photo] [data-photo-player]'); const ib = img ? img.getBoundingClientRect() : null;
              return { heroTop: hero.top, eyeTop: eye.top, eyeBottom: eye.bottom, phTop: ph.top, phBottom: ph.bottom, phLeft: ph.left, nmLeft: nm.left, nmBottom: nm.bottom, ctlTop: ctl.top, stTop: st.top,
                oneRow: btns.length === 2 && Math.abs(btns[0].top - btns[1].top) < 6, nameFits: name.scrollWidth <= name.clientWidth + 1, imgInside: ib ? ib.bottom <= hero.bottom + 0.5 && ib.top >= hero.top - 0.5 : true,
                sw: document.documentElement.scrollWidth, vw: innerWidth, cls: window.__cls } }""")
            nm_ = names[L]; T = f"{w}px {nm_}:"
            if w < 640:
                ok(f"{T} the season line runs across the top of the hero", g["eyeTop"] - g["heroTop"] <= 20 and g["eyeBottom"] <= g["phTop"] + 1, g)
                ok(f"{T} the portrait sits beside the name, right under the season line (no empty space above it)", g["phTop"] - g["eyeBottom"] <= 16 and g["nmLeft"] >= g["phLeft"] and abs(g["phBottom"] - g["nmBottom"]) <= 24, g)
                ok(f"{T} the portrait is fully framed above the controls (not cut off by the stats)", g["phBottom"] <= g["ctlTop"] + 1, g)
                ok(f"{T} Follow and Compare share one row", g["oneRow"], g)
                ok(f"{T} compact: the stats start within 330px of the hero's top", g["stTop"] - g["heroTop"] <= 330, round(g["stTop"] - g["heroTop"]))
            else:
                ok(f"{T} desktop: the portrait stands on the stats row beside the text", abs(g["phBottom"] - g["stTop"]) <= 2 and g["nmLeft"] > g["phLeft"], g)
            ok(f"{T} the name isn't clipped", g["nameFits"])
            ok(f"{T} no sideways scroll", g["sw"] <= g["vw"] + 1, g["sw"])
            ok(f"{T} no layout shift (CLS < 0.1)", g["cls"] < 0.1, g["cls"])
            cmp_txt = " ".join(pg.locator("[data-evo-controls] a[href^='/compare/current']").inner_text().split())
            hidden_w = pg.evaluate("() => document.querySelector(\"[data-evo-controls] a[href^='/compare/current'] span span\").getBoundingClientRect().width")
            ok(f"{T} the Compare link shows '{'Compare →' if w < 375 else 'Compare this season →'}' (with the space)", cmp_txt == ("Compare →" if w < 375 else "Compare this season →") and ((hidden_w == 0) if w < 375 else hidden_w > 20), (cmp_txt, hidden_w))
            ok(f"{T} its accessible name is 'Compare this season'", pg.get_by_role("link", name=re.compile(r"^Compare this season")).count() >= 1)
            views = pg.locator("[data-evo-views] [data-player-view]")
            if views.count():
                ok(f"{T} his other views are one tap away (Player DNA first, this page marked current)", views.first.get_attribute("data-player-view") == "dna" and pg.locator("[data-evo-views] [aria-current=page]").get_attribute("data-player-view") == "games")
        ctx.close()
    b.close()
print(f"\n{n - len(fails)}/{n} passed")
sys.exit(1 if fails else 0)
