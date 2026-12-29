exec(open('search.py').read().split("res=[]")[0])
import json
name2id={}
for (p,y),m in meta.items(): name2id.setdefault(m['name'],p)
C=[("Michael Jordan",1998,"Kobe Bryant",2002),("Dirk Nowitzki",2003,"Mitch Richmond",1998),("LeBron James",2004,"Gary Payton",2003),
("LeBron James",2007,"Stephon Marbury",2003),("Jayson Tatum",2020,"Kyrie Irving",2018),("Anthony Edwards",2024,"Kyrie Irving",2018),
("Kobe Bryant",2013,"Devin Booker",2017),("Kobe Bryant",2004,"Allen Iverson",1998),("James Harden",2018,"Anthony Edwards",2022),
("Giannis Antetokounmpo",2015,"Rajon Rondo",2009),("Steve Nash",2002,"Dirk Nowitzki",2002),("Tim Duncan",1998,"Alonzo Mourning",1997),
("Shaquille O'Neal",2010,"Dwight Howard",2009),("Kevin Garnett",2009,"LaMarcus Aldridge",2009),("Tim Duncan",2006,"Pau Gasol",2007),
("Allen Iverson",2006,"Tracy McGrady",2001),("Dwyane Wade",2013,"Derrick Rose",2017),("Vince Carter",2007,"LeBron James",2010),
("Kawhi Leonard",2023,"Julius Randle",2021),("Kevin Durant",2024,"Kawhi Leonard",2023),("Damian Lillard",2024,"Jayson Tatum",2025),
("Chris Bosh",2006,"Grant Hill",1998),("Jason Kidd",2003,"Paul Pierce",2005),("Nikola Jokić",2017,"Kevin Love",2011),
("Stephen Curry",2011,"Paul George",2017),("Kobe Bryant",2007,"Paul Pierce",2004),("Kobe Bryant",2003,"Allen Iverson",2002),("LeBron James",2012,"Dwyane Wade",2010)]
Z=['rim','short','mid','long2','corner3','ab3','deep3']
lg={}
for yr in b.SEASONS:
    t=sum(shots[k]['sz'] for k in shots if k[1]==yr); lg[yr]=t/t.sum()
out=[]
for na,ya,nb,yb in C:
    a=(name2id[na],ya); bb=(name2id[nb],yb)
    if a not in idx or bb not in idx: print('missing',na,ya,nb,yb, a in idx, bb in idx); continue
    i=idx[a]; d=np.linalg.norm(F-F[i],axis=1); d[pids==a[0]]=np.inf; order=np.argsort(d); j=idx[bb]
    rank=int(np.where(order==j)[0][0])+1
    # rank among distinct players
    seen=[];
    for jj in order:
        if pids[jj] not in seen: seen.append(pids[jj])
        if pids[jj]==bb[0]: break
    prof=lambda k: dict(n=int(shots[k]['n']),per36=round(shots[k]['n']*36/meta[k]['mp'],1),z=[round(float(v),3) for v in shots[k]['sz']/shots[k]['n']],team=meta[k]['team'],stints=meta[k]['stints'],pos=meta[k]['pos'])
    rev_d=np.linalg.norm(F-F[j],axis=1); rev_d[pids==bb[0]]=np.inf
    out.append(dict(a=na,ya=ya,ida=a[0],b=nb,yb=yb,idb=bb[0],pct=round(float(pct(d[j])),1),rank=rank,player_rank=len(seen),closest=meta[keys[order[0]]]['name']+' '+str(keys[order[0]][1]),
      rev_pct=round(float(pct(np.linalg.norm(F[i]-F[j]))),1), rev_rank=int((rev_d<rev_d[i]).sum())+1, A=prof(a),B=prof(bb),La=[round(float(v),3) for v in lg[ya]],Lb=[round(float(v),3) for v in lg[yb]]))
json.dump(out,open('shortlist.json','w'),indent=0)
for o in out: print(f"{o['pct']:5.1f} #{o['rank']:<3}(player #{o['player_rank']}) rev#{o['rev_rank']:<4} {o['a']} {o['ya']} -> {o['b']} {o['yb']} | per36 {o['A']['per36']} vs {o['B']['per36']} | n {o['A']['n']} {o['B']['n']}")
