"""Dec 16 research (not in the app): B multi-game windows, C assisted shares, D Across Eras at 600 shots."""
exec(open('/tmp/sdna/t8.py').read().split("res={'tuning':{},'hold':{}}")[0])
import pickle, json, zlib
out={}
qSP=np.load('/tmp/sdna/q_SP_vol.npy'); qAE=np.load('/tmp/sdna/q_AE.npy')
pctf=lambda d,q: 100*(1-np.interp(d,q,np.arange(101)/100))
W_SP=0.35; W_AE=0.35
FSP=feats('SP_vol',ZC,GR,yrs,MP,W_SP)
# ---------------- D: Across Eras, both seasons 600+ located shots
n_loc=ZC.sum(1)
FAE=feats('AE',ZC,GR,yrs,MP,W_AE); FAEa=feats('AE',ZA,GA,yrs,MP/2,W_AE); FAEb=feats('AE',ZB,GB,yrs,MP/2,W_AE)
big=n_loc>=600
def ev_ae(mask,pool):
    idx=np.where(mask)[0]; r1=[]; dec=[]
    P=np.where(pool)[0]
    for i in idx:
        d=np.linalg.norm(FAE[P]-FAE[i],axis=1); d[P==i]=np.inf
        for a in adj[i]:
            if not pool[a]: continue
            r1.append((d<np.linalg.norm(FAE[a]-FAE[i])).sum()/(len(P)-1))
            dec.append(pctf(np.linalg.norm(FAE[a]-FAE[i]),qAE))
    r1=np.array(r1); dec=np.array(dec)
    deciles=[float(np.mean((dec>=k*10)&(dec<(k+1)*10))) for k in range(10)]
    return dict(n=len(r1),top1=float(np.mean(r1<0.01)),median=float(np.median(r1)),deciles=deciles)
out['D_AE_600_hold']=ev_ae(HOLD&big,big)
out['D_AE_all_hold']=ev_ae(HOLD,np.ones(N,bool))
# split-half on 600+: half-season (300 shots each) -> ok as a stress check
out['D_note']='Across Eras restricted to seasons with 600+ located shots on both sides; calibration deciles use the Phase B AE quantiles'
print('D',{k:(v if not isinstance(v,dict) else {kk:(round(vv,3) if isinstance(vv,float) else vv) for kk,vv in v.items() if kk!='deciles'}) for k,v in out.items()},flush=True)
# ---------------- C: assisted shares
S=pickle.load(open('/tmp/sdna/seasons.pkl','rb'))
sea={}
for yr in range(1997,2027):
    for rec in json.load(open(f'/home/claude/court-dna-basketball-analytics/public/data/seasons/{yr}.json')):
        sd=rec.get('shot_dna') or {}; sea[(rec['player_id'],yr)]=(sd.get('percent_assisted_x2p_fg'),sd.get('percent_assisted_x3p_fg'))
A=np.array([[np.nan if v is None else v for v in sea.get((p,y),(None,None))] for p,y in zip(pids,yrs)],float)
miss=np.isnan(A).any(1)
out['C_coverage_by_season']={int(y):round(float(1-miss[yrs==y].mean()),3) for y in np.unique(yrs)}
out['C_missing_vs_volume']=dict(missing_median_shots=float(np.median(n_loc[miss])),present_median_shots=float(np.median(n_loc[~miss])),missing_qualified_share=float(miss.mean()))
Af=np.where(np.isnan(A),np.nanmean(A,0),A)
def F_ast(w,zc,gr,mp): return np.c_[np.sqrt(shares(gr,0.2)),np.sqrt(zc*36/mp[:,None])*W_SP,Af*w]
def hits(Fm,mask):
    idx=np.where(mask)[0]; h={}
    for s0 in range(0,len(idx),700):
        q=idx[s0:s0+700]; D=cdist(Fm[q],Fm)
        for j,i in enumerate(q):
            d=D[j]; d[i]=np.inf
            if adj[i]: h[i]=float((d<min(d[a] for a in adj[i])).sum()/(N-1)<0.01)
    return h
res_w={}
for w in [0.5,1.0,1.5,2.0,3.0]:
    hb=hits(F_ast(w,ZC,GR,MP),TUNE); res_w[w]=float(np.mean(list(hb.values())))
out['C_tune_weights']=res_w
wbest=max(res_w,key=res_w.get)
hB=hits(FSP,HOLD); hA=hits(F_ast(wbest,ZC,GR,MP),HOLD)
common=sorted(set(hB)&set(hA)); dif=np.array([hA[i]-hB[i] for i in common])
# paired bootstrap over players (cluster by player id)
pl=np.array([pids[i] for i in common]); up=np.unique(pl); rng=np.random.default_rng(7); boots=[]
grp={p:np.where(pl==p)[0] for p in up}
for _ in range(2000):
    s=rng.choice(up,len(up)); ii=np.concatenate([grp[p] for p in s]); boots.append(dif[ii].mean())
out['C_hold']=dict(w=wbest,base=float(np.mean([hB[i] for i in common])),ast=float(np.mean([hA[i] for i in common])),diff=float(dif.mean()),ci95=[float(np.percentile(boots,2.5)),float(np.percentile(boots,97.5))],n=len(common))
# missing-data effect: hold queries with real vs imputed assisted values
miss_c=np.array([miss[i] for i in common])
out['C_hold_by_missing']=dict(real=float(dif[~miss_c].mean()),imputed=float(dif[miss_c].mean()) if miss_c.any() else None,n_imputed=int(miss_c.sum()))
print('C',json.dumps({k:out[k] for k in ['C_tune_weights','C_hold','C_hold_by_missing','C_missing_vs_volume']}),flush=True)
# ---------------- B: last 5/10/20-game windows (2026-27 games through Dec 13)
G=pickle.load(open('/tmp/sdna/games27.pkl','rb'))
by={}
for g in G:
    if g['bbr'] and not np.isnan(g['min']): by.setdefault(g['bbr'],[]).append(g)
rng=np.random.default_rng(11)
B={}
for win in [5,10,20]:
    rows=[]
    for pid,gs in by.items():
        gs=sorted(gs,key=lambda g:(g['date'],g['game']))
        if len(gs)<win: continue
        # non-overlapping windows from the most recent backwards (avoids overlapping-window bias)
        for e in range(len(gs),win-1,-win):
            w=gs[e-win:e]
            x=np.concatenate([g['x'] for g in w]); y=np.concatenate([g['y'] for g in w]); t=np.concatenate([g['t'] for g in w]); mp=sum(g['min'] for g in w)
            if len(x)<40: continue
            bld=build({'x':x,'y':y,'m':np.zeros(len(x),np.int8),'t':t})
            f=np.r_[np.sqrt(shares(bld['gr'][None].astype(float),0.2))[0],np.sqrt(bld['zc']*36/mp)*W_SP]
            d=np.linalg.norm(FSP-f,axis=1)
            own=key.get((pid,2026)); d2=d.copy(); d2[pids==pid]=np.inf
            top=np.argsort(d2)[:3]
            # stability: resample the window's shots 20 times
            same=0; ov=0
            for _ in range(20):
                ii=rng.integers(0,len(x),len(x)); b2=build({'x':x[ii],'y':y[ii],'m':np.zeros(len(x),np.int8),'t':t[ii]})
                f2=np.r_[np.sqrt(shares(b2['gr'][None].astype(float),0.2))[0],np.sqrt(b2['zc']*36/mp)*W_SP]
                e2=np.linalg.norm(FSP-f2,axis=1); e2[pids==pid]=np.inf; t2=np.argsort(e2)[:3]
                same+=t2[0]==top[0]; ov+=len(set(t2)&set(top))/3
            rows.append(dict(n=len(x),own_rank=(float((d<d[own]).sum()/N) if own is not None else None),stay=same/20,overlap=ov/20,pct=float(pctf(d2[top[0]],qSP))))
    r=rows
    def band(lo,hi):
        s=[x for x in r if lo<=x['n']<hi]
        if not s: return None
        own=[x['own_rank'] for x in s if x['own_rank'] is not None]
        return dict(windows=len(s),own_top1=float(np.mean(np.array(own)<0.01)) if own else None,closest_stays=float(np.mean([x['stay'] for x in s])),top3_overlap=float(np.mean([x['overlap'] for x in s])),median_pct=float(np.median([x['pct'] for x in s])))
    B[win]={f'{lo}-{hi}':band(lo,hi) for lo,hi in [(40,100),(100,200),(200,400),(400,2000)]}
    print('B',win,json.dumps(B[win]),flush=True)
out['B']=B
json.dump(out,open('/tmp/research/out.json','w'),indent=1)
print('done')
