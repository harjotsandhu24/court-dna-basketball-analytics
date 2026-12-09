"""TEST-ONLY synthetic source in llimllib/nba_data's layout and schema (invented numbers, never used by the app)."""
import os, sys, json, random, datetime as dt
import pyarrow as pa, pyarrow.parquet as pq
random.seed(7)
OUT = sys.argv[1]; DAYS = int(sys.argv[2]) if len(sys.argv) > 2 else 40; BREAK = len(sys.argv) > 3 and sys.argv[3] == "schema"
S = 2027
teams = [(str(1610612737 + i), f"T{i:02d}", f"Team {i:02d}") for i in range(30)]
players = {t[0]: [str(1000000 + int(t[0][-2:]) * 100 + j) for j in range(13)] for t in teams}
start = dt.date(2026, 10, 20)
sched, games, tlog, plog, events = [], [], [], [], []
gid = 0
for d in range(DAYS + 3):
    day = start + dt.timedelta(days=d)
    order = teams[:]; random.shuffle(order)
    for k in range(0, 12, 2):
        gid += 1; g = f"00226{gid:05d}"; h, a = order[k], order[k + 1]
        played = d < DAYS
        st = dt.datetime.combine(day, dt.time(23, 30), tzinfo=dt.timezone.utc)
        sched.append(dict(season=S, game_id=g, game_date=day, start_time=st, game_type="regular_season", home_team_id=h[0], away_team_id=a[0], neutral_site=False,
                          status="final" if played else "scheduled", status_text="Final" if played else "7:30 pm ET", label=None, sub_label=None, arena_name="Arena", arena_city="City", arena_state="ST"))
        # Event metadata and overtime, deterministic and without extra random draws (the rest of the data is unchanged): a Cup
        # game in every day's first slot, an international neutral-site game every third day, overtime finals (owner, Dec 8 2026:
        # the scoreboard's event label overlapped the second team's score).
        if k == 0: sched[-1].update(label="Emirates NBA Cup", sub_label="East Group C")
        if k == 2 and d % 3 == 0: sched[-1].update(label="NBA Mexico City Game 2026", sub_label="Arena CDMX, Mexico City", neutral_site=True)
        if k == 4 and played and d % 2 == 0: sched[-1].update(status_text="Final/OT" if d % 4 else "Final/2OT")
        # The first unplayed day also has an in-progress game and a postponed one (Dec 2026: an in-progress status broke
        # into several short lines on the scoreboard card); its other games tip off in the evening.
        if d == DAYS and k == 2: sched[-1].update(status="in_progress", status_text="Q3 4:21")
        if d == DAYS and k == 6: sched[-1].update(status_text="PPD")
        # One game that day tips off at midnight ET, so whenever the suite runs on that (ET) day at least one game is past
        # tip-off and still awaiting a result, whatever the time of day (the scoreboard suite checks that state too).
        if d == DAYS and k == 8: sched[-1].update(start_time=dt.datetime.combine(day, dt.time(5, 0), tzinfo=dt.timezone.utc), status_text="12:00 am ET")
        if not played: continue
        games.append(dict(season=S, game_id=g, game_date=day, game_type="regular_season", home_team_id=h[0], away_team_id=a[0], neutral_site=False))
        tot = {}; tsum = {}
        for team, opp, home in ((h, a, True), (a, h, False)):
            pts_t = 0
            for j, p in enumerate(players[team[0]][:10]):
                fga = random.randint(2, 20); fgm = random.randint(0, fga); fg3a = random.randint(0, fga // 2); fg3m = min(fgm, random.randint(0, fg3a)); fta = random.randint(0, 8); ftm = random.randint(0, fta)
                pts = 2 * (fgm - fg3m) + 3 * fg3m + ftm; pts_t += pts
                plog.append(dict(season=S, game_id=g, player_id=p, team_id=team[0], opp_team_id=opp[0], game_date=day, home=home, win=None, min=float(random.randint(8, 38)) + 0.25,
                                 pts=pts, fgm=fgm, fga=fga, fg3m=fg3m, fg3a=fg3a, ftm=ftm, fta=fta, oreb=1, dreb=3, reb=4, ast=random.randint(0, 9), tov=random.randint(0, 4), stl=1, blk=0, pf=2, plus_minus=0))
                for s in range(fga):
                    three = s < fg3a; made = s < fgm
                    ang = random.uniform(0.2, 2.9); r = random.uniform(240, 290) if three else random.uniform(0, 220)
                    import math
                    events.append(dict(season=S, game_id=g, period=random.randint(1, 4), person_id=p, is_field_goal=True, shot_result="Made" if made else "Missed", shot_value=3 if three else 2, shot_distance=int(r / 10), x=int(r * math.cos(ang)), y=int(r * math.sin(ang)), home_score=None, away_score=None, home_team_id=h[0], away_team_id=a[0]))
            tot[team[0]] = pts_t
            tsum[team[0]] = {k: sum(r[k] for r in plog[-10:]) for k in ("fgm", "fga", "fg3m", "fg3a", "ftm", "fta")}
        for team, opp, home in ((h, a, True), (a, h, False)):
            win = tot[team[0]] > tot[opp[0]]
            tlog.append(dict(season=S, game_id=g, team_id=team[0], opp_team_id=opp[0], game_date=day, home=home, win=win, min=48.0, pts=tot[team[0]], **tsum[team[0]], oreb=10, dreb=34, reb=44, ast=25, tov=13, stl=7, blk=5, pf=18, plus_minus=tot[team[0]] - tot[opp[0]], poss=100.0))
        for r in plog[-20:]:
            r["win"] = tot[r["team_id"]] > tot[[t for t in tot if t != r["team_id"]][0]]
def w(name, rows):
    p = f"{OUT}/nba/stats/{name}/season={S}"; os.makedirs(p, exist_ok=True)
    pq.write_table(pa.Table.from_pylist(rows), f"{p}/data.parquet", compression="zstd")
if BREAK:
    for r in plog: r.pop("pts")  # simulate an upstream schema change
w("schedule", sched); w("games", games); w("team_game_logs", tlog); w("player_game_logs", plog); w("game_events", events)
w("team_seasons", [dict(season=S, team_id=t[0], nba_abbrev=t[1], full_name=t[2], is_nba=True, conference="East", division="Atlantic", cup_group=None) for t in teams])
w("player_seasons", [dict(season=S, player_id=p, name=f"Test Player {p[-4:]}", played=True) for ps in players.values() for p in ps])
now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
os.makedirs(f"{OUT}/nba", exist_ok=True)
json.dump({"datasets": {k: {"source": "stats", "first_season": S, "last_season": S, "seasons": 1, "updated": now} for k in ["schedule", "games", "team_game_logs", "player_game_logs", "team_seasons", "player_seasons", "game_events"]}}, open(f"{OUT}/nba/metadata.json", "w"))
print(OUT, "games", len(games), "player lines", len(plog), "shots", len(events), "last day", start + dt.timedelta(days=DAYS - 1))
