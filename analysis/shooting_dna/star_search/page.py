import json, html
R='/home/claude/court-dna-basketball-analytics/public/data'
L={(o['a'],o['ya'],o['b'],o['yb']):o for o in json.load(open('/tmp/stars/shortlist.json'))}
fonts='\n'.join(__import__('re').findall(r'@font-face\{.*?\}',open('/home/claude/review/print.html').read(),__import__('re').S))
HOME_TAKEN={'jamesle01','wadedw01','iversal01','mcgratr01','duncati01','robinda01','paulch01','willide01','curryst01','nowitdi01','rosede01','bryanko01','duranke01','garneke01','onealsh01'}
ORDER=[
("Jayson Tatum",2020,"Kyrie Irving",2018,"A forward and a point guard with nearly the same shot chart: Tatum's breakout season looks like Kyrie's first Celtics year, from the rim to the arc.","Kyrie took a few more long twos (11% vs 9%)."),
("James Harden",2018,"Anthony Edwards",2022,"Harden's MVP season and a 20-year-old Ant both lived above the break: 44% and 43% of their shots, when the league took 25-29%.","Harden shot more often: 20.4 vs 18.2 shots per 36 minutes."),
("Michael Jordan",1998,"Kobe Bryant",2002,"Out of 8,990 seasons, Jordan's last Bulls season is closest to Kobe's: both lived in the mid-range, with over half their shots from 10 ft to the line.","Jordan shot more often (21.4 vs 18.8 per 36) and leaned further into the 10-16 ft range."),
("Dirk Nowitzki",2003,"Mitch Richmond",1998,"A 7-footer whose shot chart matches a 6'5\" shooting guard's: both spread their shots from mid-range out past the arc.","Dirk took a bit more from 10-16 ft (20% vs 16%)."),
("Kobe Bryant",2013,"Devin Booker",2017,"Kobe's last great season and Booker's breakout: the same shot mix and the same volume, 19 shots per 36.","Booker took slightly more above-the-break threes."),
("Damian Lillard",2024,"Jayson Tatum",2025,"Dame and Tatum: 41% and 44% of their shots were above-the-break threes, and few were long twos.","Tatum shot more often (20.1 vs 17.8 per 36)."),
("Anthony Edwards",2024,"Kyrie Irving",2018,"Ant's All-NBA season matches Kyrie's Boston year, at the same volume (20.2 vs 20.3 per 36).","Ant took a few more shots from 3-10 ft."),
("Steve Nash",2002,"Dirk Nowitzki",2002,"Teammates with one shot chart: the 6'3\" point guard and the 7-foot forward took their shots from the same places.","Dirk shot more often (15.7 vs 13.8 per 36)."),
("LeBron James",2004,"Gary Payton",2003,"Rookie LeBron's shot chart is a near-copy of veteran Gary Payton's.","Payton took a few more long twos."),
("Giannis Antetokounmpo",2015,"Rajon Rondo",2009,"Before the MVPs, 20-year-old Giannis shot like Rajon Rondo: over half of both players' shots at the rim.","Rondo went to the rim even more (56% vs 51%)."),
("Vince Carter",2007,"LeBron James",2010,"Vinsanity in New Jersey and LeBron's MVP season in Cleveland: same volume, same spread, plenty of threes above the break.","LeBron took more long twos (26% vs 22%)."),
("Kawhi Leonard",2023,"Julius Randle",2021,"Both lived in the mid-range in a three-point era: 39% and 37% of their shots from 10 ft to the line, when the league took 16-17%.","Randle went to the rim slightly more."),
("Jason Kidd",2003,"Paul Pierce",2005,"A pass-first point guard and a scoring forward with the same shot chart.","Pierce went to the rim more (28% vs 24%)."),
("Kevin Garnett",2009,"LaMarcus Aldridge",2009,"Two bigs built on the elbow jumper: over half their shots from mid-range in the same season.","Garnett took more long twos (38% vs 34%)."),
("Allen Iverson",2006,"Tracy McGrady",2001,"Two scoring guards at 20+ shots per 36, spread across the whole half court.","McGrady took a few more long twos."),
("Chris Bosh",2006,"Grant Hill",1998,"A Toronto big and a Detroit wing eight years apart, both working from mid-range.","Bosh took more long twos (27% vs 24%)."),
("Tim Duncan",1998,"Alonzo Mourning",1997,"Rookie Duncan's shot chart matches Mourning's, close to the basket and around the paint.","Duncan shot slightly more often."),
]
def dec(s):
    for i in range(0,len(s),5):
        yield int(s[i:i+2],36)-250, int(s[i+2:i+4],36)-100, (ord(s[i+4])-48)&1
def court(pid,yr):
    f=json.load(open(f'{R}/shots/{yr}/{pid}.json')); made=[];miss=[]
    for x,y,m in dec(f['s']):
        X,Y=250+x,52.5+y
        if Y>400 or abs(x)>250: continue
        (made if m else miss).append((X,Y))
    pm=''.join(f'M{x:.0f} {y:.0f}h0' for x,y in made); px=''.join(f'M{x-3:.0f} {y-3:.0f}l6 6m0-6l-6 6' for x,y in miss)
    line22 = yr<=1997
    arc = 'M30 0V140A237.5 237.5 0 0 0 470 140V0' if not line22 else 'M30 0V52.5A220 220 0 0 0 470 52.5V0'
    return f'<svg viewBox="0 0 500 400" class="court"><path d="{px}" stroke="#f08a3c" stroke-width="1.6" opacity=".7" fill="none"/><path d="{pm}" stroke="#5eead4" stroke-width="5.5" stroke-linecap="round" opacity=".85"/><g fill="none" stroke="#8a93a8" stroke-width="2"><path d="{arc}"/><rect x="170" y="0" width="160" height="190"/><circle cx="250" cy="52.5" r="7.5"/></g></svg>'
SITE=['Rim','3-10 ft','10-16 ft','Long two','Corner 3','Above-break 3','Deep 3']
def band(p): return 'Very similar shot pattern' if p>=90 else 'Similar shot pattern' if p>=75 else 'Loosely similar shot pattern' if p>=50 else 'No close match'
cards=[]
for n,(a,ya,b,yb,why,diff) in enumerate(ORDER,1):
    o=L[(a,ya,b,yb)]; sl=lambda y:f"{y-1}-{str(y)[2:]}"
    closest = "His closest season of any player" if o['rank']==1 else f"#{o['rank']} closest season (closest: {o['closest']})"
    back = "and #1 the other way" if o['rev_rank']==1 else f"#{o['rev_rank']} the other way"
    taken=[x for x in (o['ida'],o['idb']) if x in HOME_TAKEN]
    elig = 'Homepage-eligible' if not taken else 'Would repeat a player already on the homepage'
    rows=''.join(f'<tr><td>{SITE[i]}</td><td>{o["A"]["z"][i]*100:.0f}%</td><td>{o["B"]["z"][i]*100:.0f}%</td></tr>' for i in range(7))
    cards.append(f'''<section class="card"><div class="head"><span class="n">{n}</span><div><h2>{html.escape(a)} <small>{sl(ya)} · {o["A"]["team"]}</small><span class="arr">→</span>{html.escape(b)} <small>{sl(yb)} · {o["B"]["team"]}</small></h2>
<p class="meta"><b class="pct">{round(o["pct"])}</b><span class="pl">shooting<br>percentile</span><span class="band">{band(o["pct"])}</span><span class="tag">{closest}, {back}</span><span class="tag {'ok' if not taken else 'warn'}">{elig}</span></p></div></div>
<div class="courts"><figure>{court(o['ida'],ya)}<figcaption>{html.escape(a)} {sl(ya)} · {o["A"]["n"]:,} shots · {o["A"]["per36"]} per 36 min</figcaption></figure><figure>{court(o['idb'],yb)}<figcaption>{html.escape(b)} {sl(yb)} · {o["B"]["n"]:,} shots · {o["B"]["per36"]} per 36 min</figcaption></figure>
<div class="txt"><p class="k">Why it's interesting</p><p>{html.escape(why)}</p><p class="k">Biggest difference</p><p>{html.escape(diff)}</p><table><tr><th>Share of shots</th><th>{html.escape(a.split()[-1])}</th><th>{html.escape(b.split()[-1])}</th></tr>{rows}</table></div></div></section>''')
doc=f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shooting DNA: star-to-star shortlist</title><style>{fonts}
body{{margin:0;background:#0b0d12;color:#f3f1ea;font:15px/1.45 Inter,system-ui,sans-serif}}main{{max-width:1180px;margin:0 auto;padding:28px 18px 60px}}
h1{{font:italic 400 44px/1 Anton,Impact,sans-serif;text-transform:uppercase;margin:0}}h1 span{{color:#ff6b1a}}.lede{{color:#b9bccb;max-width:820px}}
.card{{background:#141823;border-radius:22px;padding:18px;margin:18px 0}}.head{{display:flex;gap:14px;align-items:flex-start}}.n{{font:italic 28px Anton;color:#ff6b1a;min-width:32px}}
h2{{font:italic 400 26px/1.1 Anton,sans-serif;text-transform:uppercase;margin:0;letter-spacing:.01em}}h2 small{{font:600 13px Inter;color:#9aa0b3;text-transform:none;margin:0 10px 0 6px}}.arr{{color:#ff6b1a;margin:0 8px}}
.meta{{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:8px 0 0}}.pct{{font:italic 34px/1 Anton;color:#ff8a3d}}.pl{{font:700 9.5px/1.1 Inter;letter-spacing:.12em;text-transform:uppercase}}.band{{border:1px solid #ff6b1a;border-radius:99px;padding:2px 10px;font:italic 14px Anton;text-transform:uppercase;color:#ff8a3d}}
.tag{{font-size:12px;color:#b9bccb;background:#0b0d12;border-radius:8px;padding:3px 8px}}.tag.ok{{color:#8fd6b4}}.tag.warn{{color:#f0c36b}}
.courts{{display:grid;grid-template-columns:1fr 1fr 1.05fr;gap:14px;margin-top:14px;align-items:start}}.court{{width:100%;background:#10131a;border-radius:14px;display:block}}figure{{margin:0}}figcaption{{font-size:12px;color:#9aa0b3;margin-top:4px}}
.k{{font:700 11px Inter;letter-spacing:.08em;text-transform:uppercase;color:#8fd6b4;margin:0 0 2px}}.k+p{{margin-top:0}}.txt p{{margin:0 0 10px}}table{{width:100%;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums}}td,th{{padding:3px 4px;border-top:1px solid #222838;text-align:right}}td:first-child,th:first-child{{text-align:left;color:#b9bccb}}th{{color:#9aa0b3;font-weight:600}}
.note{{color:#9aa0b3;font-size:13px}}@media(max-width:820px){{.courts{{grid-template-columns:1fr 1fr}}.txt{{grid-column:1/-1}}h2{{font-size:21px}}}}</style></head><body><main>
<h1>Shooting DNA <span>/</span> star shortlist</h1>
<p class="lede">The frozen Shot Patterns engine, unchanged, run across all 8,990 qualified seasons since 1996-97. I then looked for comparisons between 93 recognizable stars (at least four All-Star selections, two All-NBA selections or an MVP), from any season of their careers. Star status only decided which results to look at, never the calculation. Among their All-Star or All-NBA seasons alone, 38 star pairs reach the 90th percentile; these 17 are the most convincing on the charts. Ranked by strength, recognizability, how alike the charts look and how surprising the story is.</p>
<p class="note">Percentile: how close the two shot patterns are (where they shot and how often), from the first player's season. 50th = as close as a typical player is to his own next season. Teal dot: made. Orange ×: missed. Before 2013-14 many shots at the rim were recorded at the hoop centre, so older charts show a tighter rim cluster. "Would repeat a player" refers to the homepage rule that no player appears in two previews.</p>
{''.join(cards)}</main></body></html>'''
open('/home/claude/stars/index.html','w').write(doc); print(len(doc)//1024,'KB')
