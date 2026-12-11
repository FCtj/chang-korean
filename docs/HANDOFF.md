# 인수인계 — 지금 상태와 남은 일 (2026-12-01)

다른 Claude 세션(Claude Code · Cowork)이 이어서 작업할 수 있게 정리한 문서입니다. 작업 규칙은 [`CLAUDE.md`](../CLAUDE.md), 단어 데이터 도구는 [`tools/README.md`](../tools/README.md).

## 사이트
| 앱 | 주소 | 대상 |
|---|---|---|
| 회사 소개 (니즈랩 NeedsLab) | https://needslab.co.kr/ | |
| 한국어판 (Chang Korean) | https://needslab.co.kr/ko/ | 라오스·태국·베트남·몽골·레바논 사람이 한국어 |
| 일본어판 (Chang Japanese) | https://needslab.co.kr/ja/ | 한국인이 일본어 |
| 영어판 (Chang English) | https://needslab.co.kr/en/ | 한국인이 영어 |
| 라오스어판 (Chang Lao) | https://needslab.co.kr/lo/ | 한국인이 라오스어 |

**니즈랩 통합 (2026-12-01)**: 회사 소개와 앱 4개를 needslab.co.kr 한 사이트로 묶음.
- 배포: 저장소 `FCtj/needslab-site` 의 워크플로(push · 손으로 · 15분마다 이 저장소 main/lao-audio/ko-audio 가 바뀌었을 때)가 이 저장소 main 을 받아 `build:single` · `build:editions` · `build:needslab`(`scripts/make-needslab.mjs`) + 소리 파일 → Pages. 바로 올리려면 `node scripts/bump-needslab.mjs`. 개인정보처리방침 `/privacy.html` · `/delete-data.html`, `sitemap.xml`.
- 예전 주소 `fctj.github.io/chang-korean` 은 '다리'(`scripts/make-bridge.mjs`, 이 저장소 Pages): 열면 그 기기의 기록(localStorage `chang…` · `ck…` 키, `ck-upd` · `chang-login-pending` 제외)을 `#ck-import=`(base64url JSON)로 담아 같은 판의 새 주소로 보냄 → 새 앱(`scripts/make-standalone.mjs` IMPORT_JS)이 받아 저장(새 주소 쪽이 더 길면 그대로 둠)하고 주소에서 지움. 예전 서비스 워커는 지우고 version.json 을 바꿔 열려 있던 앱도 다리로 옴. `?code=` · `#access_token=` · `#admin` 도 그대로 넘김.
- 예전 갤럭시 앱(APK)은 소리 파일을 예전 주소(`lo/audio-lo/` · `audio-ko/`)에서 받으므로 다리에도 그대로 넣어 둠. 새 APK 는 `src/config.ts` `SITE_URL`(needslab.co.kr) 아래 `lo/audio-lo/` · `ko/audio-ko/`.
- 로그인: 웹은 지금 주소로 돌아옴 → Supabase Auth → URL Configuration 에 Site URL `https://needslab.co.kr/ko/` · Redirect URLs `https://needslab.co.kr/**` — 사용자가 2026-12-01 설정함 (예전 `https://fctj.github.io/chang-korean/**` 는 남겨 둬도 됨). 로그인 정보(토큰)는 주소로 옮기지 않음 → 새 주소에서 한 번 다시 로그인.
- 점검: `node tools/smoke/needslab-move.mjs` (두 주소를 브라우저 안에서 흉내 내어 기록이 따라오는지 9가지 확인).

## 회사 소개 사이트 (니즈랩 NeedsLab)
- 원본 `site/needslab/` (한 파일 HTML · 한국어/English · 밝게/어둡게) → `scripts/make-needslab.mjs` 가 needslab.co.kr 맨 위로, 앱 아이콘은 `store/`. 앱 링크는 `/ko/` `/ja/` `/en/` `/lo/`.
- 회사 정보(사업자등록증명 2026-11-23 발급 기준, 공개 정보만): 상호 니즈랩 · 대표 임태준 · 사업자등록번호 540-10-03426 · 경기도 성남시 중원구 자혜로113번길 3, B2호(은행동) · 개업 2026-06-01 · 정보통신업 / 응용 소프트웨어 개발 및 공급업. 주민번호·발급번호는 어디에도 넣지 않음.
  - 회사 사이트 아래쪽(`site/needslab/index.html` footer + JSON-LD), 개인정보처리방침 '9. 문의'(`scripts/make-standalone.mjs` 의 `operator` · `operatorEn`) 두 곳에 같은 내용 — 바뀌면 둘 다 고칠 것.
  - 문의 메일은 앱과 같은 `iamexample2@gmail.com` (`src/config.ts` `CONTACT_EMAIL`, 회사 사이트 스크립트 `CONTACT_EMAIL`).
  - 지금은 무료 앱이라 통신판매업 신고 번호 없음. 유료 결제를 붙이면 신고 후 아래쪽에 번호 추가.
- 도메인 **needslab.co.kr** (2026-11-29 가비아에서 삼, 예전 needslab.kro.kr 은 HTTPS 인증서가 안 나와서 바꿈): 저장소 `FCtj/needslab-site` (Pages Source = GitHub Actions, CNAME needslab.co.kr). 가비아 DNS: `@` A 4개(185.199.108~111.153) + `www` CNAME fctj.github.io. 연결 순서는 `site/needslab/README.md`.
  - 고치는 순서: 이 저장소 `site/needslab/` 를 고침 → main 에 push → `node scripts/bump-needslab.mjs` (needslab-site 저장소에는 워크플로 · README 만 있음).
  - **주의**: 저장소 이름을 `FCtj.github.io` 로 하고 도메인을 붙이면 예전 주소(fctj.github.io/chang-korean, 다리)까지 needslab.co.kr 로 옮겨져 예전 기기의 기록을 못 넘겨 줌. 별도 이름 저장소만 쓸 것.

## 한국어판 TOPIK 급 (2026-11-28 넓힘)
- 모든 단원이 **단어 25 + 문장 5**. 급마다 '필수 단어 ①…' 단원(`src/data/track-topik-core.ts`)을 이어 붙임: 1급 23단원 · 2급 23 · 3~5급 13 · 6급 12.
- 단어 목록: 국립국어원 「한국어 학습용 어휘 목록」(2003, `tools/topik/data/`) 등급 A → 1·2급 (빈도 순). 새 단어 358 + 다른 코스에 있던 말 224 + 예전 단원 끝에 덧붙였던 말 43(외운 기록은 `TOPIK_ID_MOVES` 로 옮김).
- 뜻·예문·문장은 초안 (도구 `tools/topik/`: prep → SPEC → check → build). 몽골어·아랍어 칸에는 한글을 넣지 않음(괄호 속 문형 힌트는 빼고 만듦).
- 같은 글자 다른 뜻(말·못·새·등·병): 이 단원 카드만 단어 id 로 뜻·예문 (`TOPIK_CORE_FIX`, `ex-topik-core.ts`).
- 다음 단계: 등급 B(1,454개 없음) → 3·4급, 등급 C(2,369개) → 5·6급 — 같은 도구로 prep 의 급 구성만 바꾸면 됨.

## 판별 내용
- **일본어판**: JLPT N5·N4·N3 (3,449) + 학교·생활 일본어 = 교육과정 기본 ①②(2022 개정 고교 「일본어」 기본 어휘표 896) → 생활 회화 ①②③(JMdict 상용어 900). 마스코트 시바견.
- **영어판**: TOEIC 450~900+ (TSL+NGSL 3,359) + 교육부 기본 어휘(2022 개정 [별표 3] 3,001 — 초등 801 · 중·고 공통 1,200 · 고교 선택 1,000). 마스코트 흰머리수리.
- **라오스어판**: 입문 263 · 필수① 500 · 초급 232 · 필수② 491 · 중급 664 + 상황별(여행·관광 183 · 식당·쇼핑 162 · 일·생활 492) = 2,989개 + 상황 문장 592.
  - 라오어는 라오스 정부 사전(lao-eng-dictionary, MIT)·위키낱말사전에 있는 말만. 필수 ①② 는 HVULao_NLP 말뭉치 빈도순.
  - 읽기는 `src/lao.ts` (로마자 · 한글, **성조 표시 없음**). 소리는 미리 만든 원어민 소리(아래 '라오어 원어민 소리').
  - 한글 읽기 규칙: ອ/ໍ/ເ◌າະ 의 [ɔ] 는 **ㅓ** (ຂໍໂທດ 커톳 · ຂອບໃຈ 컵짜이 · ລາກ່ອນ 라껀), ໆ 는 앞 음절 반복(ຫຼາຍໆ 라이라이). 규칙을 고치면 `node tools/lao/refresh-readings.mjs` 로 문장·예문에 박힌 한글 읽기도 다시 만듦
  - 마스코트 코끼리, 로고 = 라오스 국기 색 + 코끼리.
- 세 판 공통: 카카오·Facebook 로그인, 판마다 따로 기록(`edition_progress` · `edition_activity`)·랭킹(`edition_points`), 수정 요청, 카드 앞면 그림 숨김, 밝게/어둡게/기기 설정 테마.

## 일·알바: 식당·카페 코스 (2026-11-28 라오스용 전면 개편)
- 라오스 식당·카페에서 한국 손님을 맞는 직원용: 인사·자리 안내 · 주문 받기 · 음식 메뉴(쌀국수·찰밥·파파야 샐러드·신닷 + 삼겹살·김치찌개·라면) · 맛·부탁(고수 빼 주세요 · 안 맵게) · 음료·카페(비어라오 · 얼음 빼 주세요) · 계산·포장 (단어 150 · 문장 60).
- **카드 없음** — 현금 · QR 결제, 돈은 낍 · 달러 · 바트. 단원 키 새로(옛 키 greet·order·menu·kitchen·pay·shift) → 예전 식당 학습 기록은 새 단어에 안 붙음.
- 몽골어·아랍어는 코스 전용 지도(`TRACK_MN`/`TRACK_AR` in `tr-mn.ts`/`tr-ar.ts`) — 전체 지도에 넣지 않아 다른 코스의 같은 글자 뜻을 덮어쓰지 않음. 예문은 id 키(`ex-job-restaurant*.ts`).

## 📚 단어 검토 (관리자 화면 탭: 📮 요청 · 📚 단어 검토 · 📊 통계 · 👥 사람)
- 코스·단원을 고르고 카드마다 ✅ 괜찮음 · 🚫 제외 · ✏️ 고칠 곳. 표 `content_flags` (`20261128000000_content_review.sql` — 사용자가 2026-11-29 에 실행함).
- 🚫 제외: 앱이 시작할 때 `excluded_words()` 를 받아 이 기기에 저장 → **다음에 앱을 열 때** 그 카드를 단원에서 뺌 (`src/data/excluded.ts`, `tracks.ts` buildUnit). id 는 자리 번호라 다른 카드 기록은 그대로.
- ✏️ 고칠 곳: 메모가 📮 수정 요청에 'Claude 에게 맡김'(todo)으로 들어감 → 평소처럼 `docs/FEEDBACK.md` 흐름. 데이터에서 아예 지울 때는 그 자리 단어를 바꾸지 말고 **제외 상태로 두거나** 맨 뒤 `added` 로 새 단어를 붙임(번호 밀림 방지).

## 일·알바: 마사지샵 코스 (2026-11-28 전면 개편)
- 전문 용어(접수·노쇼·관절·소독…) 대신 **한국 손님(주로 해외 관광객)이 실제로 쓰는 쉬운 말**: 인사·기본 말 · 종류·시간·가격 · 몸 부위 · 세기·느낌 · 준비·자세 · 계산·인사 (단어 150 · 문장 62).
- 단원 키를 새로 정함(옛 키 booking·menu·body·pressure·care·service) → 예전 마사지 학습 기록은 새 단어에 붙지 않음(이 코스만 처음부터).
- 예문은 단어 id 로 둠(`ex-job-massage.ts`, `ex-job-massage-2.ts`) — 머리·물·친구처럼 다른 코스에도 있는 말의 예문을 덮어쓰지 않게. 몽골어·아랍어도 코스 전용 지도(`TRACK_MN`). 예전 마사지 지도가 다른 코스에 주던 값은 `tr-*-job-massage-legacy.ts` 로 그대로 둠.
- 라오스 기준: 카드 대신 현금 · QR 결제, 돈은 낍 · 달러.
- 사장님께 보여 줄 소개 자료(Slides): 마사지 가게용 · 식당 사장님용 — 앱 화면 사진은 `tools/_work/rest-deck-shots.mjs` 같은 방식으로 다시 찍음.

## 최근 바뀐 것 (git log 참고)
- **단어 · 문장 전수 검수 (2026-12-11, 사용자 요청 '라오어 1순위 · 한국어 2순위 · 일본어 3순위, 영어는 하지 말 것')**: `tools/audit/` — Claude(`claude -p`)가 카드를 전부 읽고 고칠 후보 → 어느 쪽이 지금 것인지 가린 A/B 확인 → 통과분만 반영. 라오스어판 515 + 철자 29 · 한국어판 라오어 444 · 태국 · 베트남어 706 (몽골 · 아랍어 · 일본어판은 같은 날 이어서). 기록 `tools/audit/log-*.json` · 대시보드 needslab.co.kr/fix-updates/. 단어 자체(표제어) 문제는 고치지 않고 메모로만 — `tools/_work/audit/<판>/notes.json` (git 밖, 라오스어판 157건: 태국어식 낱말 · 옛 철자 · 단어와 예문이 같은 문장 등)
- **화면 전수 캡처 (2026-12-11)**: `node tools/smoke/all-screens.mjs lo ko ja [--only=…]` → `tools/_work/all/<이름표>/report.md` + 묶음 그림(`all-sheets.mjs`). 1,960화면 자동 검사(가로 스크롤 · 화면 밖 · 잘림 · 넘침 · 겹침 · 대비 · 한글 남음 · 오류). 고친 것: 다른 판 설정의 수준 테스트 · 번역 검수 · 버전, 단원 목록 잘림, 긴 말 넘침. `npm test` 에 styles.css 괄호 짝 검사(`scripts/check-css.mjs`) 추가
- **관리자 📊 통계 개편 (2026-12-11)**: 안쪽 탭 7개 (`src/screens/admin/`), 점검 `tools/smoke/admin-stats.mjs`
- **빨리 누르기만 해서 점수 쌓기 막기 (2026-12-02)**: `MIN_CARD_MS = 1500`(store.ts) — 카드를 1.5초 넘게 봐야 '외웠어요' +1 ⭐ · '외웠어요 N개' 미션 · '본 카드'(addActivity words · '카드 N장 보기' 미션 · 공부한 날)로 셈. 빨리 누르면 진도(외운 표시)만 남고 점수 · 미션 없음 + 의심 신호(cheat.fast · 관리자 화면) + 3번 연달아면 🐢 안내(tooFastMark). Player 가 카드가 나온 시각(shownAt)을 재서 setStepKnown(w, step, on, viewMs) 에 넘김 · '본 카드'는 다음 카드가 나올 때 앞 카드를 셈. **계급 = 문제로 확인한 단어**(masteredCount: 졸업시험 통과 단원 + wordStats 맞힌 횟수 ≥ 1 이고 ≥ 틀린 횟수) — '외웠어요'만으로는 안 오름. 점검 `node tools/smoke/fast-tap.mjs` · rank-up.mjs.
- **계급 100단계 (2026-12-02, 사용자 요청)**: 동물 5마리가 20계급씩(1~20 🐣 · 21~40 🐰 · 41~60 🦊 · 61~80 🐯 · 81~100 🐲), 같은 동물 안에서 5계급마다 별(★~★★★★) — `mascot.ts` RANK_MAX · rankAnimalNo · rankStars. 기준 `RANK_WORDS` = 2.57 × (계급−1)^1.6 '제대로 외운 단어'(2: 3 · 5: 24 · 10: 86 · 21: 310 · 41: 940 · 61: 1,800 · 81: 2,850 · 100: 4,008). 미션 난이도 · 점수도 100단계 기준(목표 ×1 → ×2.1, 미션 5~8 ⭐, 세트 보너스 +최대 8).
- **계급 기준 다시 (2026-12-02)**: 사용자 '아무것도 안 했는데 5계급' — 수준 테스트가 기초 단계를 통과로 처리 → BASIC_RANK_FLOOR(단계 → 5 · 9 · 13 · 17계급)로 바로 올랐고, STEP 1 '외웠어요'도 셌음. 이제 `rankOf` = `masteredCount`(단원 마지막 STEP 에서 외운 단어 + 졸업시험 통과 단원의 단어, 수준 테스트로 건너뛴 단원 빼고) → `RANK_WORDS` 0 · 10 · 25 · 45 · 70(🐰) … 250(🦊) … 620(🐯) … 1300(🐲) · 1550 · 1850 · 2200(20계급). 기초 단계 보너스 없음. 앱을 열 때 예전 기억(rankSeen)이 지금보다 높으면 지금 계급으로 낮춤(그다음 오를 때 축하). 점검 rank-up.mjs.
- **Chang 이모티콘 (2026-12-01, 모든 판)**: 화면 글자 속 이모티콘 174개(⭐ 🎯 🔥 📸 🇰🇷 …)를 직접 그린 그림으로 — `tools/emoji/svg/emoji_u<코드>.svg`(그림 규칙 `tools/emoji/STYLE.md` · 목록 `list.json` 무리 A~F) → `python3 tools/emoji/build.py`(nanoemoji · COLRv0) → `src/assets/chang-emoji.woff2`(약 50KB) + `src/chang-emoji.css`(@font-face 'ChangEmoji' · unicode-range = 그린 글자만). 화면 글꼴 변수(--font-cute · --font-body · --font-ko · --font-lo · --font-th · --font-latin-vi · --font-emoji)와 포토존 캔버스 맨 앞에 ChangEmoji. **단어 카드 그림은 기기 이모티콘 그대로**: --font-word-emoji(카드 앞뒤 · 문제 보기 · 단어 목록 · ? 창 등 20곳). 새 이모티콘을 화면에 쓰면: 그림 추가(규칙대로) → list.json → build.py. 확인판 `node tools/emoji/sheet.mjs <A~F|all>`, 검사 `scripts/check-emoji-svg.mjs`(npm test — 그림 규칙 · 글꼴이 최신인지).
- **needslab.co.kr 홈페이지 개편 (2026-12-01)**: `site/needslab/index.html` = 사용자가 준 새 홈페이지(한국어 · English · ລາວ · ไทย · Tiếng Việt, ?lang= · 브라우저 언어) + `site/needslab/demo/`(업무 시스템 체험관: CRM · OA 렌탈 · 그룹웨어 · 인력관리 — 입력은 보는 사람 브라우저에만). make-needslab.mjs 가 demo 도 복사 · sitemap 에 demo. 예전 홈페이지는 git 기록에. 점검 needslab-move.mjs 의 앱 링크 확인을 새 모양(상대 주소)에 맞춤.
- **일본어판 소리 = Azure 신경망 음성 (2026-12-01)**: `tools/tts/gen-ja.mjs`(ja-JP-NanamiNeural, 속도 -5%) · `.github/workflows/ja-tts.yml`(매일 + gen-ja · ja 데이터가 바뀌면, 50분씩 최대 6번) → 'ja-audio' 브랜치 → FCtj/needslab-site 워크플로가 needslab.co.kr/ja/audio-ja/ 로(15분 확인 키에 ja-audio 포함). 단어 = 가나 읽기(src/audio.ts speechOf 와 같은 규칙, 가나 한 글자는 가타카나) · 예문 ①②③ = 문장 그대로. 약 17,000개 · 24만 자(무료 요금제 한 달 50만 자 — 한국어판 · 라오스어판과 나눠 씀, 다 못 만들면 다음 날 · 다음 달 이어서). 단어 먼저. 앱은 파일이 없으면 기기 음성. 점검 `node tools/smoke/ja-audio.mjs`(가짜 서버).
- **계급 20단계 · 미션 v2 · 랭킹 기본 = 이번 달 (2026-12-01 저녁)**:
  - 계급 1~20 = 동물 5마리 × 별 1~4개(1~4 🐣 · 5~8 🐰 · 9~12 🦊 · 13~16 🐯 · 17~20 🐲, `mascot.ts` rankAnimal · rankStars). `RANK_WORDS`(store.ts) 0 · 20 · 45 · 70 · 100 … 750 · 1000 · 1300 · 1700(다른 코스 외운 단어), 기초 과정 단계 n → 적어도 BASIC_RANK_FLOOR 1 · 5 · 9 · 13 · 17. 기초 과정 안의 5단계 이름은 '계급' → '단계'(stageN) — 홈 기초 과정 · 레벨 테스트 · 복습 · 승급시험.
  - 오늘의 미션 v2: 하루 3세트 × 3개(세트를 끝내면 새 3개, 0부터 셈), 세트마다 🔄 바꾸기 1번, 종류 = 카드 보기 · 외웠어요 · 공부 시간 · 묶음 끝내기 · 문제 맞히기(문제가 열렸으면). 목표 = 기본 × 계급(×1 → ×2.1) × 세트(×1 · 1.5 · 2). 점수 = 미션 5~8 ⭐(계급) + 세트 보너스 10 · 15 · 20(+계급 4마다 2) — 공부 점수 상한(하루 300 · 1시간 60)과 따로, 서버 'study' 하루 400 안.
  - 랭킹 탭 기본 = '이번 달'(이번 달 점수 합계), '실시간 · 오늘'은 두 번째.
- **계급은 모든 코스에서 (2026-12-01)**: 예전에는 기초 과정 승급시험으로만 계급이 올라서 TOPIK · 일·알바 · 육아 · 국적 코스 사람은 늘 1계급. 이제 `rankOf(s)` = max(기초 승급 currentTierNo, 다른 코스 외운 단어 수 RANK_WORDS 0/100/300/550/750 → 1~5계급). 오르면 '이제 깡총 토끼!' 띠(한국어판). 기초 과정 단원 열림은 그대로 currentTierNo. 점검 `node tools/smoke/rank-up.mjs`. **주의(이번에 겪음)**: store.ts 의 load() 는 파일이 처음 읽힐 때 돌아서, 그 안에서 아래쪽 const(RANK_WORDS 등)를 쓰면 오류 → 예전엔 처음 상태로 돌아가 저장된 기록을 덮을 수 있었음. 이제 load() 의 정리 단계 오류는 기록을 그대로 두고 넘어감.
- **한국어판 문장 풀이 (2026-12-01)**: 상황 문장(phrase) 1,071개 전부 — '?' 창 '🧩 낱말 풀이': 어절마다 품사 색(명사 파랑 · 동사 빨강 · 형용사 초록 · 부사 주황 · 꾸밈말 보라 · 인사 청록) + 번호, 낱말 칩(번호 · 사전꼴 · 내 언어 뜻), 내 언어 번역 속 같은 뜻 부분도 같은 색 · 번호, 품사 풀이. 데이터 `src/data/ko-align.ts`(이 파일이 원본 · 문장마다 어절 · 사전꼴 · 품사 + lo · th · vi · mn · ar 번역 속 부분, 번역 칸 19,132/20,640 = 93%) — 처음 만들기 tools/_work/koalign(in-N.jsonl → out-N.json, `tools/i18n/ko-align-check.mjs` 오류 0) → `tools/i18n/ko-align-build.mjs`. 검사 `scripts/check-ko-align.mjs`(npm test) · 화면 `node tools/smoke/ko-align.mjs`. 화면 `src/koSentence.tsx`(WordHelp KoPhraseParts). **문장이나 번역을 고치면 ko-align.ts 그 줄도 고칠 것**(번역에 없는 부분은 색 없이 보임). 남은 일: 단어 예문(약 1만 문장)은 아직. 맞추다 본 번역 메모: 메뉴 보여 주세요(vi · mn · ar '가격표') · 불편을 드려서 정말 죄송합니다(lo · th '정말' 없음) · 소 잃고 외양간 고친다(ar 다른 속담) · 인생은 새옹지마(lo 뜻 약함) · 출국만기보험(th '보상 보험').
- **🎯 오늘의 미션 (2026-12-01, 모든 판)**: 홈 '오늘의 미션' 카드 — 날마다 작은 목표 3개(① 카드 10~20장 보기 ② '외웠어요' 5~8개 또는 5~10분 공부 ③ 문제 5~10개 맞히기(문제가 열렸으면) 또는 남은 하나). 하나 끝낼 때마다 +3 ⭐, 셋 다 +5 ⭐ 더(공부 점수 상한 안 · 랭킹에 올라감), 어느 화면에서든 위에 '미션 완료!' 띠. 세기 · 고르기 `store.ts` 오늘의 미션(today: 그날 처음 셀 때 미션을 정해 저장), 화면 `src/screens/DailyMissions.tsx`. 점검 `node tools/smoke/missions.mjs`.
- **지난 코스 시험 보너스 다시 지급 `20261201020000_backfill_course_exam_points.sql`**: 로그인 사용자 progress.passedRounds 의 't-…' 단원마다 30점을 지금 시각으로(이번 달 랭킹) · 한 번만(다시 실행해도 같은 단원은 안 줌) · 그룹 인증 글은 안 만듦. 사용자가 SQL 편집기에서 실행 → 결과 '몇 명 · 단원 · 점수'.
- **✉️ 메일 가입 · 로그인 (2026-12-01, 모든 판)**: `src/screens/EmailAuth.tsx` — 로그인 버튼들 맨 위 '메일로 가입 · 로그인'(가입 · 로그인 탭, 비밀번호 8자+, 이름), 아래 '또는' 카카오 · Facebook. 처음 화면 · 체험 · 소개 장면의 로그인 링크도 이것. 비밀번호 잊음 → 메일 링크 → 새 비밀번호 창(PasswordRecovery). backend `signUpWithEmail · signInEmailUser · resendConfirmEmail · sendPasswordReset · setNewPassword`(관리자용 signInWithEmail 은 그대로). **Supabase 설정**: Email 켜짐, 'Confirm email' 켜짐(mailer_autoconfirm=false) — Supabase 기본 메일은 팀원 주소로만 가서, 진짜 사용자에게는 SMTP(예: Resend + needslab.co.kr 도메인)를 Authentication → Emails → SMTP 에 넣거나 'Confirm email' 을 끄기. SMTP 없으면 '비밀번호 잊음' 메일도 안 감. 점검 `node tools/smoke/email-auth.mjs`(서버 가짜).
- **점검 기기가 현황에 섞이던 것 막음 (2026-12-01)**: 클라우드에서 돌린 화면 점검(Playwright)이 진짜 Supabase 에 기기 기록 · 접속 위치를 보내 관리자 현황에 '미국 66대'(도시 없음 — 클라우드 기계가 미국, geojs 막힘)로 섞였음. 12/1 '18대인데 공부 시간 없음'도 대부분 이것. 이제 `navigator.webdriver` 면 log_device_activity · log_device_geo · log_geo · log_activity 를 안 보냄(`automated()` in backend.ts). 기록 보내기를 일부러 시험하는 점검만 localStorage `ck-test-report=1`(서버는 가짜). 점검 `node tools/smoke/no-report.mjs`. 이미 쌓인 가짜 기기 지우기: `supabase/cleanup/20261201_test_devices.sql`(사용자가 SQL 편집기에서, 미리 보기 → 지우기). **새 점검을 만들 때도 진짜 서버에 쓰지 않게** (기록 시험은 route 로 가짜 서버).
- **연속 공부 일수 고침 (2026-12-01)**: 예전엔 문제 한 세트를 끝낸 날만 세서(문제는 STEP 1~3 뒤에 열림) 카드로만 공부하면 매일 해도 '1일 연속'이었음. 이제 `streakOf(studyDays)`(store.ts) — 공부한 날 = 카드를 본 날(addActivity words) · 문제를 푼 날 · 외웠어요 · 시험, 오늘(아직이면 어제)부터 끊기지 않은 날 수. 앱을 열 때 · 다른 기기 기록을 합칠 때 하루 활동 기록(activity, 60일)에서 카드를 본 날도 공부한 날로 더해 다시 셈(예전 사용자도 바로 맞음). 점검 `node tools/smoke/streak.mjs`.
- **처음 소개 장면 (2026-12-01, 모든 판)**: 새 기기 · 로그인 안 함 · 아직 시작 전이면 `src/screens/Splash.tsx` — 스토리처럼 5장면이 3.2초마다 저절로(① 여러 나라 말 인사 ② 카드 뒤집기 + 외웠어요 +1 ⭐ ③ 점수 · 랭킹 시상대 ④ 인증서 도장 쾅 ⑤ 시작하기). 오른쪽 누르면 다음 · 왼쪽 이전 · 건너뛰기 · 카카오 로그인 링크. 한 번 보면 이 기기에선 다시 안 나옴(localStorage `ck-splash-seen`). 한국어판은 언어를 고르기 전이라 폰 언어(lo · th · vi · mn · ar · ko · en, 모르면 라오어), 판은 한국어. 그림 파일 없이 CSS 움직임(움직임 줄이기 설정이면 멈춤). 점검 `node tools/smoke/splash.mjs <ko|ja|en|lo> [폰 언어]`.
- **공부 점수 ⭐ 다시 보임 (2026-12-01)**: `SCORE_SHOWN=true`(config) — 카드 '외웠어요' · 문제 정답 '+1 ⭐', 결과 화면 점수, 홈 '⭐ 이번 달 점수'(누르면 랭킹). 랭킹에 올라가는 점수만 보여 줌(레벨 테스트 · 환영 포인트는 안 보임). 교환소(커피 도장 · 쿠폰)는 그대로 `POINTS_ENABLED=false`. 점수는 **로그인해야** 서버(랭킹)로 감. **서버 고침 `20261201010000_exam_points_tracks.sql`**: 예전엔 졸업시험 보너스를 기초 단원(r1~r99)만 받아서 TOPIK · 일·알바 · 육아 코스(단원 id `t-…`) 시험 통과 점수가 랭킹에서 빠졌음 → 't-…' 도 받음(단원마다 한 번 · 하루 300점까지). 사용자가 SQL 편집기에서 실행해야 반영.
- **화면 언어 English (2026-12-01, 한국어판)**: 설정 → 언어 → 화면 언어 · 처음 화면 언어 고르기에 '🇬🇧 English'. 화면 문구 `src/i18n-en.ts`(S_EN 493 · F_EN 72, 초안 — 원어민 검수 필요), 코스 · 단원 · 계급 · 보상 · 소식 · 나라 이름은 `src/data/en-titles.ts`(한국어 → 영어 261개). 내용 칸은 모두 `loc(x, ui)`(`src/i18n.ts`)로 읽음 — en 이면 x.en → EN_TITLES[x.ko] → 한국어. **새 코스 · 단원 제목을 만들면** `node tools/i18n/collect-en.mjs`(빠진 것 → tools/_work/en-titles.json) 로 찾아서 en-titles.ts 에 더하기(안 하면 영어 화면에 한국어로 보임). **단어 뜻 · 예문 번역은 그대로 '내 언어'(라오 · 태국 · 베트남 · 몽골 · 아랍어)** — 영어 뜻은 따로 큰 일. 점검 `node tools/smoke/ui-en.mjs`(화면에 한글이 남았는지 · tools/_work/shots/en-*.png).
- **프로필 사진 올리기 (2026-12-01, 모든 판)**: 로그인하지 않으면 예전처럼 이 기기에만(`s.photo`). **로그인하면** 처음 화면 · 설정 → 내 정보 · 포토존 '이 사진을 프로필로'에서 고른 사진을 서버에 올림 → 다른 기기 · 랭킹에도 내 사진. `src/backend.ts` uploadAvatar / resetAvatar('로그인 사진으로 되돌리기') — Storage 버킷 `avatars/<user id>/<무작위>.jpg`(320px JPEG, 새로 올리면 예전 파일 지움), 쓰는 사진은 내 `user_metadata.custom_avatar`(카카오로 다시 로그인해도 유지), 공개 프로필 avatar_url 은 '사진 가리기'를 따름. 내 정보 지우기 때 파일도 지움(Storage 파일은 SQL 로 못 지우므로 앱이 먼저). 마이그레이션 `20261201000000_avatar_upload.sql`(버킷 + 자기 폴더만 올리기 · 목록 · 지우기). 확인: `curl https://<프로젝트>.supabase.co/storage/v1/object/public/avatars/x.jpg` 가 'Bucket not found' 가 아니면 SQL 실행된 것. 점검 `node tools/smoke/avatar-upload.mjs` · DB `npm run test:db`.
- **📸 포토존 · 인증서 (2026-12-01, 모든 판)**: 홈 '📸 포토존 — 내 공부 인증서 만들기' · 단원 졸업/승급 시험 통과 화면 '🏅 인증서 만들기' → `src/screens/PhotoZone.tsx`. 사진(새로 고르기 · 프로필 사진 · 마스코트) + 프레임 4가지(🏅 인증서 · 📷 폴라로이드 · 🎪 포토존 · 🎞️ 필름, 그리기 `src/photoZone.ts`, 캔버스 1080×1350) + 색 4가지 + 한 줄 문구 · 이름. **꾸미기(2026-12-01 v2)**: 인증 도장 5가지(참 잘했어요 · 합격 · CERTIFIED 동그라미(날짜) · 금 메달 BEST · 이름 도장 — 일본어판은 よくできました · 合格, 영어판은 WELL DONE · PASSED, 잉크 얼룩 무늬) + 이모지 스티커 36개(Emoji 12 이하)를 누르면 붙고, 미리보기 위에서 끌어 옮기기 · ↻ 손잡이나 두 손가락으로 크기 · 기울기 · 아래 단추(−/+/↺/↻/복사/지우기). 손잡이는 화면에만 있고 저장 그림에는 없음. 처음에는 프레임마다 정해진 도장(기록 = 참 잘했어요, 시험 통과 = 합격) · 인증서 프레임은 금 메달 + 인증서 번호. 점검 `node tools/smoke/photozone.mjs <ko|ja|en|lo>`. **문구는 사용자가 쓰지 않음(2026-12-01)**: 앱 기록(learningRecord)으로 정말 해낸 것만 골라 씀 — 단원 졸업 · 승급 · 단어 N개 · 단원 N개 · N일 연속 · N일 동안 · 모두 N시간 · N계급, 기록이 없으면 '공부를 시작했어요'. 이름도 내 정보 그대로(입력 칸 없음), 숫자 알약도 0 은 뺌. 모든 프레임 아래에 '[앱 아이콘] 앱 이름 × [니즈랩 로고] NeedsLab' 줄(`src/assets/brand/needslab-mark.svg`).
- **포토존 = 휴대폰 사진 편집 앱 모양 (2026-12-01)**: 위 줄(닫기 · 📸 포토존 · ↶ 되돌리기 · 자랑하기) / 가운데 그림(4:5, 화면에 꽉 차게, 늘 보임) / 고를 것 줄(높이 고정) / 도구 탭 6개(프레임 = 내 사진으로 그린 작은 미리보기 · 도장 · 스티커 · 업적 · 사진 · 색). 무언가 고르면 고를 것 줄이 −/+/↺/↻ · 복사 · 지우기 · 완료로 바뀜. 되돌리기는 꾸미기 · 프레임 · 색 · 문구 30번까지. '자랑하기'는 아래에서 올라오는 창(페이스북 · 사진 저장 · 공유 · 프로필로). 한 화면에 들어가서 스크롤 없음. **랭킹 📸 자랑하기**: 내 순위 카드 아래 · 1~10위 축하 창 → `kind: 'rank'` 로 포토존(첫 문구 '오늘/이번 달 (나라) 랭킹 N위!', 알약 🏆 N위 · ⭐ 점수, 3위 안이면 금 메달). 점검 `node tools/smoke/rank-brag.mjs`.
- **니즈랩 로고 = C-2 '이어진 두 사람' (2026-12-01 사용자 선택)**: N 의 양쪽 획 위에 머리 둘(왼쪽 코랄 #FF6B4A · 오른쪽 남색 #14233F), 사선이 둘을 이음 = 사람과 사람의 필요를 잇는 회사. 원본 `site/needslab/logo-options/c2-*.svg`(mark · full · icon · dark, 만들기 `tools/brand/needslab-logos.mjs`, 다른 시안 a1 · a2 · c1 도 그 폴더) → 회사 사이트 머리말 로고(남색 부분은 글자 색 currentColor) · `site/needslab/logo.svg`(탭 아이콘 · JSON-LD, 흰 둥근 네모) · 포토존 `src/assets/brand/needslab-mark.svg`. v1 귀여운 캐릭터 · v2 말풍선은 git 기록에만.
- **🏛️ 라-라 사전 · 정부 공문서 말 (2026-12-01, 라오스어판)**: '라-라 사전' = 라오어를 라오어로 풀이(영영사전처럼). 라오스 법률의 '용어 풀이' 조(「낱말 ໝາຍເຖິງ 뜻」)가 정부가 직접 쓴 라-라 사전.
  - 모으기 (모두 tools/_work, 저장소 밖 · 천천히 · robots 허용): 관보 현행 법률 목록 `python3 tools/lao/gazette-list.py`(181건) → `gazette-all.py`(PDF → 글자/OCR, law/gz) · KPL 기사 `kpl-corpus.py [개수] [시작 id] [이름]`(나눠 돌림) · 국회 na.gov.la · 재무부 mof.gov.la `gov-sites.py na <n> 3` / `mof`. **세션 기계가 다시 켜지면 백그라운드 일이 멈춤 → 같은 명령으로 다시 (이어서 받음)**. 2026-12-01 13시 기준 관보 법률 181건 모두(끝) · 정부 글 5,874쪽(KPL 2,036 · 국회 3,128 · 재무부 710, 재무부는 끝). KPL · 국회는 아직 모으는 중.
  - 분석 `node tools/lao/gov-dict.mjs` → gov/lala.json: OCR 성조 부호 빠짐을 정부 사전 · 누리집 글로 고침 → 용어 풀이 낱말 · 뜻(철자가 사전/누리집에 있거나 모두 아는 말 합성어가 법률 2건+, 뜻 글 아는 음절 90%+) + 누리집에 자주 나오는 말. 셀 때 · 예문 고를 때 **낱말 경계**가 맞아야 함(ອາຊີ←ອາຊີບ · ວາລະ←ວາລະສານ 안 셈). 메뉴 · 바닥글 · ' - The National Assembly of Lao PDR' 은 뗌.
  - 앱 `node tools/lao/build-lala.mjs` → `src/data/lo/lala.ts`(3,339낱말 — 법이 뜻을 정한 말 544 · 공문서에 자주 나오는 말 2,751, 법률 111건에서: 법이 정한 뜻 · 법 · 조 · 관보 PDF · 정부 글 쪽 수 [KPL, 국회, 재무부] · 예문 원문 주소) + `daily-8.ts` 코스 '정부 공문서 말'(14단원 · 217단어, 주제별 gov · law · econ · soc · intl · land · admin). 코스 원본 = `tools/lao/lala/ko.tsv`(낱말 · 뜻 · 그림 · 주제 · 예문(정부 글 90자) · 예문 번역 · 확인 표시 — 초안, `# DROP` 줄은 뺀 이유). 후보는 `--pick N`, 예문 검사 `node tools/lao/lala-check.mjs`(낱말 경계, '경계 확인'은 사람이 본 것).
  - '?' 창: 라오스어판 모든 라오어 단어에 lala.ts 에 있으면 '📖 라-라 사전 · 정부 공문서 속 뜻'(WordHelp LalaBox). 점검 `node tools/smoke/lala.mjs`.
  - 더 모인 뒤 다시: gov-dict → build-lala (ko.tsv 는 그대로, lala.ts 만 커짐) → build-seg → npm test. 국회 법령 PDF(gov/na-pdf-*.json)는 아직 안 읽음 (관보와 겹침 많음).
- **🌏 다른 언어 배우기 (2026-12-01)**: 모든 판 설정 맨 위 묶음 — Chang Korean · Japanese · English · Lao, 지금 판은 '지금'. 웹은 needslab.co.kr/<판>/ 로 바로 이동(같은 주소라 로그인 그대로), 휴대폰 앱은 브라우저로 엶 (`src/screens/EditionSwitch.tsx`, 문구 ed* 6개 언어).
- **한국어판 디자인: 🌸 로즈 · 💙 블루 (2026-12-01)**: 분홍(candy)이 너무 아기 같다는 의견 → 한국어판 candy 를 차분한 로즈로, 새 테마 `ocean`(💙 블루, 설정 → 화면, 지금은 한국어판에만 보임). App.tsx 가 `data-look='fancy'` 를 붙이면(한국어판 candy · 모든 판 ocean) styles.css 맨 끝 'v0.30 세련된 밝은 테마'가 적용: 점무늬 · 두꺼운 3D 단추 그림자 · Jua/Fredoka 를 빼고 Pretendard(OFL, npm `pretendard`, 웹은 make-standalone 이 dist-web/fonts/pretendard 로 복사) · 1px 선 · 부드러운 그림자 · 로즈/블루 코끼리. 다른 판(일본어 · 영어 · 라오스어)의 분홍은 아직 예전 그대로 — 넓히려면 App.tsx 의 fancy 조건만 바꾸면 됨. 점검: `node tools/smoke/theme-shots.mjs candy ocean carbon`
- **Facebook 로그인 모두 끔 (2026-11-30)**: Meta 앱 심사 전이라 모든 판에서 버튼을 숨김 (`FB_LOGIN_ON` = config `FACEBOOK_LOGIN` 만, 예전 `?fb=1` 시험 스위치와 기기 기억도 없앰). 관리자 로그인 화면은 이메일 + 카카오. 심사가 끝나면 `src/config.ts` 의 `FACEBOOK_LOGIN = true`
- **한국어판 자연스러운 소리 (2026-11-30)**: 라오스어판처럼 Azure 신경망 음성(ko-KR-SunHiNeural)으로 단어 · 문장 · 예문 약 9,300개(약 10만 자)를 미리 만듦 — `tools/tts/gen-ko.mjs` · `.github/workflows/ko-tts.yml`(같은 비밀값 AZURE_SPEECH_KEY, 매일 · main 의 한국어 데이터가 바뀔 때) → `ko-audio` 브랜치 → Pages 가 `dist-web/audio-ko/` 로. 앱(`src/audio.ts`)은 파일이 있으면 그것, 없으면 기기 음성. 사람 녹음은 `public/audio/<단어id>.mp3` + `AUDIO_READY`(words.ts)로 단어마다 덮어쓸 수 있음
- **관리자 📊 통계 개편 (2026-12-11)**: 예전 📊 현황 · 📱 앱·로그인 두 탭(한 화면에 그래프 11개 · 긴 글)을 **📊 통계** 한 탭으로 묶고 안쪽 탭 7개로 나눔 — 한눈에 · 가입 · 공부 · 나라 · 목적 · 기기 · 로그인. 탭마다 큰 숫자 타일(지난 같은 기간 대비 ▲▼ — 서버에 두 배 기간을 물어 화면에서 계산, 90일은 판 · 기기 상한 때문에 일부만) → 그래프 하나(축 눈금 · 누르면 그날 값 · ← → 키 · '표로 보기') → 자세한 표 · 풀이는 접어 둠(ⓘ). 앱 · 기간 고르기는 맨 위 한 곳. 코드: `src/screens/admin/Stats.tsx`(탭) · `charts.tsx`(Kpi · DayChart · RankBars · Fold · Card) · `util.ts`, 색은 styles.css `--adm-s1/s2`(파랑 · 주황, 밝은/어두운 따로). 서버 함수는 그대로. 점검 `node tools/smoke/admin-stats.mjs`(가짜 서버 숫자로 390 · 768 · 1280px, 밝은/어두운 캡처 + 가로 넘침 검사 · `--quick`)
- **관리자 현황판 앱별 보기 (2026-11-30)**: 맨 위 전체 · 한국어 · 일본어 · 영어 · 라오스어 → 현황 · 앱·로그인 · 사람 · 요청 탭이 그 앱 기준. **Supabase SQL 편집기에서 `20261130000000_admin_app_filter.sql` 실행 필요** (admin_overview · admin_users · admin_access_places 에 p_app). 실행 전에는 '전체'만 되고 앱을 고르면 안내가 나옴.
- **목적 분석 판마다 (2026-11-30)**: 앱이 모든 판에서 '어디에 쓰실 거예요?' 답을 기기 기록(device_activity.purposes)에 같이 보냄 + `admin_purpose_overview(p_days, p_app default 'ko')` (SQL `20261130010000_purpose_all_apps.sql` 실행 필요 — 그 판의 기기 기록 + edition_progress). 관리자 📊 현황: 전체면 한국어판 · 라오스어판 목적 둘 다, 앱을 고르면 그 판만 (목적 · 코스 이름도 그 판 것으로). 예전(이 변경 전) 라오스어판 답은 로그인한 사람의 edition_progress 에만 있음
- **통역사 코스 의료 7단원 추가 (2026-11-30)**: 의료 ⑥~⑨ = 보건부 국가영양센터 영양 용어집(2023, suncsalaos.org) 표제어 77 (`NUT:p<쪽>`, `tools/lao/nutrition-sources.py`) · ⑩~⑫ = 약사법(`LAW:drug:<조>`, gazette-econ.py 에 drug 추가 — 조 번호를 순서로 바로잡음, 기존 DRUG:<조> 35개도 같은 번호인지 확인함) + 교재 색인. 통역사 코스 34단원 · 721단어
- **갤럭시(안드로이드) APK 판마다 (2026-11-30)**: `.github/workflows/android-apk.yml` 이 한국어 · 라오스어 · 일본어 · 영어 APK 를 따로 빌드(`scripts/android-edition.mjs` 가 앱 이름 · ID com.changkorean.{app,lo,ja,en} · versionCode 1000+실행번호), main 이면 GitHub 릴리스 `android` 에 올림 → 받는 주소 `https://github.com/FCtj/chang-korean/releases/download/android/chang-lao.apk` (chang-korean · chang-japanese · chang-english). 서명 키: 비밀값 `ANDROID_DEBUG_KEYSTORE`(base64) 가 있으면 그것, 없으면 Actions 캐시의 키(7일 동안 빌드 없으면 사라질 수 있음 → 그때는 지우고 다시 설치). 라오스어 원어민 소리는 APK 에 넣지 않고 웹(`needslab.co.kr/lo/audio-lo/`, 예전 APK 는 예전 주소 — 다리에 그대로 있음)에서 받음(`src/audio.ts` LO_AUDIO). 로그인 돌아오기 주소는 모든 판이 com.changkorean.app://auth-callback 그대로
- **통역사 코스 경제 9단원 추가 (2026-11-30)**: 라오스 관보 현행 경제 법률 15개(2019~2025)를 받아 글자 인식(`python3 tools/lao/gazette-econ.py` → tools/_work/sources/laws.json: 조 제목 + '용어 풀이' 조 낱말, 영어본 있으면 영어 제목) → 경제 ①~⑨ (ve-01~09) 186단어 · 문장 54, 출처 `LAW:<코드>:<조>` (한국어 용어가 한국은행 700선에 있으면 `|BOK:<용어>`, '?' 창에 '라오어: … · 한국어 용어: …'). 통역사 코스 전체 27단원 · 596단어. 조 번호는 글자 인식 숫자 오류를 증가 수열 + 앞뒤 번호로 바로잡음 (개정 소득세법 2025 는 고친 조만 실려 번호가 건너뜀 — 정상). tesseract 는 OMP_THREAD_LIMIT=1 로 (여러 쪽 동시에 돌리면 스레드끼리 CPU 를 뺏어 수십 배 느려짐)
- **통역사 코스 출처 기반으로 교체 (2026-11-30)**: 출처 없이 고른 32단원 → 법률(라오스 형법전 관보 원문 조 제목) · 의료(고용허가제 교재 라오스어판 2019 + 약사법 2025) · 노동·행정(교재 색인) 18단원 · 410단어, 단어마다 출처(`SRC`, '?' 창). 원본 `tools/lao/situ/interp2/*.mjs`(6번째 칸 = 출처) · 검사 `tools/lao/check-src-part.mjs` · 자료 받기 `tools/lao/fetch-sources.sh` · `extract-sources.py` · `gazette-sources.py`(관보 법령 받기 + tesseract lao 글자 인식). 경제는 라오어 쪽을 관보(라오스 중앙은행 · 재무부 법령)로 다시 맞추는 중. 보건부 영양 용어집 2023 은 suncsalaos.org 허용 필요. 예전 단원 키(d7-*) 진도는 이어지지 않음
- **통역사 코스 확장 (2026-11-30)**: 12단원 148단어 → **32단원 · 단어 589 · 문장 228**. 원본 = `tools/lao/situ/daily-7-base.mjs`(처음 12단원) + `tools/lao/situ/interp/{medical,legal,business,public,field}.mjs`(분야별 20단원, 단원 key d7-13~32) → `daily-7.mjs` 가 합치고 분야끼리 정렬(ORDER) · 겹치는 말은 앞 단원만. 파일마다 `node tools/lao/check-part.mjs <파일>`. 사전 영어 뜻이 의학 뜻과 다른 말(ແພ້ທ້ອງ 입덧 · ຢາທາ 연고 · ຍັກຍອກ 횡령 등)과 사전 단어를 이은 말(ກຳນົດເກີດ · ບັດພັກເຊົາ · ໜັງສືສິນເຊື່ອ 등)은 원어민 검수 때 먼저 볼 것
- **링크 미리보기 이미지 (2026-11-30)**: 판마다 1200×630 대표 이미지 `store/og/og-<ko|ja|en|lo>.png` (만들기 `node tools/og/make-og.mjs`, 글꼴 Pretendard 는 tools/_work/fonts) → `make-standalone.mjs` 가 `dist-web/og.png` · `dist-web/<판>/og.png` 로 넣고 og:image(전체 주소, `src/config.ts` SITE_URL 기준) · og:url · twitter:card 태그를 붙임. 주소를 needslab.co.kr 로 옮기면 SITE_URL 만 바꾸면 됨. 카카오톡은 미리보기를 오래 기억하므로 바꾼 뒤 카카오 공유 디버거에서 캐시 지우기
- **통역사 분야별 단어 (2026-11-30, 라오스어판 daily-7)**: 🗣️ 12단원 — 통역 기본 표현 · 의료 ①② · 법률 ①② · 비즈니스 ①②③(회의·계약 / 무역·세관 / 재무·투자) · 개발협력(ODA)·공공 · 건설·에너지 · 노동·고용 · 시사·외교. 단어 148 · 공식 문장 58 (격식체). 원본 `tools/lao/situ/daily-7.mjs` (build-situ 가 생활 코스와 따로 겹침 검사). 처음 '어디에 쓰실 거예요?'의 일·사업 · 통역·전문 → 이 코스 추천
- **처음 실력 테스트 개편 (2026-11-30, `src/screens/Intro.tsx`)**: 고정 8문제 → 단계별(쉬운 단계부터, 단계마다 최대 4문제: 3개 맞히면 다음 단계 · 2개 틀리면 끝 = 3~16문제). 결과에 '여기서 시작하기' 사다리. 표지에 「처음이에요 — 테스트 없이 처음부터」. 라오스어판은 먼저 '어디에 쓰실 거예요?'(`ED_INFO.purposes`: 여행 · 연애·결혼·가족 · 생활 · 일·사업 · 기초) → 목적 상황 코스 + 수준 레벨을 함께 추천, 「▶ 추천 코스 시작하기 / 레벨부터 시작하기 / 다른 코스 고르기」. 목적은 `purposes`(life · interpret 새 코드)로 저장 → 관리자 목적 분석. 점검 `tools/smoke/lo-test.mjs`
- **상황별 펼치기 · ia 읽기 (2026-11-30)**: 라오스어판 코스 바꾸기 창에 '상황별 라오스어' 묶음 대신 상황마다 한 칸(라오스 여행 · 연애·데이트 …)을 바로 보여 줌 (`ED_INFO.daily.spread`, CoursePicker). 홈 '내 코스'도 상황 이름이 곧 코스 이름. 받침 없이 끝나는 ia(ເ◌ຍ)는 '이야' (ເບຍລາວ 비야라오), 받침 있으면 그대로(위앙짠)
- **라오어 한글 ㅆ · 홈 공부 버튼 (2026-11-30)**: 라오어 s(ສ · ຊ)를 ㅆ 로 (싸바이디 · 밧도이싼 · 씬 — 한국 사람이 적는 대로, `src/lao.ts` CHO). 홈 이어하기 카드 = 코스·STEP → 단원 이름 → 외움 막대 → 가장 크게 「▶ 공부하러 가기」 (`.continue-go`). 그림 동그라미 · 장식 · '오늘도 조금만' 문구는 뺌 (오늘 공부를 마치면 ✅ 만 표시)
- **라오스어판 상황별 ② (2026-11-30)**: 기존 상황별(가이드·호텔 · 식당·가게 · 공장 = 한국어판 일터 단원에서 옴)이 '한국 사람이 라오스에서' 쓰기엔 안 맞아서 새 코스 3개 — 🎒 라오스 여행(9단원: 도착·유심·환전 · 뚝뚝 흥정 · 기차·버스 · 숙소 · 라오 음식 · 시장 · 사원 · 방비엥 · 아플 때) · 💕 연애·데이트(8단원: 첫 만남 · 메신저 · 데이트 약속 · 마음 표현 · 칭찬 · 다툼·화해 · 여자친구 가족 · 결혼·문화) · 🍻 친구·생활(6단원: 술자리 · 잡담 · 집 구하기 · 오토바이 · 휴대폰·QR · 축제). 단어 221 · 문장 176. 원본 `tools/lao/situ/*.mjs` → `node tools/lao/build-situ.mjs`. 트랙 id 는 daily-4..6(파일 순서), 화면 순서는 `edition.ts` `daily.levels[].order` 로 새 코스가 먼저. 옛 세 코스 이름은 '가이드·호텔 일 · 식당·가게 일 · 공장·일터'로 바꿈. 단원마다 문장 12개까지(라오스어판만). 원어민 소리는 lao-tts 워크플로가 push 때 새 글자만 만듦
- 라오어 읽기: 성조 부호가 ຫ 위에 있으면(ຫ່ວງ 후앙 · ຫ້ວຍ) ຫ 가 첫소리 — ຫວ 겹자음(ຫວ່າງ 왕)과 구분
- **카드 · 발음 (2026-11-29)**: 카드가 빙글 도는 대신 0.16초 페이드로 바뀜(새 카드도 살짝 나타나기만). 설정 '발음 크게 보기'(`settings.pronBig`, 공부 설정 창 · 설정 → 공부 설정): 라오스어·일본어판은 한글 발음을 크게 · 로마자/가나는 그 아래 작게, 한국어판은 발음 줄을 크게(영어판 IPA 는 그대로). **라오스어판은 기본 켬**, 다른 판은 기본 끔. 설정 → 발음 소리에서 라오스어판은 '원어민 소리'로 표시(기기 음성 검사 · 설치 버튼 없음). 지금·다음 카드 3장의 소리 파일을 미리 받아 둠(`preloadWords`) → 카드가 나오자마자 소리. 라오스어판은 원어민 소리가 있어서 '라오어 음성 없음' 안내를 안 띄움. 점검 `tools/smoke/lo-bigpron.mjs`
- **라오어 원어민 소리 (2026-11-29)**: 폰에 라오어 음성이 거의 없어 발음이 틀림 → Azure 신경망 음성(lo-LA-KeomanyNeural)으로 미리 mp3. `.github/workflows/lao-tts.yml`(매일 · 수동 · lo 데이터 바뀔 때)이 저장소 비밀값 `AZURE_SPEECH_KEY`(+ `AZURE_SPEECH_REGION`)로 `tools/tts/gen-lao.mjs` 실행 → **`lao-audio` 브랜치**에만 쌓음(main 가볍게) → Pages 배포가 `dist-web/lo/audio-lo/` 로 넣음. 파일 이름 = `src/ttsKey.ts` ttsKey(읽을 글자). 앱(`src/audio.ts` playLoAudio)은 `audio-lo/index.json` 에 있으면 그 파일, 없으면 기기 음성. 키는 절대 파일·저장소에 넣지 않음
- **🎯 배우는 목적 분석 (2026-11-29)**: 기기 기록(device_activity)에 고른 목적(`purposes`, 쉼표 코드)·지금 코스(`course`: basic · topik:2 · job:massage)를 함께 남김(`log_device_activity` 인자 2개 추가, 예전 앱 호출도 됨). 관리자 📊 현황 → 🎯 배우는 목적: 목적별 · 지금 코스 · 나라별 · 함께 고른 목적 · 목적별 코스 (계정 progress + 로그인 안 한 기기, `admin_purpose_overview`). 개인정보처리방침 7개 언어에 '배우는 목적·코스' 추가
- **접속 위치 (2026-11-29)**: 예전에는 로그인한 한국어판 사용자만 위치를 남겨 라오스의 로그인 안 한 사용자·라오스어판이 '접속한 나라'에 안 잡혔음 → 기기마다 하루 한 번 GeoJS 로 나라·도시(IP 저장 안 함) → `log_device_geo` (device_activity). 관리자 '접속한 나라'는 계정+기기 합산·앱별. 개인정보처리방침 7개 언어 고침(시행일 2026-11-29). 관리자 화면은 기본으로 이름·이메일·ID 다 보임(가리기는 화면 공유 때만)
- **설정 정리 (2026-11-29)**: 설정 탭 = 내 계정 카드 → 내 설정(내 정보 · 언어 · 공부 설정 · 발음 소리 · 화면) · 도움·의견(수정 요청 · 번역 검수 · 개인정보) · 기타(수준 테스트 · 기록 지우기) 메뉴. 누르면 그 칸만 있는 화면(라우트 `settings` + `section`, `SettingsSub`). 점검 `tools/smoke/settings-menu.mjs`
- **홈 단순화 (2026-11-29)**: 홈 = 인사·등급·연속 → 내 코스(고른 일·급 + 진행 + ⇄ 코스 바꾸기) → 이어서 공부 → 📋 단원 전체 보기. 일 종류·TOPIK 급 고르기는 코스 바꾸기 창 ②(`CourseSheet`), 단원 목록은 따로 한 화면(`TrackScreen`, 기초는 `BasicScreen` 라우트 'basic'). 다른 코스 줄은 코스 바꾸기 창으로. 화면 점검 `tools/smoke/home-simple.mjs`
- 수정 요청 · 제안 기능 (카드 ? 창 · 설정 → 관리자 화면 📮) — `feedback` 표
- 랭킹 다시 켬: 한국어판은 기본 '전체'부터, 판은 판마다 따로. **예시 사용자 없음**(실제 가입자만), 0점 가입자도 아래쪽에 보임
- **랭킹 50위까지 (2026-12-02)**: 서버 `get_leaderboard` 가 50위까지만 보냄(p_limit 50). 화면은 시상대 1~3위 + 목록 4~20위 → '더 보기 · 50위까지' → 50위. 내가 50위 밖이면 목록 끝에 '⋯' 아래 내 줄만(`get_my_rank`). 안내 '50위까지 보여요 · 그 밖은 내 순위만'. 점검 `node tools/smoke/rank-top50.mjs`.
- **이름 다 보이게 + 익명 랭킹 (2026-12-02)**: 사용자 '다른 사람이 나를 못 찾는다'(이름이 J*n 처럼 가려져서) → `ALWAYS_MASK=false`. 서버 프로필 이름은 각자 앱을 (로그인한 채로) 다시 열 때 가리지 않은 이름으로 바뀜(설정에서 '이름 가리기'를 켠 사람은 그대로 가림).
  **익명 랭킹**: 로그인 안 한 기기도 공부 점수를 서버로(`award_guest_points(기기 번호, 앱, …)` — 가입자와 같은 상한, 자동 점검 브라우저는 안 보냄) → **가입자가 50명이 안 되는 동안만** 랭킹에 '익명 #4F2A'(국기만, 이름 · 사진 없음). 기기 번호는 랭킹에 안 나가고 따로 만든 gid 만. 로그인하면 `guest_link` 가 그 기기의 익명 점수를 계정으로(하루 400점 상한 안에서). 새 앱은 `get_ranking(앱, 기간, 나라)` 하나로 네 앱 랭킹(is_guest 포함), 예전 함수(get_leaderboard · get_edition_leaderboard)도 손님 포함 · 열은 그대로(예전 앱). 손님 내 순위 `get_guest_rank`. 이상한 익명 줄 숨기기: SQL `update guests set hidden = true where gid = '…'`. 마이그레이션 `20261202000000_guest_ranking.sql` — **사용자가 SQL 편집기에서 실행해야 반영**(실행 전에는 앱이 예전 함수로 되돌아가서 가입자만 보임). 점검 `node tools/smoke/rank-guest.mjs` · DB `npm run test:db`.
- 테스트 기간 `ALWAYS_MASK`: 남에게 보이는 이름 일부 가림(김*나) · 사진 모자이크
- ~~가입하는 순간 서버가 프로필을 만듦 (`handle_new_user` 트리거)~~ → **2026-12-10 끔**: 같은 Supabase 계정을 Karn 물류 앱(*.karn.needslab.co.kr)도 써서 Karn 계정이 Chang 신규 가입 · 가입자 수 · 랭킹에 섞였음. 이제 Chang 프로필은 Chang 앱에 로그인할 때 앱이 만듦(`src/backend.ts`). Chang 흔적이 없는 프로필(= Karn 계정)은 지움. 관리자 통계는 모두 `profiles` 기준이라 Chang 계정만 셈. 마이그레이션 `20261210000000_chang_only_profiles.sql`
- 로그인하지 않아도 기기마다 임의 번호로 하루 공부 합계를 서버에 남김 (`device_activity`) → 관리자 화면 📱 '로그인 안 하고 쓰는 사람'. 그 기기에서 로그인하면 계정과 이어짐. 개인정보처리방침 7개 언어에 반영
- Emoji 14 이후 그림 217개 교체 + `npm test` 에 검사 추가, 영어 IPA 강세 위치 1,170개 고침
- 일본어 한 글자 단어(歯·二)는 가타카나로 읽힘 (조사·다른 읽기 방지)
- 일본어판 예문 3개씩: '?' 창에 예문 ①②③ (`src/data/ja/ex-more-*.ts`, 8,788문장 초안, 도구 `tools/exmore/`). 영어·라오스어·한국어판은 아직 1개 — 같은 방식으로 늘릴 수 있음 (`EX_MORE` / `ED_EX_MORE`, 한국어판은 `ExampleEntry.more`)
- 공부 화면 버튼 줄(다시 볼래요·⏸·외웠어요)·문제 '다음'은 화면 아래에 붙음, 홈은 이어하기 카드가 먼저

## 수정 요청 (관리자 📮, 맨 위)
- 새 요청 → 운영자가 지시를 붙여 'Claude 에게 맡김' → 「Claude 에게 보낼 글 복사」를 Claude 에게 붙여 넣음 → Claude 가 고치고 배포 후 `CHANG-DONE` 블록 → 📮 에 붙여 넣으면 처리함. 자세히: [`docs/FEEDBACK.md`](FEEDBACK.md)
- 점검: `node tools/smoke/admin-feedback.mjs` (서버를 흉내 내어 전체 흐름)

## 로그인 시도 (관리자 🔑)
- 앱이 로그인 버튼(start)·성공·오류로 돌아옴(error)·그냥 돌아옴(abandoned)을 `log_login_attempt` 로 남김 (기기 번호·브라우저 종류 포함, `src/backend.ts` `logLogin`).
- 관리자 화면 🔑: 앱·방법별 합계, 실제로 생긴 계정, 서버에 남은 끝나지 않은 OAuth(auth.flow_state), 최근 40건. 친구가 '가입했다'는데 계정이 없을 때 여기서 원인 확인.
- 점검: `node tools/smoke/login-attempts.mjs`

## 오프라인
- 웹: 판 폴더마다 `sw.js`(서비스 워커)·`manifest.webmanifest` 를 `scripts/make-standalone.mjs` 가 만듦 → 한 번 열면 인터넷 없이도 열림, '홈 화면에 추가' 가능. 인터넷이 되면 언제나 서버의 새것을 먼저 받음(`src/offline.ts`).
- 끊긴 동안의 공부 기록(기기·계정)·점수는 `chang-offline-queue:<판>` 에 모았다가 다시 연결되면 보냄(`src/backend.ts` `flushOfflineQueue`).
- 점검: `node tools/smoke/offline.mjs`

## Supabase (사용자가 SQL 편집기에서 직접 실행)
`supabase/migrations/` 순서대로. 사용자가 2026-11-23 에 `20261123010000_admin_real_names.sql` 까지, 2026-11-24 에 `20261124000000_admin_user_detail_all_apps.sql`, 2026-11-25 에 `20261124010000_feedback_workflow.sql`, 2026-11-29 에 `20261128000000_content_review.sql` 을 실행했다고 함.
**실행 확인 필요**: `20261123020000_login_attempts.sql` (로그인 시도 기록 · 관리자 🔑 칸) · `20261125000000_admin_overview_all_apps.sql` (관리자 첫 화면 그래프에 판 공부 포함, 0분 접속은 '공부한 사람'에서 뺌) · `20261127000000_admin_overview_devices.sql` (첫 화면에 로그인 안 한 기기의 공부도 쌓아서) · `20261129000000_device_geo.sql` (로그인 안 한 기기도 대략적인 접속 나라·도시, 관리자 '접속한 나라'에 합침) · `20261129010000_purpose_stats.sql` (🎯 배우는 목적·지금 코스 분석)
새 마이그레이션을 만들면 사용자에게 실행을 부탁하고, 아래처럼 확인 SQL 을 드려서 결과를 받기 (클라우드 세션은 Supabase 에 직접 접속 못 함).

확인용 SQL 예: `select to_regprocedure('public.handle_new_user()') is null, to_regclass('public.device_activity') is not null, pg_get_function_result('public.admin_users(text,text,int,int)'::regprocedure) like '%login_name%';`

## 남은 일 (중요한 순)
1. **EPS 라오스어 교재 어휘** — 고용허가제 한국어 표준교재 라오스어판 1·2권의 **부록 어휘 목록 페이지**를 사용자가 10MB 이하 PDF 로 올려 주기로 함 (드라이브 연결 다운로드 한도 10MB, 1권은 0바이트로 올라감). 받으면 정부 번역과 대조해 한국어판·라오스어판의 라오어 뜻 초안을 고침.
2. **라오어 원어민 소리** — FSI Lao Basic Course 음성(MP3, 퍼블릭 도메인)을 사용자가 받아 주면 단어·문장 소리로 넣기. FSI 1권 PDF 는 받았지만 본문이 옛 라오 글꼴 인코딩(예: `¦½®¾¨©ó` = ສະບາຍດີ)이라 변환표가 필요.
3. NIU SEAsite "Spoken Lao" lesson1~30(원어민 MP3) — 이용 조건이 없어 앱에는 안 넣음. 쓰려면 NIU 허락 필요.
4. 라오어 성조 표시 (지금 읽기에는 성조 없음).
5. 뜻·예문 초안 검수 — 수정 요청(관리자 화면 📮)으로 들어오는 것 반영.
6. 포인트 정책 정하기 (`POINTS_ENABLED=false` = 교환소 꺼 둠, 점수는 `SCORE_SHOWN` 으로 보이고 랭킹에만 씀). 테스트가 끝나면 `ALWAYS_MASK=false`.
7. Facebook 로그인 버튼은 지금 숨김 (`src/config.ts` `FACEBOOK_LOGIN=false`, 카카오만 보임). 주소 끝에 `?fb=1` 을 붙이면 그 기기에서만 보임(Meta 검수·관리자용, `?fb=0` 으로 다시 숨김). Meta 앱이 Live 가 되면 true 로.
   Facebook 앱이 '개발 모드'면 역할 없는 사람은 로그인 못 함 → Meta 대시보드에서 Live 로 (개인정보처리방침·데이터 삭제 안내 페이지는 준비됨). 카카오는 Supabase 에 Kakao provider 켜기·Redirect URL `https://needslab.co.kr/**` 확인 (니즈랩 통합 후).
8. 예전 사진 4장 git 기록 지우기 — 사용자 명시 승인 필요 (보류).

## 환경 메모 (클라우드 세션)
- 많은 사이트가 막혀 있음: `*.supabase.co`, korean.go.kr, goe.go.kr, jpf.go.jp, huggingface.co, kaikki.org, Google 번역 등. raw.githubusercontent.com · PyPI · npm 은 됨. 막힌 자료는 사용자가 내려받아 구글 드라이브로 전달.
- 구글 드라이브 연결은 10MB 넘는 파일을 못 받음.
- 사용자 PC(Claude Code 로컬)에서는 이런 제한이 없으니 Supabase 확인·큰 파일 처리는 로컬이 편함.
