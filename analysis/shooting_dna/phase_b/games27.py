import pyarrow.parquet as pq, numpy as np, pandas as pd, pickle
B='/home/claude/sasrc/final/nba/stats/'
ev=pq.read_table(B+'game_events/season=2027/data.parquet').to_pandas()
pl=pq.read_table(B+'player_game_logs/season=2027/data.parquet').to_pandas()
ev=ev[ev.game_id.astype(str).str.startswith('002')&(ev.is_field_goal==True)&ev.x.notna()]
pl=pl[pl.game_id.astype(str).str.startswith('002')]
S=pickle.load(open('/tmp/sdna/seasons.pkl','rb'))
nba2bbr={}
for (p,y),d in S.items():
    if d.get('nba'): nba2bbr[int(d['nba'])]=p
mins=pl.set_index(['game_id','player_id'])['min'].to_dict(); fga=pl.set_index(['game_id','player_id'])['fga'].to_dict()
date=pl.set_index('game_id')['game_date'].to_dict()
games=[]
for (g,p),e in ev.groupby(['game_id','person_id']):
    games.append(dict(game=g,nba=p,bbr=nba2bbr.get(int(p)),date=str(date.get(g)),min=float(mins.get((g,p),np.nan)),box_fga=fga.get((g,p)),
        x=e.x.values.astype(np.int16),y=e.y.values.astype(np.int16),m=(e.shot_result=='Made').values.astype(np.int8),t=(e.shot_value==3).values.astype(np.int8)))
print(len(games),'player-games with located FGA; mapped to a bbr id:',sum(g['bbr'] is not None for g in games))
pickle.dump(games,open('/tmp/sdna/games27.pkl','wb'))
print(pd.Series([len(g['x']) for g in games]).describe().to_dict())
