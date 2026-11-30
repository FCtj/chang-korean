#!/usr/bin/env bash
# 통역사 코스(출처 기반) 단어 자료 받기 → tools/_work/sources/ (저장소에는 넣지 않음)
# 사용: 저장소 루트에서 bash tools/lao/fetch-sources.sh && python3 tools/lao/extract-sources.py
# 클라우드 작업 환경이면 환경 설정 Network access 에 아래 4개 주소를 허용해야 함
#   (안 되면 GitHub Actions 'Fetch word sources' 워크플로로 받기)
set -euo pipefail
OUT=tools/_work/sources
mkdir -p "$OUT" && cd "$OUT"
get() { curl -fsSL --max-time 600 -o "$1.pdf" "$2" && pdftotext -layout "$1.pdf" "$1.txt" && echo "✓ $1 $(wc -l < "$1.txt") lines"; }
# 고용허가제 한국어 표준교재 라오스어판 1·2권 (고용노동부 · 한국산업인력공단)
get eps-lao-1 "https://epstopik.hrdkorea.or.kr/epstopik/eps_klt/ebook_pdf/7.%20Laos%20Book%201.pdf"
get eps-lao-2 "https://epstopik.hrdkorea.or.kr/epstopik/eps_klt/ebook_pdf/7.%20Laos%20Book%202.pdf"
# English–Lao Legal Glossary (Washington State Administrative Office of the Courts, 1994 · State Justice Institute)
get legal-wa-1994 "https://www.masslegalservices.org/system/files/library/JLW_Laotian_glossary.pdf"
# Where There Is No Doctor 라오어판 낱말 풀이 (Hesperian Health Guides, 2011)
get hesperian-lo-index "https://hesperian.org/wp-content/uploads/pdf/lo_wtnd_2011/lo_wtnd_2011_indx.pdf"
# 경제금융용어 700선 (한국은행, 2020)
get bok-700 "https://files-scs.pstatic.net/2023/01/14/9Fo5VoHBh7/2020_%EA%B2%BD%EC%A0%9C%EA%B8%88%EC%9C%B5%EC%9A%A9%EC%96%B4%20700%EC%84%A0.pdf"
rm -f ./*.pdf
