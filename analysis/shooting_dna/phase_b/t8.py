"""Phase B: re-tune on TUNE players only, freeze, evaluate on HOLD players and on untouched 2026-27 data."""
import sys, zlib, json; sys.path.insert(0,'/tmp/sdna')
from methods import *
N=len(rows); key={(p,y):i for i,(p,y) in enumerate(zip(pids,yrs))}
grp=np.array([zlib.crc32(('phaseB'+p).encode())%10 for p in pids])
TUNE=grp<6; HOLD=~TUNE
adj=[[key[(p,y+d)] for d in (-1,1) if (p,y+d) in key] for p,y in zip(pids,yrs)]
ZA,DA,GA,_=mats('A'); ZB,DB_,GB,_=mats('B')
gridsd=None
def feats(method,zc,gr,yv,mp,w):
    if method=='SP_grid': return np.sqrt(shares(gr,0.2))
    if method=='SP_vol':
        g=np.sqrt(shares(gr,0.2)); r=np.sqrt(zc*36/mp[:,None]); return np.c_[g, r*w]
    if method=='AE':
        p=shares(gr,0.2); L=np.array([Lg[y] for y in yv])+1e-4; q=p/L; q=q/q.sum(1,keepdims=True)
        r=np.sqrt(zc*36/mp[:,None]); out=np.empty_like(r)
        for y in np.unique(yv):
            m=yv==y; R=np.sqrt(ZC[yrs==y]*36/MP[yrs==y][:,None]); out[m]=(r[m]-R.mean(0))/R.std(0)
        return np.c_[np.sqrt(q), out/np.sqrt(7)*w]
    if method=='Z7': return np.sqrt(shares(zc))
def evaluate(method,w,mask):
    F=feats(method,ZC,GR,yrs,MP,w); FA=feats(method,ZA,GA,yrs,MP/2,w); FB=feats(method,ZB,GB,yrs,MP/2,w)
    idx=np.where(mask)[0]; r1=[];r2=[]
    for s in range(0,len(idx),700):
        q=idx[s:s+700]; D=cdist(F[q],F); D2=cdist(FA[q],F); dB=np.linalg.norm(FA[q]-FB[q],axis=1)
        for j,i in enumerate(q):
            d=D[j]; d[i]=np.inf
            if adj[i]: r1.append((d<min(d[a] for a in adj[i])).sum()/(N-1))
            d2=D2[j]; d2[i]=np.inf; r2.append((d2<dB[j]).sum()/(N-1))
    r1=np.array(r1); r2=np.array(r2)
    return dict(adj_median=float(np.median(r1)),adj_top1=float(np.mean(r1<0.01)),split_top10=float(np.mean(r2*(N-1)<10)),n_adj=len(r1),n_split=len(r2))
res={'tuning':{},'hold':{}}
best={}
for m,ws in [('SP_vol',[0.02,0.05,0.1,0.2,0.35]),('AE',[0.15,0.35,0.6,1.0])]:
    sc=[]
    for w in ws:
        e=evaluate(m,w,TUNE); res['tuning'][f'{m} w={w}']=e; sc.append((e['adj_top1'],w)); print('TUNE',m,w,{k:round(v,4) for k,v in e.items()},flush=True)
    best[m]=max(sc)[1]
print('frozen weights',best,flush=True)
for m,w in [('SP_grid',0),('SP_vol',best['SP_vol']),('AE',best['AE']),('Z7',0)]:
    e=evaluate(m,w,HOLD); res['hold'][m]=e; print('HOLD',m,w,{k:round(v,4) for k,v in e.items()},flush=True)
res['frozen']=best
json.dump(res,open('/tmp/sdna/t8.json','w'),indent=1)
