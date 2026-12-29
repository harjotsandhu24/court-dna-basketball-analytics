import sys, json, os, numpy as np, importlib.util, glob, zlib
R='/home/claude/court-dna-basketball-analytics'
spec=importlib.util.spec_from_file_location('b',R+'/scripts/build_shot_patterns.py'); b=importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
ROOT=R+'/public/data'
meta={}; shots={}
for yr in b.SEASONS:
    for r in json.load(open(f'{ROOT}/seasons/{yr}.json')):
        meta[(r['player_id'],yr)]=dict(name=r['player'],team=r['team'],mp=r['mp'],q=bool(r['qualified']),pos=r.get('pos_group'),stints=r.get('team_stints') or [])
    for p in glob.glob(f'{ROOT}/shots/{yr}/*.json'):
        if p.endswith('manifest.json'): continue
        f=json.load(open(p))
        if not f.get('s'): continue
        x,y,m,t=b.decode(f['s'])
        shots[(f['player_id'],yr)]=dict(n=len(x),zc=np.bincount(b.model_zones(x,y,t),minlength=7),gr=b.grid(x,y),sz=np.bincount(b.site_zones(x,y,t),minlength=7))
keys=sorted(k for k,s in shots.items() if meta.get(k,{}).get('q') and s['n']>=b.POOL_MIN)
ZC=np.array([shots[k]['zc'] for k in keys],float); GR=np.array([shots[k]['gr'] for k in keys],float); MP=np.array([meta[k]['mp'] for k in keys],float)
F=b.features(GR,ZC,MP)
q=np.array(json.load(open(ROOT+'/shot_patterns/meta.json'))['quantiles'])
pct=lambda d: 100*(1-np.interp(d,q,np.arange(101)/100))
H=json.load(open(ROOT+'/honors.json'))['players']
def honors(pid):
    h=H.get(pid,{}); asg=sum(1 for y,v in h.items() for a in v if a['k']=='allstar'); nba=sum(1 for y,v in h.items() for a in v if a['k']=='allnba'); mvp=sum(1 for y,v in h.items() for a in v if a['k']=='mvp')
    return asg,nba,mvp
def season_star(pid,yr): return any(a['k'] in ('allstar','allnba') for a in H.get(pid,{}).get(str(yr),[]))
pids=np.array([k[0] for k in keys]); idx={k:i for i,k in enumerate(keys)}
star_player={p for p in set(pids) if (lambda h: h[0]>=4 or h[1]>=2 or h[2]>=1)(honors(p))}
print('pool',len(keys),'star players',len(star_player))
starmask=np.array([p in star_player for p in pids])
seasonstar=np.array([season_star(p,y) for p,y in keys])
res=[]
for i,k in enumerate(keys):
    if not (starmask[i] and seasonstar[i] and shots[k]['n']>=b.QUERY_MIN): continue
    d=np.linalg.norm(F-F[i],axis=1); d[pids==k[0]]=np.inf
    order=np.argsort(d)
    closest=order[0]
    # best star partner whose season was a star season too
    cand=[j for j in order[:400] if starmask[j] and seasonstar[j]]
    for rank_j,j in enumerate(cand[:3]):
        rk=int(np.where(order==j)[0][0])+1
        res.append(dict(a=k,b=keys[j],pct=round(float(pct(d[j])),1),rank=rk,closest=keys[closest],closest_pct=round(float(pct(d[closest])),1)))
json.dump([dict(r,a=list(r['a']),b=list(r['b']),closest=list(r['closest'])) for r in res],open('/tmp/stars/pairs.json','w'))
print(len(res))

def best_between(p1,p2):
    out=[]
    for k in keys:
        if k[0]!=p1 or shots[k]['n']<b.QUERY_MIN: continue
        i=idx[k]; d=np.linalg.norm(F-F[i],axis=1); d[pids==p1]=np.inf; order=np.argsort(d)
        for j in np.where(pids==p2)[0]:
            out.append((round(float(pct(d[j])),1),k[1],keys[j][1],int(np.where(order==j)[0][0])+1))
    return sorted(out,reverse=True)[:3]
def best_star_for(p1,n=4):
    out=[]
    for k in keys:
        if k[0]!=p1 or shots[k]['n']<b.QUERY_MIN: continue
        i=idx[k]; d=np.linalg.norm(F-F[i],axis=1); d[pids==p1]=np.inf; order=np.argsort(d)
        for r,j in enumerate(order[:300]):
            if starmask[j]: out.append((round(float(pct(d[j])),1),k[1],meta[keys[j]]['name'],keys[j][1],r+1)); 
    out=sorted(out,reverse=True); seen=set(); res=[]
    for o in out:
        if o[2] in seen: continue
        seen.add(o[2]); res.append(o)
        if len(res)>=n: break
    return res
for a,c in [('bryanko01','jordami01'),('jordami01','bryanko01'),('duranke01','nowitdi01'),('curryst01','nashst01'),('hardeja01','doncilu01'),('jokicni01','duncati01'),('antetgi01','onealsh01'),('leonaka01','jordami01'),('tatumja01','duranke01'),('georgpa01','mcgratr01'),('anthoca01','nowitdi01'),('wadedw01','bryanko01')]:
    print(a,c,best_between(a,c))
for p in ['jordami01','bryanko01','duranke01','curryst01','hardeja01','doncilu01','jokicni01','antetgi01','leonaka01','georgpa01','tatumja01','anthoca01','garneke01','duncati01','onealsh01','mcgratr01','wadedw01','iversal01','jamesle01','nowitdi01']:
    print(p, best_star_for(p))
