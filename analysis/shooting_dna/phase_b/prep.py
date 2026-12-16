import pickle,numpy as np,sys
sys.path.insert(0,'/tmp/sdna'); from feat import *
S=pickle.load(open('/tmp/sdna/seasons.pkl','rb'))
rows=[]
for k,d in S.items():
    if not d.get('qualified'): continue
    n=len(d['x'])
    if n<200: continue
    h=n//2
    full=build(d); a=build({q:d[q][:h] for q in 'xymt'}); b=build({q:d[q][h:] for q in 'xymt'})
    rows.append(dict(pid=k[0],yr=k[1],name=d['name'],pos=d.get('pos'),arch=d.get('arch'),nba=d['nba'],full=full,A=a,B=b))
print(len(rows), 'qualified seasons with >=200 located FGA')
pickle.dump(rows,open('/tmp/sdna/pool.pkl','wb'))
