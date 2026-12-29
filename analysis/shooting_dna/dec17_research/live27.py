"""2026-27 per-game located shots with game boundaries, dates and minutes (data through the latest game date)."""
import pyarrow.parquet as pq, numpy as np, pandas as pd, pickle
ev = pq.read_table('/tmp/live27/game_events.parquet').to_pandas()
pl = pq.read_table('/tmp/live27/player_game_logs.parquet').to_pandas()
ev = ev[ev.game_id.astype(str).str.startswith('002') & (ev.is_field_goal == True) & ev.x.notna()]
pl = pl[pl.game_id.astype(str).str.startswith('002')]
mins = pl.set_index(['game_id', 'player_id'])['min'].to_dict()
date = pl.set_index('game_id')['game_date'].to_dict()
games = {}
for (g, p), e in ev.sort_values(['game_id', 'action_number']).groupby(['game_id', 'person_id']):
    games.setdefault(int(p), []).append(dict(game=g, date=str(date.get(g))[:10], min=float(mins.get((g, p), np.nan)),
        x=e.x.values.astype(np.int16), y=e.y.values.astype(np.int16), m=(e.shot_result == 'Made').values.astype(np.int8), t=(e.shot_value == 3).values.astype(np.int8)))
for p in games: games[p].sort(key=lambda r: (r['date'], r['game']))
cut = str(pl.game_date.max())[:10]
pickle.dump(dict(games=games, cutoff=cut), open('/tmp/sdna/d17_live.pkl', 'wb'))
# coordinate check against the historical convention (tenths of a foot, hoop at origin)
allx = np.concatenate([r['x'] for v in games.values() for r in v]); ally = np.concatenate([r['y'] for v in games.values() for r in v]); allt = np.concatenate([r['t'] for v in games.values() for r in v])
d = np.sqrt(allx.astype(float) ** 2 + ally.astype(float) ** 2) / 10
print('cutoff', cut, 'players', len(games), 'shots', len(allx), '| median 3PA distance ft', round(float(np.median(d[allt == 1])), 1), '| share under 3 ft', round(float((d < 3).mean()), 3))
