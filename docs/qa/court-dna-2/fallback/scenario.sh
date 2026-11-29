#!/bin/bash
# TEST-ONLY: drives the fixture source and two successive server processes to check fallback behavior.
set -u
APP=/home/claude/fallback-test; SRC=/home/claude/fixture-src; PORT=3300
export LIVE_DATA_BASE_URL=http://localhost:9000/nba
start() { (cd $APP && nohup npx next start -p $PORT > /tmp/fb-srv-$1.log 2>&1 &); sleep 5; }
stop() { pkill -f "next-server" ; sleep 1; }
probe() { # label path
  local html; html=$(curl -s -w "\n%{http_code}" "http://localhost:$PORT$2" | sed 's/<!-- -->//g'); local code=${html##*$'\n'}
  local through=$(echo "$html" | grep -o "Final scores through [A-Za-z]* [0-9]*" | head -1)
  local un=$(echo "$html" | grep -o "Scores are temporarily unavailable\|Scores are paused for a data check" | head -1)
  local stale=$(echo "$html" | grep -o "The latest update failed" | head -1)
  printf "%-46s %-22s HTTP %s | %s | %s | %s\n" "$1" "$2" "$code" "${through:-no data}" "${un:-}" "${stale:-}"
}
src() { echo "$1" > $SRC/current; echo "$2" > $SRC/mode; }
stop; src v1 ok; rm -rf $APP/.next/cache/fetch-cache
start A
probe "1 instance A, source ok (v1, through Nov 26)" /
probe "1 instance A, game page" /game/0022600001
src v2 ok; sleep 22; probe "2 new data published (v2): regen request" /; sleep 3; probe "2 ...next request shows v2" /
src v2 down; sleep 22; probe "3 SOURCE DOWN, warm instance: regen request" /; sleep 3; probe "3 ...next request" /
probe "3 source down, never-rendered route (warm)" /daily/2026-11-24
stop; start B
sleep 22; probe "4 NEW INSTANCE B, source still down" /; sleep 3; probe "4 ...next request" /
probe "4 new instance, never-rendered game page" /game/0022600005
probe "4 new instance, never-rendered player page" /players/1003700/current
stop; rm -rf $APP/.next/cache/fetch-cache; start C
probe "5 instance C, NO cached files, source down" /daily/2026-11-22
probe "5 ...player page" /players/1003701/current
src v2 ok; sleep 22; probe "6 SOURCE RECOVERED: regen request" /daily/2026-11-22; sleep 3; probe "6 ...next request" /daily/2026-11-22
src broken ok; sleep 22; probe "7 SCHEMA BREAK, warm instance: regen" /; sleep 3; probe "7 ...next request" /
stop; start D; sleep 22
probe "8 schema break, NEW instance: regen" /; sleep 3; probe "8 ...next request" /
probe "8 schema break, new instance, new route" /daily/2026-11-21
src v2 ok; sleep 22; probe "9 recovered from schema break: regen" /; sleep 3; probe "9 ...next request" /
stop
