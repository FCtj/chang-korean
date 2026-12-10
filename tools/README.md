# 단어 데이터 작업 도구

앱에 들어간 단어 파일(`src/data/...`)을 만든 스크립트입니다. **이미 만든 결과는 저장소에 들어 있으므로**, 목록을 바꾸거나 단어를 더할 때만 다시 돌리면 됩니다.

- 모든 스크립트는 **저장소 루트에서** 실행합니다: `node tools/lao/build-lao.mjs`, `python3 tools/moe/parse-moe-en.py`
- 내려받은 원본과 중간 결과는 `tools/_work/` 에 둡니다 (git 에 안 올림). 다른 곳을 쓰려면 `CK_WORK=/경로` 환경 변수.
- "카드 만들기" 단계(뜻·그림·예문)는 원래 Claude 하위 에이전트 여러 개가 `SPEC-*.md` 를 읽고 JSON 을 쓴 뒤 `check-*.mjs` 로 검사했습니다. 다시 할 때도 같은 SPEC 과 검사기를 쓰면 됩니다.

## 1. 라오스어판 (`tools/lao/`)

| 순서 | 스크립트 | 하는 일 |
|---|---|---|
| ① | `build-lao.mjs` | 한국어판 단원(TOPIK 1~6급 · 상황별)의 한국어 단어 → 라오어 뜻 중 **라오스 정부 사전에 있는 말**만 → `src/data/lo/level-1..3.ts`, `daily-1..3.ts` (예문은 한국어판 예문의 라오어 번역) |
| ② | `freq.mjs` | HVULao_NLP 말뭉치로 라오어 단어 빈도 → `tools/_work/lao/freq.json` |
| ③ | `prep-freq.mjs` | 앱에 없는 자주 쓰는 말 1,000개 → 일감 `tools/_work/lao/freq-work/in-1..8.json` |
| ④ | (에이전트) | `SPEC-freq.md` 대로 `out-N.json` 작성 → `node tools/lao/check-freq.mjs in-N.json out-N.json` |
| ⑤ | `build-freq.mjs` | → `src/data/lo/freq-1.ts`, `freq-2.ts` (필수 ①②) + `index.ts` 레벨 순서 |
| 매일 | `gov-daily.sh` | 하루 3번(맥 launchd): `gov-new.py`(정부 누리집 새 글만) → `gov-daily.mjs pick 5`(라-라 사전 쪽 수 · 예문 갱신 + 새 낱말 후보) → `claude -p`(한국어 뜻 초안) → `gov-daily.mjs apply`(ko.tsv · daily-8.ts) → `npm test` → main 에 올림 · 배포. 받은 번호는 `tools/lao/lala/daily-state.json` · 실행 기록 `tools/lao/lala/daily-log.json` → 대시보드 needslab.co.kr/lo-updates/ (`gov-report.mjs`, 모양 `gov-report.html`) · 검사에 걸린 새 낱말은 그 말만 빼고 다시 |

필요한 원본 (`tools/_work/lao/`):
```bash
# LaoNLP (Apache-2.0) — 라오스 정부 lao-eng-dictionary.csv (MIT) · 위키낱말사전 목록이 들어 있음
pip download laonlp==1.3.0 --no-deps -d tools/_work/lao/dl
python3 -m zipfile -e tools/_work/lao/dl/laonlp-1.3.0-py3-none-any.whl tools/_work/lao/dl/whl
# HVULao_NLP 띄어쓰기 말뭉치 (빈도 계산에만 씀, 문장은 앱에 넣지 않음)
mkdir -p tools/_work/lao/hvu && cd tools/_work/lao/hvu
curl -LO https://raw.githubusercontent.com/HaHVU/HVULao_NLP/main/Datatrain10k/10ksegmented.txt
curl -LO https://raw.githubusercontent.com/HaHVU/HVULao_NLP/main/Datatest1k/testsegsent_1000.txt
```
라오 글자 → 로마자·한글 읽기는 앱 코드 `src/lao.ts` (음절 나누기는 LaoNLP 정규식을 옮긴 것).
**통역사 분야별 단어(daily-7) — 출처 기반 (tools/lao/situ/interp2/{legal,medical,economy,work}.mjs)** — 단어마다 6번째 칸에 출처가 있고 `node tools/lao/check-src-part.mjs <파일>` 가 실제 자료에 있는지 검사, `daily-7.mjs` 가 분야 파일을 합침 → `node tools/lao/build-situ.mjs` (출처는 앱 '?' 창에 보임):
- 고용허가제 한국어 표준교재 라오스어판 1·2권 (2019) 어휘 색인 · 한국은행 경제금융용어 700선 (2020): `bash tools/lao/fetch-sources.sh && python3 tools/lao/extract-sources.py`
- 라오스 관보 현행 법령 — 형법전(2018 시행, 라오어 원문 + 정부 영어본 2020) · 약사법(2025 개정): `python3 tools/lao/gazette-sources.py` (라오어 원문은 스캔이라 `apt-get install tesseract-ocr tesseract-ocr-lao` 로 글자 인식)
- 라오스 관보 현행 경제 법률 15개(소득세 2025 · 부가세 · 중앙은행 · 투자진흥 · 독립감사 2024 · 회계 · 결제제도 · 상업은행 2023 · 기업 · 외환관리 2022 · 관세 2020 · 증권 · 기업회생·파산 · 보험 · 조세관리 2019): `python3 tools/lao/gazette-econ.py` → `laws.json` (조 제목 + '용어 풀이' 조의 낱말, 영어본이 있으면 영어 제목) — 출처 칸 `LAW:<코드>:<조>` (한국어 용어가 한국은행 700선에 있으면 `LAW:bank:3|BOK:예금`)
- 자료와 뽑은 목록은 tools/_work/sources (저장소 밖). 1994 법률 용어집 · 2011 Hesperian 은 오래돼서 쓰지 않음
단어 찾기는 `node tools/lao/check-words.mjs <라오어…>` (사전에 있는지 · 영어 뜻 · 한글 읽기). 이미 있는 단원에 단어를 끼워 넣지 말 것 (문장 카드 번호가 밀림) — 새 단원으로.
상황별 ②(라오스 여행 · 연애·데이트 · 친구·생활)는 사람이 직접 쓴 원본 `tools/lao/situ/daily-4..6.mjs` → `node tools/lao/build-situ.mjs` 가 `src/data/lo/daily-4..6.ts` 를 만듦 (단어 사전 확인 · 예문에 단어 있는지 · 그림/뜻 겹침 검사, 읽기 자동). 새 말을 넣을 때는 원본만 고치고 다시 돌릴 것.
예문 · 상황 문장의 낱말 색(라오어 낱말 ↔ 한글 발음 같은 색): `node tools/lao/build-seg.mjs` → `src/data/lo/seg.ts` (정부 사전 + 앱 단어로 낱말 나누기). 라오 데이터나 음절 규칙을 바꾸면 다시 돌릴 것 (`npm test` 가 빠진 문장 수를 보여 줌).
`src/lao.ts` 규칙을 고치면 `node tools/lao/refresh-readings.mjs` — 상황 문장·예문 파일에 박혀 있는 한글 읽기(와 ໆ 가 든 단어의 로마자)를 새 규칙으로 다시 씀 (두 번 돌려도 바뀌는 것 없음).

## 2. 교육부 기본 어휘 (`tools/moe/`)

| 스크립트 | 하는 일 |
|---|---|
| `parse-moe-en.py` | 경기도교육청 PDF(2022 개정 영어과 [별표 3]) 텍스트 → `moe-en.json` (3,001개, `*` 초등 · `**` 중·고 공통) |
| `parse-moe-ja.py` | 국제교류기금 번역판 docx([別表I] 基本語彙表) → `moe-ja.json` |
| `prep-moe.mjs` | 앱에 이미 있는 카드 찾기 + 없는 단어 일감 (`tools/_work/drive/work/en-in-*.json`, `ja-in-1.json`) |
| `ipa-map.py` | 새 영어 단어 발음(CMU → IPA, 강세 위치 고침) |
| (에이전트) | `SPEC-cards.md` → `*-out-*.json`, 검사 `check-cards.mjs` |
| `build-moe.mjs` | → `src/data/en/moe-1..3.ts`, `src/data/ja/moe-1..2.ts` |

- 이미 뽑은 목록: `tools/moe/data/moe-en.json`, `moe-ja.json` (스크립트는 `tools/_work/drive/` 에서 읽으므로 복사해서 사용).
- 원본 파일(PDF·docx)은 사용자의 구글 드라이브 폴더에 있습니다 (링크는 사용자에게 문의). PDF 텍스트: `pdftotext -layout moe-english.pdf moe-english.txt`.
- 순서·발음에 쓰는 원본: `tools/_work/src-data/en/` (NGSL_12_stats.csv, word_ranks.csv, olp-cefrj-vocabulary-profile-1.5.csv), `src-data/cmu/cmudict.dict`, `src-data/jlpt/jiten_freq_global.csv` — 출처는 `src/data/en/SOURCES.md`, `src/data/ja/SOURCES.md`.

## 3. 일본어·영어판 처음 만들 때 (`tools/edition/`)
- `skeleton.py` / `daily-skeleton.py`: JLPT·TOEIC·생활 목록 → 단원 뼈대 · `spec2.md` / `spec2-daily.md`: 카드 만들기 지침 · `check-chunk.mjs`: 검사 · `build-ts.py` / `build-daily.py`: → `src/data/ja|en/*.ts`
- `fix-ipa-stress.py`: 영어 IPA 강세 표시를 음절 첫머리 앞으로 (`--write`)
- `emoji-compat.py`: Emoji 14 이후 그림을 예전 그림으로 바꾼 일회성 도구 (`npm test` 의 `check-emoji` 가 다시 생기지 않게 막음)

## 4. 화면 점검 (`tools/smoke/`)
빌드(`npm run build:single && npm run build:editions`) 후 저장소 루트에서 `node tools/smoke/<이름>.mjs`. 스크린샷은 `tools/_work/` 아래에 저장.
- `all-screens.mjs [lo|ko|ja|en] [--only=묶음,…] [--label=이름]`: **화면 전수 캡처 + 자동 검사** — 처음 화면 · 홈 · 코스 · 단원(코스마다 처음 · 끝 + 가장 긴 단어 · 뜻 · 예문 · 문장) · 카드 · ? 창 · 문제 · 결과 · 찾기 · 랭킹 · 설정 전부 · 어두운 테마 · 큰 글자 · 작은 폰 · (한국어판) 화면 언어마다. 검사: 가로 스크롤 · 화면 밖 · 잘린/넘친 글자 · 겹친/가려진 버튼 · 작은 버튼 · 깨진 그림 · undefined/NaN · 남은 한글 · 흐린 글자 · 콘솔 오류 → `tools/_work/all/<이름>/report.md` · `report.jsonl` (공용 도구 `all-lib.mjs`). 판 하나에 30분~1시간
- `all-sheets.mjs <이름> <화면 이름 정규식> [--flagged] [--cols=5] [--out=이름]`: 위 캡처에서 골라 격자 그림으로 묶기 (화면 종류별로 한눈에 훑어보기 — `pick-<이름>-NN.png`)
- `admin-feedback.mjs`: 관리자 📮 수정 요청 흐름 (새 요청 → 맡기기 → 복사 글 → 결과 붙여넣기)
- `login-attempts.mjs`: 카카오 버튼 → 오류/그냥 돌아옴이 로그인 시도 기록으로 가는지
- `offline.mjs`: 한 번 연 뒤 인터넷을 끊고 다시 열기 · 끊긴 동안 기록이 다시 연결되면 가는지
- `device-activity.mjs`: 로그인하지 않은 기기 기록이 서버로 가는지 (판마다)
- `lo-smoke.mjs` · `lo-freq-smoke.mjs`: 라오스어판 · `daily-smoke.mjs`: 판 두 번째 코스 · `toast-shot.mjs`: 공부 화면 안내(토스트) · `feedback-smoke.mjs`: 수정 요청 · `rank-shot2.mjs`: 랭킹(이름 가림·사진 모자이크 — `tools/_work/faces.json` 필요) · `smoke50.mjs`: 일본어·영어 발음 소리 · `carbon-shot.mjs`: 어두운 테마 로고
- Playwright 는 `require('playwright')` 를 먼저 찾고, 없으면 클라우드 환경 경로(`/opt/node22/...`)를 씁니다.

## 5. 수정 요청 처리 (`tools/feedback/`)
- `find-word.mjs <ko|ja|en|lo> "<단어 id 와 단어 또는 단어>"`: 수정 요청의 단어가 데이터 파일 어디에 있는지 (파일:줄). 처리 순서는 `docs/FEEDBACK.md`.
- `tools/exmore/`: 예문 ②③ 만들기 (지침 `SPEC-ja.md` · 검사 `check-ja.py`(SudachiPy 로 가나 읽기 대조) · 빌드 `build-ja.py`).

## 6. 한국어판 TOPIK 급 넓히기 (`tools/topik/`)
| 순서 | 스크립트 | 하는 일 |
|---|---|---|
| ① | `prep.mjs` | 국립국어원 학습용 어휘(`data/`) 중 TOPIK 에 없는 말 → 급 배치 · 25개씩 단원 · 일감 `tools/_work/topik/in-NN.json` (다른 코스에 있던 말은 뜻·예문을 그대로 씀) |
| ② | (에이전트) | `SPEC.md` 대로 `out-NN.json` (새 단어: 로마자·5개 언어 뜻·그림·예문 / 단원마다 문장 5개) → `node tools/topik/check.mjs NN` |
| ③ | `build.mjs` | → `src/data/track-topik-core.ts` · `tr-mn-core.ts` · `tr-ar-core.ts` · `ex-topik-core.ts` · `exmn-core.ts` · `exar-core.ts` |

## 예문을 실제 문장으로 — 일본어 · 영어 · 한국어판 (`tools/exreal/`)
- 하루 2번(10:30 · 22:30, 맥 launchd) `daily.sh`: 판마다 아직 초안인 예문 ①의 단어 n개(일본어 25 · 영어 25 · 한국어판 10)를 골라 **Tatoeba 원어민 문장**(모국어 수준 5인 사람이 쓴 것만, CC BY 2.0 FR) 후보를 붙이고 → Claude 가 뜻이 맞는 문장을 고르고 번역(초안) → 검사 → main · 배포.
- `real.mjs index` (Tatoeba 받은 파일 → 후보 `tools/_work/sources/tatoeba/pool-*.tsv`, 일주일에 한 번) · `pick <앱> <n>` · `apply <앱> <답.jsonl>`. 지시문 `prompt-ja.md` · `prompt-en.md` · `prompt-ko.md`.
- 결과: `src/data/ja/ex-real.ts` · `src/data/en/ex-real.ts` (레벨 EX 위에 덮어씀 — `src/data/ex-real-merge.ts`) · `src/data/ex-real.ts` (한국어판, `src/examples.ts` 가 덮어씀 — 예문 ②③ · 팁은 그대로). 한 줄마다 `src` = Tatoeba 문장 번호 → ? 창 예문 아래 링크.
- 못 바꾼 단어(맞는 문장 없음 · 후보 없음)는 `state-<앱>.json` 의 skip — Tatoeba 를 새로 받을 때 '후보 없음'만 다시 찾아봄.
- 검사 `scripts/check-ex-real.mjs` (npm test). 보고 `daily-log.json` → https://needslab.co.kr/ex-updates/ (`report.mjs`, 사이트 만들 때 생김).

## 7. 단어 · 문장 전수 검수 (`tools/audit/`)
앱에 들어 있는 카드(뜻 · 예문 · 번역 · 문장)를 Claude 가 묶음으로 읽고 고칠 것을 찾은 뒤, **어느 쪽이 지금 것인지 가린 채 A/B 로 다시 판정**해서 분명히 나은 것만 반영합니다 (2026-12-11 라오스어판 510건).
| 순서 | 명령 | 하는 일 |
|---|---|---|
| ① | `node tools/audit/core.mjs <판> export 40` | 일감 `tools/_work/audit/<판>/in-NNN.json` (카드마다 번호 n · 라오스어판은 정부 사전 영어 뜻을 근거로 같이) |
| ② | `bash tools/audit/run.sh tools/audit/prompt-<판>.md tools/_work/audit/<판>` | 묶음마다 `claude -p`(도구 없이) → `out-NNN.jsonl` (카드마다 ok 또는 고칠 칸). 끊겨도 같은 명령으로 이어서 · `AUDIT_MODEL=opus` |
| ③ | `node tools/audit/core.mjs <판> collect` → `vprep 50` | 후보 모으기(규칙 검사) → 눈 가린 확인 일감 `v-in-NNN.json` + 열쇠 `v-key.json` |
| ④ | `bash tools/audit/run.sh tools/audit/prompt-verify-<판>.md tools/_work/audit/<판> v-in v-out` → `core.mjs <판> vcollect` | A/B 판정 → 제안 쪽을 고른 것만 `accepted.json` |
| ⑤ | `node tools/audit/core.mjs <판> apply` → `npm test` | 데이터 파일에 반영 · 기록 `tools/audit/log-<판>.json` (전 · 후 · 까닭) |
- 판: `lo`(라오스어판, `app-lo.mjs`) · `ko-lo` `ko-thvi` `ko-mnar`(한국어판 언어 묶음, `ko.mjs` — 뜻은 `tr-fix.ts` FIX 로 덮어씀) · `ja`(`app-ja.mjs`). 단어 자체는 바꾸지 않음(메모 `notes.json` 으로만).
- 라오스어판: daily-4~7 은 원본(`tools/lao/situ/**.mjs`)과 `.ts` 를 같은 값으로 같이 고침, daily-8 은 `ko.tsv` 와 `daily-8.ts` 를 같이. 반영 뒤 읽기(`refresh-readings.mjs`) · 낱말 색(`build-seg.mjs`)을 다시 만듦.
- 철자 두 가지 중 어느 쪽에 근거가 있는지: `node tools/audit/lo-spell-check.mjs <옛> <새>` (정부 사전 · 정부 글에 나온 횟수).
