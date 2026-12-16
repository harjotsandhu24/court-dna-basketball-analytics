exec(open('/tmp/sdna/t13.py').read().split("res={}")[0])
names=np.array([r['name'] for r in rows])
ZS=['at the rim','in the short range (3-10 ft)','in the mid-range (10-16 ft)','on long twos','on corner threes','on above-the-break threes','on deep threes (30+ ft)']
def lab(i): return f"{names[i]} {yrs[i]-1}-{str(yrs[i])[2:]}"
def explain(i,j):
    si=ZC[i]/ZC[i].sum()*100; sj=ZC[j]/ZC[j].sum()*100; Li=Lz[yrs[i]]*100; Lj=Lz[yrs[j]]*100
    vi=ZC[i].sum()*36/MP[i]; vj=ZC[j].sum()*36/MP[j]
    a,b=names[i].split()[-1],names[j].split()[-1]
    out=[]
    # shared tendencies: both well above (or below) their own league in the same zone
    sh=[(min(si[z]/Li[z],sj[z]/Lj[z]),z) for z in range(7) if si[z]>=1.3*Li[z] and sj[z]>=1.3*Lj[z] and si[z]>=5]
    for _,z in sorted(sh,reverse=True)[:2]: out.append(f"Both took far more of their shots {ZS[z]} than most players: {si[z]:.0f}% and {sj[z]:.0f}% (league {Li[z]:.0f}% and {Lj[z]:.0f}%).")
    if not sh:
        z=int(np.argmax(si)); out.append(f"Both took their most shots {ZS[z]}: {si[z]:.0f}% and {sj[z]:.0f}%.")
    d=sj-si; z=int(np.argmax(np.abs(d)))
    if abs(d[z])>=5: out.append(f"Biggest difference: {b} took {'more' if d[z]>0 else 'fewer'} shots {ZS[z]} ({sj[z]:.0f}% vs {si[z]:.0f}%).")
    r=vj/vi
    if r>=1.25 or r<=0.8: out.append(f"Volume: {b} shot {'more' if r>1 else 'less'} often, {vj:.1f} attempts per 36 minutes to {a}'s {vi:.1f}.")
    else: out.append(f"Volume: similar, {vi:.1f} and {vj:.1f} attempts per 36 minutes.")
    if np.isfinite(A[i]).all() and np.isfinite(A[j]).all():
        ci=(1-A[i,0])*100; cj=(1-A[j,0])*100
        if abs(ci-cj)>=15: out.append(f"Creation: {a} made {ci:.0f}% of his twos without an assist, {b} {cj:.0f}% (Basketball-Reference).")
    return out
pairs=[(('jokicni01',2024),('sengual01',2026)),(('thompkl01',2016),('hieldbu01',2019)),(('derozde01',2017),('aldrila01',2015)),(('leeda02',2013),('stoudam01',2010)),(('hardeja01',2019),('gordoer01',2022)),(('onealsh01',2000),('bogutan01',2010)),(('curryst01',2016),('portemi01',2026))]
for a,b in pairs:
    if a not in key or b not in key: print('missing',a,b); continue
    i,j=key[a],key[b]; print('\n'+lab(i),'vs',lab(j)); [print('  -',s) for s in explain(i,j)]
# Shooting Evolution example: three share by season with 95% interval, Brook Lopez and Jayson Tatum
for pid in ['lopezbr01','tatumja01','curryst01']:
    ss=sorted([k for k in key if k[0]==pid],key=lambda k:k[1]); out=[]
    for k in ss:
        z=ZC[key[k]]; n=z.sum(); p=z[4:].sum()/n; se=np.sqrt(p*(1-p)/n); out.append(f"{k[1]-1}-{str(k[1])[2:]} {p*100:.0f}%±{1.96*se*100:.0f}")
    print(pid,' | '.join(out))
