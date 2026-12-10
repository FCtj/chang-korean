#!/bin/bash
# 라오스어판 '정부 공문서 말' 하루 3번 자동 업데이트 (08 · 14 · 20시, 맥 launchd — tools/lao/gov-daily.plist)
#   1) 정부 누리집 새 글 받기 (KPL 국영 통신사 · 국회 · 재무부)        tools/lao/gov-new.py
#   2) 라-라 사전 쪽 수 · 예문 갱신 + 새 낱말 후보 최대 5개              tools/lao/gov-daily.mjs pick 5
#   3) 후보의 한국어 뜻 · 그림 · 주제 · 예문 번역을 Claude 가 씀 (초안)   claude -p (도구 없이 글만)
#   4) ko.tsv 에 더하고 daily-8.ts 다시 만듦 → npm test → main 에 올리고 needslab.co.kr 배포
#   5) 실행마다 보고 기록 tools/lao/lala/daily-log.json → 대시보드 needslab.co.kr/lo-updates/ (tools/lao/gov-report.mjs)
# ⚠️ 작업용 따로 받은 저장소에서만 돌림 (git reset --hard 를 씀): 처음 한 번 bash tools/lao/gov-daily.sh --install
#   작업 저장소: ~/needslab/chang/lao-gov-daily · 기록: ~/Library/Logs/chang-lao-gov-daily.log
set -uo pipefail
export PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH
export LANG=en_US.UTF-8
JOB=${LAO_GOV_JOB:-$HOME/needslab/chang/lao-gov-daily}
LOG=$HOME/Library/Logs/chang-lao-gov-daily.log
PLIST=$HOME/Library/LaunchAgents/kr.needslab.lao-gov-daily.plist
log() { echo "$(date '+%F %T') $*"; }

if [ "${1:-}" = "--install" ]; then
  SRC=$(cd "$(dirname "$0")/../.." && pwd)
  if [ ! -d "$JOB/.git" ]; then
    mkdir -p "$(dirname "$JOB")"
    git clone -q "$(git -C "$SRC" remote get-url origin)" "$JOB" || exit 1
    git -C "$JOB" config user.name "$(git -C "$SRC" config user.name)"
    git -C "$JOB" config user.email "$(git -C "$SRC" config user.email)"
  fi
  touch "$JOB/.gov-daily-job"
  sed "s#__JOB__#$JOB#g; s#__LOG__#$LOG#g" "$SRC/tools/lao/gov-daily.plist" > "$PLIST"
  launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null
  launchctl bootstrap "gui/$(id -u)" "$PLIST" && echo "✓ 예약함 (08 · 14 · 20시) — 작업 저장소 $JOB · 기록 $LOG"
  exit 0
fi
if [ "${1:-}" = "--uninstall" ]; then
  launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null; rm -f "$PLIST"; echo "✓ 예약 지움"; exit 0
fi

# git reset 이 돌고 있는 이 파일을 바꿀 수 있어서, 복사본으로 다시 시작
if [ -z "${GOV_DAILY_COPY:-}" ]; then
  cp "$0" /tmp/chang-lao-gov-daily-run.sh && GOV_DAILY_COPY=1 exec /bin/bash /tmp/chang-lao-gov-daily-run.sh "$@"
fi
cd "$JOB" || { log "작업 저장소가 없어요: $JOB (--install 먼저)"; exit 1; }
[ -f .gov-daily-job ] || { log "작업용 저장소가 아니에요 ($JOB) — 멈춤"; exit 1; }
mkdir /tmp/chang-lao-gov-daily.lock 2>/dev/null || { log "이미 돌고 있음 — 건너뜀"; exit 0; }
trap 'rmdir /tmp/chang-lao-gov-daily.lock' EXIT
log "── 시작"
export GOV_AT=$(TZ=Asia/Seoul date '+%F %H:%M')
GOV=tools/_work/sources/gov
rm -f $GOV/daily-pending.bak # 지난 실행 것을 되돌리지 않게
# 실패: 이번 변경은 버리고 실패만 기록해서 올림 (대시보드에 보이게)
fail() {
  log "$1"
  git reset -q --hard
  cp $GOV/daily-pending.bak $GOV/daily-pending.json 2>/dev/null
  node tools/lao/gov-report.mjs record fail "$1" >/dev/null 2>&1 &&
    git add tools/lao/lala/daily-log.json && git commit -q -m "라오스어판 정부 글: 업데이트 실패 기록 $GOV_AT [skip ci]" &&
    { git push -q origin HEAD:main || { git pull -q --rebase origin main && git push -q origin HEAD:main; }; } &&
    node scripts/bump-needslab.mjs >/dev/null 2>&1
  exit 1
}

git fetch -q origin main && git reset -q --hard origin/main || { log "git 받기 실패"; exit 1; }
# 재료: 정부 사전(LaoNLP) · node_modules (package-lock 이 바뀌었을 때만 다시)
if [ ! -d tools/_work/lao/dl/whl/laonlp/corpus ]; then
  python3 -m pip download -q laonlp==1.3.0 --no-deps -d tools/_work/lao/dl && python3 -m zipfile -e tools/_work/lao/dl/laonlp-1.3.0-py3-none-any.whl tools/_work/lao/dl/whl || { log "LaoNLP 받기 실패"; exit 1; }
fi
LOCKSUM=$(shasum package-lock.json | cut -c1-40)
if [ ! -d node_modules ] || [ "$(cat tools/_work/.lock-sum 2>/dev/null)" != "$LOCKSUM" ]; then
  npm ci --no-audit --no-fund -s >/dev/null 2>&1 && echo "$LOCKSUM" > tools/_work/.lock-sum || fail "npm ci 실패"
fi

mkdir -p $GOV
cp $GOV/daily-pending.json $GOV/daily-pending.bak 2>/dev/null
python3 tools/lao/gov-new.py || fail "정부 누리집에서 새 글 받기 실패"
PAGES=$(wc -l < $GOV/new-pages.jsonl | tr -d ' ')
if [ "$PAGES" = "0" ]; then
  log "새 글 없음"
  node tools/lao/gov-report.mjs record none >/dev/null
  git add tools/lao/lala/daily-state.json tools/lao/lala/daily-log.json && git commit -q -m "라오스어판 정부 글: 새 글 없음 [skip ci]" && git push -q origin HEAD:main
  exit 0
fi
node tools/lao/gov-daily.mjs pick 5 || fail "새 낱말 고르기(pick) 실패"

ROWS=$GOV/daily-rows.tsv
: > $ROWS
NPICK=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$GOV/daily-pick.json','utf8')).length)")
if [ "$NPICK" != "0" ]; then
  EXAMPLES=$(sed -n '2,7p' tools/lao/lala/ko.tsv | cut -f1-6)
  PROMPT="라오스어 학습 앱(한국인이 라오스어를 배움)의 '정부 공문서 말' 코스에 새 낱말을 넣으려고 해요.
아래 JSON 은 라오스 정부 누리집 새 글에서 고른 후보예요 (term=라오어 낱말, en=라오스 정부 라-영 사전 뜻, law=라오스 법이 정한 뜻, ex=정부 글 속 예문 일부, hangul=한글 발음).

$(cat $GOV/daily-pick.json)

후보마다 정확히 한 줄, 탭(\\t)으로 나눈 칸만 쓰세요. 다른 말 · 머리줄 · 코드 블록 없이.
  쓸 수 있는 말:  낱말<TAB>한국어 뜻<TAB>그림<TAB>주제<TAB>예문 번역
  못 쓰는 말:     낱말<TAB>DROP<TAB>까닭(짧게)
- 낱말: term 그대로 (한 글자도 바꾸지 말 것)
- 한국어 뜻: 공문서 · 뉴스에서 쓰는 짧은 한국어 낱말 (예: 투자 · 의회 의원 · 공포하다). 여러 뜻이면 가장 흔한 것 하나, 쉼표로 두 개까지
- 그림: 그 뜻을 나타내는 이모지 하나 — Emoji 13.0(2020) 이하만, 국기 · 피부색 · 성별 조합(ZWJ) · 변형 선택자가 있어야 그림이 되는 것(🗂️ ✒️ ⚙️ ☎️ 등) 쓰지 말 것
- 주제: gov(나라·정부·국회) law(법·재판·치안) econ(경제·재정·무역) soc(사회·교육·보건) intl(외교·국제 협력) land(농업·환경·자원) admin(공문서 표현) 중 하나
- 예문 번역: ex 를 자연스러운 한국어로 (문장 조각이면 조각 그대로, 끝맺음은 '~다' 체)
- DROP: 사람 · 곳 이름의 일부, 낱말이 아닌 조각, 문법 낱말끼리 붙은 말, 뜻을 확신할 수 없는 말
예전에 넣은 줄 (낱말 · 뜻 · 그림 · 주제 · 예문 · 예문 번역):
$EXAMPLES"
  # 도구 없이 글만 (10분 안)
  printf '%s' "$PROMPT" | perl -e 'alarm 600; exec @ARGV' claude -p --tools "" > $ROWS 2>>"$LOG" || log "claude 가 답하지 못함 — 새 낱말 없이 진행"
fi
node tools/lao/gov-daily.mjs apply $ROWS || fail "새 낱말 넣기(apply) 실패"

STATUS=ok
NOTE=
if ! npm test >$GOV/test.log 2>&1; then
  ERR=$(grep -m3 '✗' $GOV/test.log | tr '\n' ' ')
  # 검사에 걸린 낱말(따옴표 속 라오어)만 빼고 다시 — 그래도 안 되면 새 낱말 없이
  BAD=$(grep '✗' $GOV/test.log | perl -CSD -ne 'print "$1\n" while /"([\x{0E80}-\x{0EFF}]+)"/g' | sort -u)
  git checkout -q -- tools/lao/lala/ko.tsv src/data/lo/daily-8.ts
  STATUS=retry
  OK=
  if [ -n "$BAD" ]; then
    printf '%s\n' "$BAD" | awk -F'\t' 'NR==FNR{bad[$0];next} !($1 in bad)' - $ROWS > $ROWS.ok
    if node tools/lao/gov-daily.mjs apply $ROWS.ok >/dev/null && npm test >$GOV/test.log 2>&1; then
      OK=1
      NOTE="검사에 걸려서 뺀 낱말: $(printf '%s' "$BAD" | paste -sd ' ' - | sed 's/ / · /g') — $ERR"
    else
      git checkout -q -- tools/lao/lala/ko.tsv src/data/lo/daily-8.ts
    fi
  fi
  if [ -z "$OK" ]; then
    node tools/lao/gov-daily.mjs apply >/dev/null
    npm test >$GOV/test.log 2>&1 || fail "검사 실패 — 이번 업데이트 버림 ($(grep -m3 '✗' $GOV/test.log | tr '\n' ' '))"
    NOTE="검사에 걸려서 이번 새 낱말을 모두 뺌 — $ERR"
  fi
  log "$NOTE"
fi
node tools/lao/gov-report.mjs record $STATUS "$NOTE" >/dev/null

NEW=$(git diff -U0 tools/lao/lala/ko.tsv | grep -c '^+[^+#]')
WORDS=$(git diff -U0 tools/lao/lala/ko.tsv | grep '^+[^+#]' | cut -f1,2 | sed 's/^+//; s/\t/ /' | paste -sd '|' - | sed 's/|/ · /g')
git add src/data/lo/lala.ts src/data/lo/daily-8.ts tools/lao/lala/ko.tsv tools/lao/lala/daily-state.json tools/lao/lala/daily-log.json
git commit -q -F - <<EOF
라오스어판 정부 글 업데이트 $(date '+%F %H')시: 새 글 ${PAGES}쪽 · 새 낱말 ${NEW}개

라-라 사전 쪽 수 · 예문을 새 정부 글로 갱신 (tools/lao/gov-daily.sh 자동).
${WORDS:+새 낱말 (한국어 뜻 · 예문 번역은 초안): $WORDS}

Co-Authored-By: Claude <noreply@anthropic.com>
EOF
for i in 1 2 3; do
  git push -q origin HEAD:main && break
  git pull -q --rebase origin main
done || { log "올리기 실패 (다음 실행 때 git reset 으로 버려짐)"; exit 1; }
node scripts/bump-needslab.mjs >/dev/null 2>&1 || log "배포 요청 실패 (15분 안에 자동 배포됨)"
log "끝 — 새 글 ${PAGES}쪽 · 새 낱말 ${NEW}개 ${WORDS} · $(git rev-parse --short HEAD)"
