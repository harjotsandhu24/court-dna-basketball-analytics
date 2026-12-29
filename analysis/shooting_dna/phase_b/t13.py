"""Do extra spatial details (left/right, finer cells, exact distance) or assisted shares improve Shot Patterns on
held-out players and untouched 2026-27 data? Tune any new weight on TUNE players only."""
exec(open('/tmp/sdna/t8.py').read().split("res={'tuning':{},'hold':{}}")[0])
import pickle, json
S=pickle.load(open('/tmp/sdna/seasons.pkl','rb'))
G=pickle.load(open('/tmp/sdna/games27.pkl','rb'))
def lr_grid(x,y):
    xi=x.astype(np.int32); yi=y.astype(np.int32); rim=(xi*xi+yi*yi)<1600
    h=np.histogram2d(np.clip(x[~rim]/10,-26.9,26.9),np.clip(y[~rim]/10,-5.4,31.9),bins=[np.arange(-27,27.1,3.0),GY])[0]
    return np.r_[rim.sum(),h.ravel()]
def fine_grid(x,y):
    xi=x.astype(np.int32); yi=y.astype(np.int32); rim=(xi*xi+yi*yi)<1600
    h=np.histogram2d(np.clip(np.abs(x[~rim])/10,0,25.9),np.clip(y[~rim]/10,-5.4,31.9),bins=[np.arange(0,26.1,2.0),np.arange(-5.5,32.6,2.0)])[0]
    return np.r_[rim.sum(),h.ravel()]
def dist1(x,y):
    d=np.sqrt(x.astype(float)**2+y.astype(float)**2)/10
    return np.histogram(np.clip(d,0,35.99),bins=np.arange(0,37,1))[0]
def ext(sl):
    out={'LR':[],'FINE':[],'DIST':[]}
    for r in rows:
        d=S[(r['pid'],r['yr'])]; n=len(d['x']); h=n//2; ix=slice(None) if sl=='full' else (slice(0,h) if sl=='A' else slice(h,None))
        x,y=d['x'][ix],d['y'][ix]
        out['LR'].append(lr_grid(x,y)); out['FINE'].append(fine_grid(x,y)); out['DIST'].append(dist1(x,y))
    return {k:np.array(v,float) for k,v in out.items()}
E={s:ext(s) for s in ['full','A','B']}
ast=np.array([[ (S[(r['pid'],r['yr'])].get('a2') if False else np.nan) ] for r in rows])
# Bbref assisted shares from the season files
sea={}
for yr in range(1997,2027):
    for rec in json.load(open(f'/home/claude/court-dna-basketball-analytics/public/data/seasons/{yr}.json')):
        sd=rec.get('shot_dna') or {}; sea[(rec['player_id'],yr)]=(sd.get('percent_assisted_x2p_fg'),sd.get('percent_assisted_x3p_fg'))
A=np.array([[np.nan if v is None else v for v in sea.get((p,y),(None,None))] for p,y in zip(pids,yrs)],float)
print('assisted coverage in pool',np.mean(~np.isnan(A).any(1)))
A_f=np.where(np.isnan(A),np.nanmean(A,0),A)
def F(var,sl,w):
    zc={'full':ZC,'A':ZA,'B':ZB}[sl]; gr={'full':GR,'A':GA,'B':GB}[sl]; mp=MP if sl=='full' else MP/2
    vol=np.sqrt(zc*36/mp[:,None])*0.35
    if var=='BASE': return np.c_[np.sqrt(shares(gr,0.2)),vol]
    if var=='LR': return np.c_[np.sqrt(shares(E[sl]['LR'],0.1)),vol]
    if var=='FINE': return np.c_[np.sqrt(shares(E[sl]['FINE'],0.1)),vol]
    if var=='DIST': return np.c_[np.sqrt(shares(gr,0.2)),vol,np.sqrt(shares(E[sl]['DIST'],0.2))*w]
    if var=='AST': return np.c_[np.sqrt(shares(gr,0.2)),vol,A_f*w]
def ev(var,w,mask,split=True):
    Ff=F(var,'full',w); FA=F(var,'A',w); FB=F(var,'B',w); idx=np.where(mask)[0]; r1=[];r2=[]
    for s in range(0,len(idx),700):
        q=idx[s:s+700]; D=cdist(Ff[q],Ff); D2=cdist(FA[q],Ff); dB=np.linalg.norm(FA[q]-FB[q],axis=1)
        for j,i in enumerate(q):
            d=D[j]; d[i]=np.inf
            if adj[i]: r1.append((d<min(d[a] for a in adj[i])).sum()/(N-1))
            d2=D2[j]; d2[i]=np.inf; r2.append((d2<dB[j]).sum()/(N-1))
    return dict(adj_top1=float(np.mean(np.array(r1)<0.01)),adj_median=float(np.median(r1)),split_top10=float(np.mean(np.array(r2)*(N-1)<10)))
res={}
for var,ws in [('DIST',[0.25,0.5,1.0]),('AST',[0.25,0.5,1.0])]:
    best=max((ev(var,w,TUNE)['adj_top1'],w) for w in ws); res[var+'_w']=best[1]; print('tuned',var,best,flush=True)
for var in ['BASE','LR','FINE','DIST','AST']:
    w=res.get(var+'_w',0); e=ev(var,w,HOLD); res[var]=e; print('HOLD',var,w,{k:round(v,4) for k,v in e.items()},flush=True)
# untouched 2026-27 (no Basketball-Reference assisted shares for the season in progress)
by={}
for g in G:
    if g['bbr'] and not np.isnan(g['min']): by.setdefault(g['bbr'],[]).append(g)
for var in ['BASE','LR','FINE','DIST']:
    Ff=F(var,'full',res.get(var+'_w',0)); ranks=[]
    for pid,gs in by.items():
        if (pid,2026) not in key: continue
        x=np.concatenate([g['x'] for g in gs]); y=np.concatenate([g['y'] for g in gs]); t3=np.concatenate([g['t'] for g in gs])
        if len(x)<200: continue
        mp=sum(g['min'] for g in gs); b=build({'x':x,'y':y,'m':np.zeros(len(x),np.int8),'t':t3})
        vol=np.sqrt(b['zc'][None]*36/mp)*0.35
        if var=='BASE': f=np.c_[np.sqrt(shares(b['gr'][None].astype(float),0.2)),vol]
        if var=='LR': f=np.c_[np.sqrt(shares(lr_grid(x,y)[None].astype(float),0.1)),vol]
        if var=='FINE': f=np.c_[np.sqrt(shares(fine_grid(x,y)[None].astype(float),0.1)),vol]
        if var=='DIST': f=np.c_[np.sqrt(shares(b['gr'][None].astype(float),0.2)),vol,np.sqrt(shares(dist1(x,y)[None].astype(float),0.2))*res['DIST_w']]
        d=np.linalg.norm(Ff-f,axis=1); t=key[(pid,2026)]; ranks.append((d<d[t]).sum()/N)
    r=np.array(ranks); res['u27_'+var]=dict(n=len(r),top1=float(np.mean(r<0.01)),median=float(np.median(r))); print('2026-27',var,res['u27_'+var],flush=True)
json.dump(res,open('/tmp/sdna/t13.json','w'),indent=1)
