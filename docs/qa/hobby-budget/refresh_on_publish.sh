#!/bin/bash
# TEST-ONLY: refresh-on-publish end to end (local production build + fixture source).
W=/home/claude/refresh-e2e; APP=/home/claude/court-dna-basketball-analytics; PORT=3300
export LIVE_DATA_BASE_URL=http://localhost:9000/nba
reqs() { wc -l < $W/requests.log 2>/dev/null || echo 0; }
probe() { # label path
  local before=$(reqs)
  local out=$(curl -s -D $W/h.txt "http://localhost:$PORT$2" | sed 's/<!-- -->//g')
  local code=$(head -1 $W/h.txt | awk '{print $2}'); local cache=$(grep -i '^x-nextjs-cache' $W/h.txt | awk '{print $2}' | tr -d '\r')
  local through=$(echo "$out" | grep -o "Final scores through [A-Za-z]* [0-9]*" | head -1)
  local finals=$(echo "$out" | grep -o ">Final<" | wc -l)
  sleep 2; printf "%-52s %-22s %s %-6s | %-32s | finals=%-3s | source requests +%s\n" "$1" "$2" "$code" "${cache:--}" "${through:-}" "$finals" "$(( $(reqs) - before ))"
}
check() { printf "%-52s %s\n" "$1" "$(curl -s "http://localhost:$PORT/api/cron/refresh?check=1")"; }
cd $APP; pkill -f next-server; sleep 1; echo v1 > $W/current; : > $W/requests.log
(nohup npx next start -p $PORT > /tmp/e2e-srv.log 2>&1 &); sleep 6
probe "1 current-season date page (v1)" /daily/2026-11-28
probe "1 same page again" /daily/2026-11-28
probe "1 completed-season date page" /daily/2026-03-20
probe "1 completed-season game page" /game/0022500010
probe "1 current-season game page" /game/0022600010
check "2 check (first ever: stamp unseen)"
check "2 check again (same publication)"
probe "2 current page after first refresh (stale served)" /daily/2026-11-28
probe "2 ...next visit" /daily/2026-11-28
probe "2 completed-season page (must stay HIT)" /daily/2026-03-20
probe "2 completed-season game (must stay HIT)" /game/0022500010
probe "3 no publication: current page" /daily/2026-11-28
check "3 check, no new data"
probe "3 ...current page stays cached" /daily/2026-11-28
echo v2 > $W/current
check "4 SOURCE PUBLISHES v2: check"
check "4 check again"
probe "4 current page (stale, rebuilding)" /daily/2026-11-28
probe "4 ...next visit" /daily/2026-11-28
probe "4 date newly completed in v2" /daily/2026-12-02
probe "4 completed-season page (still HIT, untouched)" /daily/2026-03-20
probe "4 completed-season game (still HIT)" /game/0022500010
probe "4 current game page (stale, rebuilding)" /game/0022600010
probe "4 ...next visit" /game/0022600010
echo down > $W/mode
check "5 SOURCE DOWN: check"
echo ok > $W/mode
pkill -f next-server
