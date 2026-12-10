#!/bin/bash
# 검수 일감을 Claude 에게 나눠 돌림 (도구 없이 글만) — 이미 답이 있는 묶음은 건너뜀 (다시 돌려도 됨)
#   bash tools/audit/run.sh <prompt.md> <묶음 폴더> [in 접두사=in] [out 접두사=out] [동시에 몇 개=4]
#   모델을 바꾸려면 AUDIT_MODEL=opus (없으면 Claude Code 기본 모델). 사용 한도에 걸리면 멈춤 — 풀린 뒤 같은 명령을 다시
set -u
PROMPT="$1"; DIR="$2"; IN="${3:-in}"; OUT="${4:-out}"; P="${5:-4}"
MODEL_ARGS=""; [ -n "${AUDIT_MODEL:-}" ] && MODEL_ARGS="--model $AUDIT_MODEL"
export PROMPT DIR IN OUT MODEL_ARGS
one() {
  f="$1"; n="${f##*/}"; n="${n#$IN-}"; n="${n%.json}"; o="$DIR/$OUT-$n.jsonl"
  [ -s "$o" ] && exit 0
  [ -e "$DIR/.limit" ] && exit 0
  for try in 1 2 3; do
    { cat "$PROMPT"; cat "$f"; } | perl -e 'alarm 1500; exec @ARGV' claude -p --tools "" $MODEL_ARGS > "$o.tmp" 2>>"$DIR/run.log"
    if grep -q '^\s*{' "$o.tmp"; then mv "$o.tmp" "$o"; echo "$(date +%H:%M:%S) ✓ $OUT-$n ($(grep -c '^\s*{' "$o")줄)" >> "$DIR/run.log"; exit 0; fi
    if grep -qi "limit" "$o.tmp"; then touch "$DIR/.limit"; echo "$(date +%H:%M:%S) ✗ 사용 한도 — 멈춤: $(head -c 120 "$o.tmp")" >> "$DIR/run.log"; rm -f "$o.tmp"; exit 0; fi
    echo "$(date +%H:%M:%S) ✗ $OUT-$n 다시 ($try)" >> "$DIR/run.log"; sleep $((try * 20))
  done
  rm -f "$o.tmp"
}
export -f one
rm -f "$DIR/.limit"
ls "$DIR"/$IN-*.json | xargs -P "$P" -I{} bash -c 'one "$@"' _ {}
[ -e "$DIR/.limit" ] && echo "사용 한도에 걸려 멈춤"
echo "끝: $(ls "$DIR"/$OUT-*.jsonl 2>/dev/null | wc -l | tr -d ' ') / $(ls "$DIR"/$IN-*.json | wc -l | tr -d ' ')"
