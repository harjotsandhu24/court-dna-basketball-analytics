"""Scratch loader (not in the repo): decode every historical shot file into per-shot arrays."""
import json, os, glob, numpy as np, pickle
ROOT='/home/claude/court-dna-basketball-analytics/public/data'
def dec(s):
    n=len(s)//5
    a=np.frombuffer(s.encode(),dtype=np.uint8).reshape(n,5)
    def b36(c):
        c=c.astype(np.int32); return np.where(c>=97,c-87,c-48)
    x=b36(a[:,0])*36+b36(a[:,1])-250
    y=b36(a[:,2])*36+b36(a[:,3])-100
    f=a[:,4].astype(np.int32)-48
    return x.astype(np.int16),y.astype(np.int16),(f&1).astype(np.int8),((f&2)>>1).astype(np.int8)
meta={}
for yr in range(1997,2027):
    for r in json.load(open(f'{ROOT}/seasons/{yr}.json')):
        meta[(r['player_id'],yr)]=dict(name=r['player'],team=r['team'],pos=r.get('pos_group'),g=r['g'],mp=r['mp'],qualified=r['qualified'],arch=r.get('archetype'))
seasons={}
for yr in range(1997,2027):
    for f in glob.glob(f'{ROOT}/shots/{yr}/*.json'):
        d=json.load(open(f)); 
        if not d.get('s'): continue
        x,y,m,t=dec(d['s'])
        seasons[(d['player_id'],yr)]=dict(x=x,y=y,m=m,t=t,nba=d.get('nba_id'),hoop=d.get('at_hoop_centre',0),**meta.get((d['player_id'],yr),{}))
print(len(seasons))
pickle.dump(seasons,open('/tmp/sdna/seasons.pkl','wb'))
