import numpy as np, pickle, sys
sys.path.insert(0,'/tmp/sdna'); from feat import *
from scipy.spatial.distance import cdist
rows=pickle.load(open('/tmp/sdna/pool.pkl','rb'))
yrs=np.array([r['yr'] for r in rows]); pids=np.array([r['pid'] for r in rows])
_S=pickle.load(open('/tmp/sdna/seasons.pkl','rb')); MP=np.array([_S[(r['pid'],r['yr'])]['mp'] for r in rows],float); del _S
def mats(key):
    zc=np.array([r[key]['zc'] for r in rows],float); dh=np.array([r[key]['dh'] for r in rows],float); gr=np.array([r[key]['gr'] for r in rows],float)
    zm=np.array([r[key]['zm'] for r in rows],float)
    return zc,dh,gr,zm
# league mixes per season from full pooled counts
ZC,DH,GR,ZM=mats('full')
Lz={y:ZC[yrs==y].sum(0)/ZC[yrs==y].sum() for y in np.unique(yrs)}
Lg={y:GR[yrs==y].sum(0)/GR[yrs==y].sum() for y in np.unique(yrs)}
Lfg={y:ZM[yrs==y].sum(0)/ZC[yrs==y].sum(0) for y in np.unique(yrs)}
def shares(c,alpha=0.5): c=c+alpha; return c/c.sum(1,keepdims=True)
# era standardization params from full seasons
def logit(p): return np.log(p/(1-p))
LZ=shares(ZC); mu={y:logit(LZ[yrs==y]).mean(0) for y in np.unique(yrs)}; sd={y:logit(LZ[yrs==y]).std(0) for y in np.unique(yrs)}
def era_z(zc,yv):
    l=logit(shares(zc)); return np.array([(l[i]-mu[y])/sd[y] for i,y in enumerate(yv)])
def rep(method,zc,dh,gr,yv):
    if method=='M0_3pa': return ((zc[:,4:].sum(1))/zc.sum(1))[:,None]
    if method=='M1_3zone':
        p=zc/zc.sum(1,keepdims=True); return np.c_[p[:,:2].sum(1),p[:,2:4].sum(1),p[:,4:].sum(1)]
    if method=='M2_zone7': return np.sqrt(shares(zc))
    if method=='M3_dist': p=dh/dh.sum(1,keepdims=True); return np.cumsum(p,1)*2  # W1 via cityblock
    if method=='M4_grid': return np.sqrt(shares(gr,0.2))
    if method=='M5_eraz': return era_z(zc,yv)
    if method in ('M7_rate','M8_eraRate'):
        half = zc.sum()< ZC.sum()*0.75
        mp = MP/2 if half else MP
        r=np.sqrt(zc*36/mp[:,None])
        if method=='M7_rate': return r
        out=np.empty_like(r)
        for y in np.unique(yv):
            m=yv==y; R=np.sqrt(ZC[yrs==y]*36/MP[yrs==y][:,None]); out[m]=(r[m]-R.mean(0))/R.std(0)
        return out/np.sqrt(7)
    if method=='M9_combo':
        a=rep('M6_eragrid',zc,dh,gr,yv); b=rep('M8_eraRate',zc,dh,gr,yv)
        import os; return np.c_[a, b*float(os.environ.get('W','0.35'))]
    if method=='M6_eragrid':
        p=shares(gr,0.2); L=np.array([Lg[y] for y in yv])+1e-4; q=p/L; q=q/q.sum(1,keepdims=True); return np.sqrt(q)
METRIC={'M0_3pa':'cityblock','M1_3zone':'cityblock','M2_zone7':'euclidean','M3_dist':'cityblock','M4_grid':'euclidean','M5_eraz':'euclidean','M6_eragrid':'euclidean','M7_rate':'euclidean','M8_eraRate':'euclidean','M9_combo':'euclidean'}
METHODS=list(METRIC)
