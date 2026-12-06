# 라오스어판 단어 데이터 출처

| 무엇 | 출처 | 라이선스 |
|---|---|---|
| 배울 단어(개념) 목록 · 단원 | 이 앱 한국어판 단원 — 국립국어원 한국어 학습용 어휘 등급을 참고해 만든 TOPIK 1~6급 · 상황별(관광·호텔·식당·가게·일터·마사지·육아) 단어 | 이 앱 |
| 라오어 확인 | Lao-English Dictionary (lao-eng-dictionary.csv) — The E-Government Center, Ministry of Posts and Telecommunications of Laos | MIT |
| 라오어 확인 (보조) | 위키낱말사전 라오어 표제어 목록 (2021-07-20) · Lao-Dictionary.txt — LaoNLP 에 들어 있는 판 | CC BY-SA 3.0 · Apache-2.0 (LaoNLP) |
| 음절 나누기 | LaoNLP `syllable_tokenize` (Wannaphong Phatthiyaphaibun, PHISSAMAY et al. 정규식) | Apache-2.0 |
| 로마자 · 한글 읽기 | 이 앱의 규칙 (`src/lao.ts`) — 성조는 표시하지 않음 | 이 앱 |
| 라오어 뜻 · 예문 · 상황 문장 | 이 앱 한국어판의 라오어 번역 (초안, 원어민 검수 필요) | 이 앱 |
| 필수 ①② 빈도 순위 | HVULao_NLP 띄어쓰기 말뭉치 11,000문장 — Nguyen-Tien et al., *Informatica* 49(27), 2025, doi:10.31449/inf.v49i27.11195 (https://github.com/HaHVU/HVULao_NLP) | 단어별 출현 횟수만 사용 (문장은 넣지 않음) |
| 필수 ①② 한국어 뜻 · 예문 | 사전의 영어 뜻 + 말뭉치 문장을 보고 새로 씀 (초안, 원어민 검수 필요) | 이 앱 |

- 남긴 단어: 한국어판 단어의 라오어 뜻이 ① 위 사전에 그대로 있거나 ② ການ/ຄວາມ + 사전 단어(명사 만들기)이거나 ③ 사전 단어 2~3개를 음절 경계에서 이은 합성어(예: ຫ້ອງ+ນ້ຳ)이고, 예문의 라오어 문장에 그 단어가 들어 있는 것만.
- 레벨: 입문 = 한국어판 TOPIK 1급 단원, 초급 = 2급, 중급 = 3~6급. 필수 ①② = 말뭉치에서 자주 나오는데 다른 레벨에 없는 말 (빈도순, 사전에 있는 말만). 상황별: 여행·관광(관광 안내·호텔), 식당·쇼핑(식당·가게), 일·생활(일터·EPS·마사지·육아).
- 같은 라오어가 여러 번 나오면 처음(쉬운 레벨) 것만 남김.
- **상황별 ② (daily-4 라오스 여행 · daily-5 연애·데이트 · daily-6 친구·생활)**: ⚠️ **단어 선정에 출처 목록 없음** (위 '출처가 있는 목록' 원칙의 예외 — 앱에서 고름). 한국 사람이 라오스에서 실제로 쓰는 말을 앱에서 새로 씀 (원본 `tools/lao/situ/*.mjs` → `node tools/lao/build-situ.mjs`). 단어는 위 사전(그대로 · ການ/ຄວາມ+사전 단어 · 사전 단어를 이은 말)에 있는 것만 남기고, 상황 문장 · 예문 · 한국어 뜻은 초안(원어민 검수 필요). 상황별 ① 과 같은 단어가 있어도 됨.
- **통역사 분야별 단어 (daily-7, 34단원 · 721단어)**: 단어마다 출처가 있음 (원본 `tools/lao/situ/interp2/*.mjs` 6번째 칸 → 앱 데이터 `SRC`, 단어 도움말 '?' 창에 보임). 검사 `node tools/lao/check-src-part.mjs <파일>`.
  - 법률 5단원 · 111: **라오스 형법전** (ປະມວນກົດໝາຍອາຍາ, 2017 제정 · 2018 시행, 라오스 관보 laoofficialgazette.gov.la, 법무부) — 라오어 원문(스캔 → tesseract 글자 인식) 조 제목에 그 말이 있고(인식 오류 감안) 라오스 정부 사전에도 있는 말. 뜻은 정부 영어본(2020) 조 제목 참고. 형법전 표기를 따름 (ອຸບປະຕິເຫດ · ທຳຊຳເລົາ)
  - 의료 12단원 · 228: **고용허가제 한국어 표준교재 라오스어판 1·2권** (고용노동부 · 한국산업인력공단, 2019; 라오어 번역 · 감수 라오스국립대 등) 어휘 색인 68 + **라오스 약사법** (ກົດໝາຍວ່າດ້ວຍ ຢາ ແລະ ຜະລິດຕະພັນການແພດ, 2025 개정, 관보) 조 제목 35
    + **라오스 보건부 국가영양센터 「영양 용어집」**(ຄຳສັບໂພຊະນາການ / Nutrition Glossary, 2023 1판, SUN CSA Laos 배포 — 스캔 → 글자 인식, `python3 tools/lao/nutrition-sources.py`) 표제어 77 (출처 칸 `NUT:p<쪽>`, 뜻은 같은 쪽 영어 표제어)
    + 약사법 조 번호를 순서로 바로잡고(`LAW:drug:<조>`) 제3조 용어 풀이까지 25 · 교재 색인 23 더 (vm-10~12). 약사법 판매 · 표시 · 회수 · 광고 조(50~60조)는 숫자가 잘못 읽혀 아직 못 씀
  - 노동·행정 8단원 · 200: 고용허가제 교재 라오스어판 어휘 색인 (교재 라오어 그대로)
  - 교재 · 법령의 철자 · 뜻 오류는 쓰지 않음 (교재만 40개 넘음 — 산부인과 ພະແນກຟາກທ້ອງ(→ຝາກ) · 조이다=ໄຂ('풀다') · 퇴직금=ເງິນບຳນານ('연금') 등). 약사법 글자 인식에서 라오 숫자가 틀리게 읽힌 조는 쓰지 않음
  - 쓰지 않은 자료: 1994 워싱턴주 법원 영어–라오어 법률 용어집 · 2011 Hesperian 『의사가 없는 곳에서』 낱말 풀이 (너무 오래됨), 「LaoLaw Terms」(법무부 앱 — 데이터 공개 안 됨)
  - 경제 9단원 · 186: **라오스 관보 현행 경제 법률 15개** 라오어 원문(스캔 → 글자 인식)의 조 제목 또는 '용어 풀이(ການອະທິບາຍຄຳສັບ)' 조에 나오는 말 + 라오스 정부 사전에 있는 말 (`python3 tools/lao/gazette-econ.py` → laws.json, 출처 칸 `LAW:<코드>:<조>`)
    — 중앙은행법(2024) · 외환관리법(2022) · 상업은행법(2023) · 결제제도법(2023) · 소득세법(2025 개정) · 조세관리법(2019) · 부가가치세법(2024) · 관세법(2020) · 증권법(2019) · 보험법(2019) · 기업법(2022) · 투자진흥법(2024) · 기업회생·파산법(2019) · 회계법(2023) · 독립감사법(2024).
    뜻은 정부 영어본이 있는 법(상업은행 · 결제제도 · 외환관리 · 기업 · 회생·파산)은 영어 조 제목, 나머지는 법 본문 풀이를 보고 맞춤. 한국어 용어가 **한국은행 「경제금융용어 700선」(2020)** 항목과 같으면 출처를 둘로 표시(25개)
  - 경제 예전 초안(라오어가 사전 단어뿐, 한국은행 700선 + 교재)은 쓰지 않음
  - 2026-11-30 까지의 출처 없는 32단원(d7-01~32)은 뺌

```
lao-eng-dictionary.csv — The MIT License (MIT)
Copyright (c) 2015 The E-Government Center, Ministry of Posts and Telecommunications of Laos
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all copies or substantial portions of
the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
```
- **정부 공문서 말 (daily-8) · 라-라 사전 (2026-12-01)**: 라오스 정부가 실제로 쓰는 말 — 단어마다 출처 (`SRC` → '?' 창), 라오어 단어 '?' 창마다 '📖 라-라 사전'(`lala.ts`)
  - 법이 정한 뜻: **라오스 관보**(laoofficialgazette.gov.la, 법무부) 현행 헌법 · 법률 · 민법전 · 형법전 181건(`python3 tools/lao/gazette-list.py` → `gazette-all.py`, 스캔 → tesseract 글자 인식)의 '용어 풀이(ການອະທິບາຍຄຳສັບ)' 조 「N. 낱말 ໝາຍເຖິງ 뜻」. 글자 인식은 성조 부호가 자주 빠져서 라오스 정부 사전 · 누리집 글에 있는 같은 꼴로 고침. 낱말 철자가 사전이나 누리집 글에 그대로 있거나(모두 아는 말로 된 합성어는 법률 2건 이상), 뜻 글의 아는 음절이 90% 넘는 것만
  - 쓰임 · 예문: **라오스 국영 통신사 KPL**(kpl.gov.la, 정보문화관광부) 기사 + **국회**(na.gov.la) · **재무부**(mof.gov.la) 누리집 글 (`tools/lao/kpl-corpus.py` · `gov-sites.py`, robots.txt 허용 · 천천히). 글은 저장소에 넣지 않고 낱말마다 나온 쪽 수 · 예문 한 부분(90자 안) · 글 제목 · 날짜 · 주소만. 메뉴 · 바닥글처럼 모든 쪽에 같은 문단은 뺌
  - 코스 단어: 다른 라오스어판 코스에 없는 말 중 법이 뜻을 정한 말 먼저, 그다음 누리집 글에 많이 나오는 순 (`node tools/lao/gov-dict.mjs` → `node tools/lao/build-lala.mjs --pick`). 이름 조각(ພົມວິຫານ · ສະຫວັນ) · 문법 낱말끼리 붙은 말(ມີການ · ເປັນຜູ້) · 더 긴 말의 앞부분(ລັດຖະ ← ລັດຖະບານ)은 뺌
  - 한국어 뜻 · 그림 · 주제 · 예문 번역: 앱에서 새로 씀 (`tools/lao/lala/ko.tsv`, 초안 — 원어민 · 전문가 검수 필요)
  - **매일 업데이트 (2026-12-06~, 하루 3번 08 · 14 · 20시)**: 위 세 누리집의 새 글만 받아(`tools/lao/gov-new.py`) 라-라 사전의 쪽 수 · 예문을 가장 새 글로 갱신하고, 새 글에 나온 말 중 정부 사전에 있고 정부 글 3쪽 이상인 말을 한 번에 최대 5개 코스에 더함(`tools/lao/gov-daily.mjs`). 한국어 뜻 · 그림 · 예문 번역은 Claude 가 쓴 초안 (ko.tsv 마지막 칸 `자동 날짜`). 맥 예약 작업 `tools/lao/gov-daily.sh`

