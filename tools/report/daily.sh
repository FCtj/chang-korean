#!/bin/bash
# 매일 밤 11시 사용자 현황 메일 (맥 launchd — tools/report/daily.plist)
#   1) node tools/report/usage.mjs — Supabase usage_report 함수(숫자만, 비밀 단어 필요)로 오늘 + 최근 7일 숫자 → 메일 글
#   2) claude -p 가 Gmail(claude.ai 연결)로 보냄 — 도구는 Gmail 보내기 하나만 허락
# 맥에만 두는 것 (저장소에 넣지 않음): ~/.config/chang-report/key (비밀 단어) · ~/.config/chang-report/to (받는 주소)
# 처음 한 번: bash tools/report/daily.sh --install · 지우기 --uninstall · 지금 한 번: bash tools/report/daily.sh [--days 7]
# 기록: ~/Library/Logs/chang-usage-report.log · 보낸 글: tools/_work/report/<날짜>/
set -uo pipefail
export PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH
export LANG=en_US.UTF-8
SRC=$(cd "$(dirname "$0")/../.." && pwd)
CONF=$HOME/.config/chang-report
LOG=$HOME/Library/Logs/chang-usage-report.log
PLIST=$HOME/Library/LaunchAgents/kr.needslab.usage-report.plist
log() { echo "$(date '+%F %T') $*"; }

if [ "${1:-}" = "--install" ]; then
  [ -s "$CONF/key" ] && [ -s "$CONF/to" ] || { echo "먼저 $CONF/key · $CONF/to 를 만들어 주세요"; exit 1; }
  sed "s#__SRC__#$SRC#g; s#__LOG__#$LOG#g" "$SRC/tools/report/daily.plist" > "$PLIST"
  launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null
  launchctl bootstrap "gui/$(id -u)" "$PLIST" && echo "✓ 예약함 (매일 23:00) — 기록 $LOG"
  exit 0
fi
if [ "${1:-}" = "--uninstall" ]; then
  launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null; rm -f "$PLIST"; echo "✓ 예약 지움"; exit 0
fi

cd "$SRC" || exit 1
TO=$(tr -d ' \n' < "$CONF/to")
OUT=tools/_work/report/$(TZ=Asia/Seoul date '+%F')${1:+-$(echo "$*" | tr -dc 'a-z0-9')}
log "── 시작 ($*)"
node tools/report/usage.mjs "$@" --out "$OUT" || { log "✗ 숫자 받기 실패"; exit 1; }
PROMPT=$(TO="$TO" OUT="$OUT" node -e '
const fs = require("fs"), o = process.env.OUT
const args = { to: [process.env.TO], subject: fs.readFileSync(o + "/subject.txt", "utf8"), htmlBody: fs.readFileSync(o + "/body.html", "utf8"), body: fs.readFileSync(o + "/body.txt", "utf8") }
console.log("mcp__claude_ai_Gmail__send_message 도구를 아래 JSON 인자 그대로(한 글자도 바꾸지 말고) 딱 한 번 불러. 다른 도구는 쓰지 마. 보낸 뒤 마지막 줄에 SENT <메시지 id> 만 써. 실패하면 FAILED <이유>.\n\n" + JSON.stringify(args))
')
for i in 1 2; do
  RES=$(printf '%s' "$PROMPT" | claude -p --model sonnet --allowedTools "mcp__claude_ai_Gmail__send_message" 2>&1 | tail -3)
  if echo "$RES" | grep -q '^SENT '; then log "✓ 보냄 → $(echo "$RES" | grep '^SENT ' | tail -1) · $(cat "$OUT/subject.txt")"; exit 0; fi
  log "✗ 보내기 실패 ($i): $RES"
  sleep 60
done
exit 1
