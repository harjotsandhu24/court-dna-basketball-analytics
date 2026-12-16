import json,glob,numpy as np
def band(r): n=r['n']; return '8-11' if n<12 else '12-15' if n<16 else '16-19' if n<20 else '20+'
def bb(r): nb=r['nb']; return '50-149' if nb<150 else '150-299' if nb<300 else '300+'
for f in sorted(glob.glob('k_*.json')):
    for k,res in json.load(open(f)).items():
        for kind in ['pre','retro']:
            for half in [0,1]:
                rr=[r for r in res if r['kind']==kind and r['half']==half]
                p=np.array([r['p'] for r in rr])
                s=' '.join(f"{b}:{np.mean([r['p']<0.05 for r in rr if band(r)==b])*100:.1f}" for b in ['8-11','12-15','16-19','20+'])
                s2=' '.join(f"{b}:{np.mean([r['p']<0.05 for r in rr if bb(r)==b])*100:.1f}" for b in ['50-149','150-299','300+'])
                print(f"kappa {k} {kind} half{half} n={len(rr)} all {np.mean(p<0.05)*100:.1f} | shots {s} | base {s2}")
