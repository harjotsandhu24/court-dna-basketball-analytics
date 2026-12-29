"""Phase B: calibration (fit TUNE, check HOLD), failure analysis on HOLD, named weak matches; frozen methods."""
exec(open('/tmp/sdna/t8.py').read().split("res={'tuning':{},'hold':{}}")[0])
import json, pickle
S=pickle.load(open('/tmp/sdna/seasons.pkl','rb'))
POS=np.array([S[(p,y)].get('pos') or '' for p,y in zip(pids,yrs)])
names=np.array([r['name'] for r in rows])
FROZEN={'SP_vol':0.35,'AE':0.35}
M={'Shot Patterns':('SP_vol',0.35),'Across Eras':('AE',0.35),'Raw court map':('SP_grid',0),'Seven zones':('Z7',0)}
out={}
fga36=ZC.sum(1)*36/MP
rng=np.random.default_rng(5)
for label,(m,w) in M.items():
    F=feats(m,ZC,GR,yrs,MP,w)
    pairs=[(i,key[(p,y+1)]) for i,(p,y) in enumerate(zip(pids,yrs)) if (p,y+1) in key]
    d=np.array([np.linalg.norm(F[i]-F[j]) for i,j in pairs]); hp=np.array([TUNE[i] for i,_ in pairs])
    q=np.quantile(d[hp],np.linspace(0,1,101))
    res_=lambda x: np.clip(np.round(100*(1-np.interp(x,q,np.linspace(0,1,101)))),0,99)
    chk=res_(d[~hp]); dec=(np.histogram(chk,bins=np.arange(0,101,10))[0]/len(chk)*100).round(1).tolist()
    # closest other player for HOLD queries
    idx=np.where(HOLD)[0]; best=[];vol=[];cross=[];role=[];gap=[];top=[]
    for s in range(0,len(idx),700):
        qq=idx[s:s+700]; D=cdist(F[qq],F)
        for j,i in enumerate(qq):
            dd=D[j]; dd[pids==pids[i]]=np.inf; k=int(np.argmin(dd)); best.append(dd[k]); top.append(k)
            vol.append(abs(np.log(fga36[k]/fga36[i]))); cross.append((yrs[i]>=2014)!=(yrs[k]>=2014)); role.append(POS[i]!=POS[k] and POS[i]!='' and POS[k]!='')
            gap.append(abs(yrs[k]-yrs[i]))
    rb=res_(np.array(best))
    # random baselines
    rr=rng.integers(0,N,len(idx)); rvol=np.abs(np.log(fga36[rr]/fga36[idx])); rcross=((yrs[idx]>=2014)!=(yrs[rr]>=2014)); rrole=(POS[idx]!=POS[rr])
    out[label]=dict(method=m,w=w,calib_deciles_hold=dec,closest_median=float(np.median(rb)),closest_p10=float(np.percentile(rb,10)),share_below50=float(np.mean(rb<50)),
        bands={b:float(np.mean((rb>=lo)&(rb<hi))) for b,(lo,hi) in {'90+':(90,101),'75-89':(75,90),'50-74':(50,75),'<50':(0,50)}.items()},
        volume_logratio_median=float(np.median(vol)),volume_random=float(np.median(rvol)),volume_over_1_5x=float(np.mean(np.array(vol)>np.log(1.5))),
        cross_2014=float(np.mean(cross)),cross_2014_random=float(np.mean(rcross)),role_mismatch=float(np.mean(role)),role_random=float(np.mean(rrole)),median_year_gap=float(np.median(gap)))
    np.save(f'/tmp/sdna/q_{m}.npy',q)
    print(label,{k:(round(v,3) if isinstance(v,float) else v) for k,v in out[label].items()},flush=True)
json.dump(out,open('/tmp/sdna/t9.json','w'),indent=1)
