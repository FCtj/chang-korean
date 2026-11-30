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
- **통역사 분야별 단어 (daily-7, 32단원)**: ⚠️ **단어 선정에 출처 목록 없음 — 공개 용어집 기준으로 다시 맞추는 중**. 통역 기본 · 의료(증상·검사·몸·질병·임신·약) · 법률·행정(재판·경찰·형사·민사·민원 서류·비자) · 비즈니스(회의·무역·재무·회사·영업·금융) · 숫자·통계 · 개발협력·교육·농업 · 건설·광업·제조·IT · 노동·계절근로 · 의전·재난·교통 · 시사·외교 분야에서 통역사가 쓰는 표준 용어를 고르고, 위 사전에 있는 말만 남김 (같은 방식, 원본 `tools/lao/situ/daily-7.mjs`). 예문 · 공식 문장 · 한국어 뜻은 초안 (전문 통역사 · 원어민 검수 필요).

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
