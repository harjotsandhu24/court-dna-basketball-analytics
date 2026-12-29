import pickle, numpy as np, json, zlib, sys
G=pickle.load(open('/tmp/sdna/games27.pkl','rb'))
def zones(x,y,t):
    x=x.astype(np.int32); y=y.astype(np.int32); d2=x*x+y*y
    z=np.where(d2<900,0,np.where(d2<10000,1,np.where(d2<25600,2,3)))
    return np.where(t==1,np.where(d2>=90000,6,np.where(y<=92,4,5)),z)
for g in G: g['z']=np.bincount(zones(g['x'],g['y'],g['t']),minlength=7)
L=sum(g['z'] for g in G); L=L/L.sum()
ALPHA=5; R=1000
def gstat(O,E):
    return 2*np.sum(np.where(O>0,O*np.log(np.where(O>0,O,1)/E),0),axis=-1)
def pval(o,b,seed,kappa):
    rng=np.random.default_rng(seed)
    a=b+ALPHA*L; ph=a/a.sum(); n=o.sum(); E=n*ph; s=gstat(o,E)
    P=rng.dirichlet(a,size=R)
    if kappa: P=np.array([rng.dirichlet(kappa*p+1e-9) for p in P])
    O=np.array([rng.multinomial(n,p) for p in P])
    return (1+np.sum(gstat(O,E)>=s-1e-9))/(1+R)
by={}
for g in G: by.setdefault(g['nba'],[]).append(g)
cases=[]
for pid,gs in by.items():
    gs.sort(key=lambda g:(g['date'],g['game']))
    tot=sum(g['z'] for g in gs)
    for k,g in enumerate(gs):
        if g['z'].sum()<8: continue
        pre=sum((h['z'] for h in gs[:k]), np.zeros(7,int))
        half=zlib.crc32(('gsd'+pid).encode())%2
        if pre.sum()>=50 and k>=3: cases.append(('pre',half,g['z'],pre,zlib.crc32(f"{pid}{g['game']}".encode())))
        if (tot-g['z']).sum()>=50 and len(gs)>=4: cases.append(('retro',half,g['z'],tot-g['z'],zlib.crc32(f"r{pid}{g['game']}".encode())))
out={}
for kappa in [int(a) for a in sys.argv[1:]]:
    res=[dict(kind=c[0],half=c[1],n=int(c[2].sum()),nb=int(c[3].sum()),p=pval(c[2],c[3],c[4],kappa)) for c in cases]
    out[kappa]=res
json.dump(out,open('/tmp/gsd/k_%s.json'%'_'.join(sys.argv[1:]),'w'))
