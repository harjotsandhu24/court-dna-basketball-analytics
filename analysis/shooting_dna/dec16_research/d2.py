exec(open('/tmp/sdna/t8.py').read().split("res={'tuning':{},'hold':{}}")[0])
import json
qAE=np.load('/tmp/sdna/q_AE.npy'); pctf=lambda d: 100*(1-np.interp(d,qAE,np.arange(101)/100))
F=feats('AE',ZC,GR,yrs,MP,0.35); n=ZC.sum(1)
def ev(mask,pool):
    P=np.where(pool)[0]; r=[]; dec=[]
    for i in np.where(mask)[0]:
        a=[x for x in adj[i] if pool[x]]
        if not a: continue
        d=np.linalg.norm(F[P]-F[i],axis=1); d[P==i]=np.inf
        da=min(np.linalg.norm(F[x]-F[i]) for x in a)
        r.append((d<da).sum()/(len(P)-1)); dec.append(pctf(da))
    r=np.array(r); dec=np.array(dec)
    return dict(n=len(r),top1=round(float(np.mean(r<0.01)),3),deciles=[round(float(np.mean((dec>=k*10)&(dec<(k+1)*10))),3) for k in range(10)])
o={'all':ev(HOLD,np.ones(N,bool)),'600':ev(HOLD&(n>=600),n>=600),'600_query_only':ev(HOLD&(n>=600),np.ones(N,bool))}
print(json.dumps(o)); json.dump(o,open('d2.json','w'))
