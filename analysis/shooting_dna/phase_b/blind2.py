"""Blinded human review data: 24 queries (8 named by the owner's request, 16 by hash order among held-out seasons with
600+ located shots); each method's closest other player; candidates deduplicated and lettered at random. Key kept apart."""
exec(open('/tmp/sdna/t8.py').read().split("res={'tuning':{},'hold':{}}")[0])
import json, pickle, zlib
S=pickle.load(open('/tmp/sdna/seasons.pkl','rb'))
names=np.array([r['name'] for r in rows])
NAMED=[('curryst01',2016),('hardeja01',2019),('lillada01',2020),('antetgi01',2020),('onealsh01',2000),('jokicni01',2024),('derozde01',2017),('thompkl01',2016)]
pool=[i for i in np.where(HOLD)[0] if ZC[i].sum()>=600 and (pids[i],yrs[i]) not in NAMED]
pool=sorted(pool,key=lambda i: zlib.crc32(f'review-{pids[i]}-{yrs[i]}'.encode()))[:16]
Q=[key[k] for k in NAMED]+pool
METH={'SP':('SP_vol',0.35),'AE':('AE',0.35),'GRID':('SP_grid',0),'Z7':('Z7',0)}
F={k:feats(m,ZC,GR,yrs,MP,w) for k,(m,w) in METH.items()}
lab=lambda i: f"{names[i]} {yrs[i]-1}-{str(yrs[i])[2:]}"
def prof(i):
    s=ZC[i]/ZC[i].sum()
    L=Lz[yrs[i]]
    return dict(player=names[i],season=f"{yrs[i]-1}-{str(yrs[i])[2:]}",team=S[(pids[i],yrs[i])]['team'],fga36=round(float(ZC[i].sum()*36/MP[i]),1),shots=int(ZC[i].sum()),
                shares=[round(float(v)*100,1) for v in s],league_three=round(float(L[4:].sum()*100),1),grid=[int(v) for v in GR[i]])
rng=np.random.default_rng(2027)
items=[];key_={}
order=list(range(len(Q))); rng.shuffle(order)
for n,qi in enumerate([Q[o] for o in order]):
    found={}
    for k in METH:
        d=np.linalg.norm(F[k]-F[k][qi],axis=1); d[pids==pids[qi]]=np.inf; j=int(np.argmin(d)); found.setdefault(j,[]).append(k)
    cands=list(found.items()); rng.shuffle(cands)
    letters='ABCD'
    items.append(dict(id=n+1,query=prof(qi),candidates=[dict(letter=letters[c],**prof(j)) for c,(j,_) in enumerate(cands)]))
    key_[n+1]={letters[c]:ms for c,(j,ms) in enumerate(cands)} | {'query':lab(qi),'named':(pids[qi],int(yrs[qi])) in NAMED}
json.dump(items,open('/tmp/sdna/review_items.json','w'))
json.dump(key_,open('/tmp/sdna/review_key.json','w'),indent=1)
print(len(items)); print([i['query']['player']+' '+i['query']['season'] for i in items])
print('candidates per item',[len(i['candidates']) for i in items])
