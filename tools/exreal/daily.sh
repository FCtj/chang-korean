#!/bin/bash
# 일본어 · 영어 · 한국어판 예문을 실제 문장으로 — 하루 2번 자동 (10:30 · 22:30, 맥 launchd — tools/exreal/daily.plist)
#   1) Tatoeba(원어민 문장, CC BY 2.0 FR) 받기 · 후보 모으기 — 일주일에 한 번          tools/exreal/real.mjs index
#   2) 판마다 아직 초안 예문인 단어 n개 + 단어마다 후보 문장                           tools/exreal/real.mjs pick
#   3) 뜻이 맞는 문장 고르기 · 번역(초안)을 Claude 가 씀                              claude -p (도구 없이 글만)
#   4) 검사해서 ex-real.ts 에 넣음 → npm test → main 에 올리고 needslab.co.kr 배포 (일본어 · 한국어 소리는 GitHub 이 따라 만듦)
#   5) 실행마다 보고 기록 tools/exreal/daily-log.json → 대시보드 needslab.co.kr/ex-updates/ (tools/exreal/report.mjs)
# ⚠️ 작업용 따로 받은 저장소에서만 돌림 (git reset --hard 를 씀): 처음 한 번 bash tools/exreal/daily.sh --install
#   작업 저장소: ~/needslab/chang/ex-real-daily · 기록: ~/Library/Logs/chang-ex-real-daily.log
set -uo pipefail
export PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH
export LANG=en_US.UTF-8
JOB=${EX_REAL_JOB:-$HOME/needslab/chang/ex-real-daily}
LOG=$HOME/Library/Logs/chang-ex-real-daily.log
PLIST=$HOME/Library/LaunchAgents/kr.needslab.ex-real-daily.plist
# 한 번에 바꿀 단어 수 (판마다)
N_JA=${N_JA:-25}
N_EN=${N_EN:-25}
N_KO=${N_KO:-10}
log() { echo "$(date '+%F %T') $*"; }

if [ "${1:-}" = "--install" ]; then
  SRC=$(cd "$(dirname "$0")/../.." && pwd)
  if [ ! -d "$JOB/.git" ]; then
    mkdir -p "$(dirname "$JOB")"
    git clone -q "$(git -C "$SRC" remote get-url origin)" "$JOB" || exit 1
    git -C "$JOB" config user.name "$(git -C "$SRC" config user.name)"
    git -C "$JOB" config user.email "$(git -C "$SRC" config user.email)"
  fi
  touch "$JOB/.ex-real-job"
  sed "s#__JOB__#$JOB#g; s#__LOG__#$LOG#g" "$SRC/tools/exreal/daily.plist" > "$PLIST"
  launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null
  launchctl bootstrap "gui/$(id -u)" "$PLIST" && echo "✓ 예약함 (10:30 · 22:30) — 작업 저장소 $JOB · 기록 $LOG"
  exit 0
fi
if [ "${1:-}" = "--uninstall" ]; then
  launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null; rm -f "$PLIST"; echo "✓ 예약 지움"; exit 0
fi

# git reset 이 돌고 있는 이 파일을 바꿀 수 있어서, 복사본으로 다시 시작
if [ -z "${EX_REAL_COPY:-}" ]; then
  cp "$0" /tmp/chang-ex-real-daily-run.sh && EX_REAL_COPY=1 exec /bin/bash /tmp/chang-ex-real-daily-run.sh "$@"
fi
cd "$JOB" || { log "작업 저장소가 없어요: $JOB (--install 먼저)"; exit 1; }
[ -f .ex-real-job ] || { log "작업용 저장소가 아니에요 ($JOB) — 멈춤"; exit 1; }
mkdir /tmp/chang-ex-real-daily.lock 2>/dev/null || { log "이미 돌고 있음 — 건너뜀"; exit 0; }
trap 'rmdir /tmp/chang-ex-real-daily.lock' EXIT
log "── 시작"
export EX_AT=$(TZ=Asia/Seoul date '+%F %H:%M')
W=tools/_work/exreal
TAT=tools/_work/sources/tatoeba
FILES="src/data/ja/ex-real.ts src/data/en/ex-real.ts src/data/ex-real.ts tools/exreal/state-ja.json tools/exreal/state-en.json tools/exreal/state-ko.json tools/exreal/daily-log.json"
push() {
  for i in 1 2 3; do
    git push -q origin HEAD:main && return 0
    git pull -q --rebase origin main
  done
  return 1
}
fail() {
  log "$1"
  git reset -q --hard
  node tools/exreal/report.mjs record fail "$1" >/dev/null 2>&1 &&
    git add tools/exreal/daily-log.json && git commit -q -m "예문 실제 문장: 업데이트 실패 기록 $EX_AT [skip ci]" && push &&
    node scripts/bump-needslab.mjs >/dev/null 2>&1
  exit 1
}

git fetch -q origin main && git reset -q --hard origin/main || { log "git 받기 실패"; exit 1; }
mkdir -p tools/_work
LOCKSUM=$(shasum package-lock.json | cut -c1-40)
if [ ! -d node_modules ] || [ "$(cat tools/_work/.lock-sum 2>/dev/null)" != "$LOCKSUM" ]; then
  npm ci --no-audit --no-fund -s >/dev/null 2>&1 && echo "$LOCKSUM" > tools/_work/.lock-sum || fail "npm ci 실패"
fi

# 1) Tatoeba — 일주일에 한 번 새로 받음 (새 문장이 매일 늘어남)
mkdir -p $TAT $W
if [ ! -f $TAT/pool-jpn.tsv ] || [ -n "$(find $TAT/pool-jpn.tsv -mtime +7 2>/dev/null)" ]; then
  log "Tatoeba 받는 중"
  ok=1
  for f in jpn/jpn_sentences_detailed.tsv eng/eng_sentences_detailed.tsv kor/kor_sentences_detailed.tsv jpn/jpn-kor_links.tsv eng/eng-kor_links.tsv; do
    curl -sfL --max-time 600 "https://downloads.tatoeba.org/exports/per_language/$f.bz2" | bunzip2 > "$TAT/$(basename $f).tmp" && mv "$TAT/$(basename $f).tmp" "$TAT/$(basename $f)" || ok=
  done
  curl -sfL --max-time 300 https://downloads.tatoeba.org/exports/user_languages.tar.bz2 | tar xjf - -C $TAT || ok=
  if [ -n "$ok" ] || [ -f $TAT/jpn_sentences_detailed.tsv ]; then
    node tools/exreal/real.mjs index || fail "Tatoeba 후보 모으기 실패"
    node tools/exreal/real.mjs reset-none # 후보가 없던 단어를 다시 찾아봄
  else
    fail "Tatoeba 받기 실패"
  fi
fi

# 2) · 3) 판마다 고르고 Claude 에게 (셋을 함께 돌림, 10분 안)
for a in ja en ko; do
  n=N_$(echo $a | tr a-z A-Z); n=${!n}
  node tools/exreal/real.mjs pick $a $n || fail "$a 단어 고르기(pick) 실패"
  node -e "const p=require('./$W/pick-$a.json');console.log(JSON.stringify(p.map(({old,...w})=>w)))" > $W/pick-$a.min.json
  : > $W/rows-$a.jsonl
  if [ "$(cat $W/pick-$a.min.json)" != "[]" ]; then
    ( { cat tools/exreal/prompt-$a.md; cat $W/pick-$a.min.json; } | perl -e 'alarm 600; exec @ARGV' claude -p --tools "" > $W/rows-$a.jsonl 2>>"$LOG" || log "$a: claude 가 답하지 못함" ) &
  fi
done
wait
for a in ja en ko; do node tools/exreal/real.mjs apply $a $W/rows-$a.jsonl || fail "$a 넣기(apply) 실패"; done

# 4) 검사 — 걸린 단어만 빼고 다시, 그래도 안 되면 그 판은 이번에 넣지 않음
STATUS=ok
NOTE=
if ! npm test >$W/test.log 2>&1; then
  STATUS=retry
  ERR=$(grep -m3 '✗' $W/test.log | tr '\n' ' ')
  for a in ja en ko; do
    case $a in ko) PAT='^✗ ex-real\.ts'; F=src/data/ex-real.ts ;; *) PAT="^✗ $a/ex-real\.ts"; F=src/data/$a/ex-real.ts ;; esac
    if grep -qE "$PAT" $W/test.log; then
      git checkout -q -- $F && node tools/exreal/real.mjs unapply $a
      NOTE="$NOTE $a 판은 검사에 걸려서 이번에 넣지 않음."
    fi
  done
  # 어느 판인지 모를 때: 셋 다 이번 것을 빼고 다시
  if ! npm test >$W/test.log 2>&1; then
    git checkout -q -- src/data/ja/ex-real.ts src/data/en/ex-real.ts src/data/ex-real.ts
    for a in ja en ko; do node tools/exreal/real.mjs unapply $a; done
    NOTE="검사에 걸려서 이번 문장을 모두 뺌."
    npm test >$W/test.log 2>&1 || fail "검사 실패 — 이번 업데이트 버림 ($(grep -m3 '✗' $W/test.log | tr '\n' ' '))"
  fi
  NOTE="$NOTE ($ERR)"
  log "$NOTE"
fi
node tools/exreal/report.mjs record $STATUS "$NOTE" >/dev/null

SUM=$(node tools/exreal/report.mjs summary)
git add $FILES
git commit -q -F - <<EOF
예문 실제 문장 업데이트 $(date '+%F %H')시: $SUM

일본어 · 영어 · 한국어판 예문 ① 을 Tatoeba 원어민 문장으로 (tools/exreal/daily.sh 자동, 번역은 초안).

Co-Authored-By: Claude <noreply@anthropic.com>
EOF
push || { log "올리기 실패 (다음 실행 때 git reset 으로 버려짐)"; exit 1; }
node scripts/bump-needslab.mjs >/dev/null 2>&1 || log "배포 요청 실패 (15분 안에 자동 배포됨)"
log "끝 — $SUM · $(git rev-parse --short HEAD)"
