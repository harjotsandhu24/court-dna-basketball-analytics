import pickle, numpy as np, json, zlib
G=pickle.load(open('/tmp/sdna/games27.pkl','rb'))
def zones(x,y,t):
    x=x.astype(np.int32); y=y.astype(np.int32); d2=x*x+y*y
    z=np.where(d2<900,0,np.where(d2<10000,1,np.where(d2<25600,2,3)))
    return np.where(t==1,np.where(d2>=90000,6,np.where(y<=92,4,5)),z)
for g in G: g['z']=np.bincount(zones(g['x'],g['y'],g['t']),minlength=7)
L=sum(g['z'] for g in G); L=L/L.sum()
ALPHA=5; R=2000
def stat(o,p):
    n=o.sum(); e=n*p; m=o>0
    return 2*np.sum(o[m]*np.log(o[m]/e[m]))
def pval(o,b,seed):
    rng=np.random.default_rng(seed)
    a=b+ALPHA*L; ph=a/a.sum(); s=stat(o,ph); n=o.sum()
    P=rng.dirichlet(a,size=R); O=np.array([rng.multinomial(n,p) for p in P])
    E=n*ph; S=2*np.sum(np.where(O>0,O*np.log(np.where(O>0,O,1)/E),0),axis=1)
    return (1+np.sum(S>=s-1e-9))/(1+R), s
by={}
for g in G: by.setdefault(g['nba'],[]).append(g)
rows=[]
for pid,gs in by.items():
    gs.sort(key=lambda g:(g['date'],g['game']))
    tot=sum(g['z'] for g in gs)
    for k,g in enumerate(gs):
        n=g['z'].sum()
        if n<8: continue
        pre=sum((h['z'] for h in gs[:k]), np.zeros(7,int)); ng_pre=k
        retro=tot-g['z']
        seed=zlib.crc32(f"{pid}{g['game']}".encode())
        for kind,b,ngames in (('pre',pre,ng_pre),('retro',retro,len(gs)-1)):
            if b.sum()<50 or ngames<3: continue
            p,s=pval(g['z'],b,seed)
            rows.append(dict(kind=kind,n=int(n),nb=int(b.sum()),p=p,s=s))
json.dump(rows,open('/tmp/gsd/rows.json','w'))
print(len(rows))
