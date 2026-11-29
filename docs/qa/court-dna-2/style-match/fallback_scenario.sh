#!/bin/bash
# TEST-ONLY: Style Match last-good behavior across failures and server instances, against the synthetic
# fixture source in docs/qa/court-dna-2/fallback (same layout as the real source; invented numbers).
# The app copy is built with STYLE_CACHE_SECONDS=20 and page revalidate 20 s so refreshes happen in the test.
set -u
APP=/home/claude/fallback-test; SRC=/home/claude/fixture-src; PORT=3300
export LIVE_DATA_BASE_URL=http://localhost:9000/nba STYLE_CACHE_SECONDS=20
start() { (cd $APP && nohup npx next start -p $PORT > /tmp/sm-srv-$1.log 2>&1 &); sleep 6; }
stop() { pkill -f "next-server"; pkill -f "next start"; sleep 1; }
src() { echo "$1" > $SRC/current; echo "$2" > $SRC/mode; }
probe() { # label path
  local html; html=$(curl -s -w "\n%{http_code}" "http://localhost:$PORT$2" | sed 's/<!-- -->//g'); local code=${html##*$'\n'}
  local style=$(echo "$html" | grep -o "Qualified so far: [0-9]* of [0-9]*, through [A-Za-z]* [0-9]*\|Style Match data isn.\{1,8\}t available right now" | head -1)
  local page=$(echo "$html" | grep -o "Scores are temporarily unavailable\|Player Evolution" | head -1)
  printf "%-52s HTTP %s | style: %s | page: %s\n" "$1" "$code" "${style:-none}" "${page:-?}"
}
pgrep -f "server.mjs $SRC" >/dev/null || (nohup node $SRC/server.mjs $SRC 9000 $SRC/mode > /tmp/sm-src.log 2>&1 &); sleep 1
clean_pages() { rm -rf $APP/.next/server/route-cache/APP_PAGE/*/\$/players; }
stop; src v1 ok; rm -rf $APP/.next/cache/fetch-cache; clean_pages
start A
probe "1 instance A, source ok (v1)" /players/1003700/current
src v2 ok; sleep 24; probe "2 new data (v2): regen request" /players/1003700/current; sleep 8; probe "2 ...next request" /players/1003700/current
src v2 down; sleep 24; probe "3 SOURCE DOWN, warm instance: regen" /players/1003700/current; sleep 8; probe "3 ...next request" /players/1003700/current
stop; start B; sleep 24
probe "4 NEW INSTANCE, source down, same page" /players/1003700/current; sleep 8; probe "4 ...next request" /players/1003700/current
probe "4 new instance, source down, never-rendered page" /players/1003705/current
stop; rm -rf $APP/.next/cache/fetch-cache; clean_pages; start C
probe "5 instance C, NO cache at all, source down" /players/1003708/current
src v2 ok; sleep 24; probe "6 SOURCE RECOVERED: regen" /players/1003708/current; sleep 8; probe "6 ...next request" /players/1003708/current
stop
