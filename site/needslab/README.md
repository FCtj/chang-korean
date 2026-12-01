# 니즈랩(NeedsLab) 회사 소개 사이트

한 파일(`index.html`)짜리 정적 사이트 — 한국어/English, 밝게/어둡게, 휴대폰 화면.
저장소 `FCtj/needslab-site` 의 워크플로가 **이 저장소(FCtj/chang-korean)를 받아 회사 소개 + 앱 4개를 한 사이트로** 만들어 GitHub Pages → **https://needslab.co.kr** (가비아에서 산 도메인, 2026-11-29).
앱 저장소 빌드도 `https://fctj.github.io/chang-korean/needslab/` 에 미리보기로 올림 (`scripts/make-standalone.mjs`).

## 도메인 연결 (needslab.co.kr · 가비아)
1. **가비아** → My가비아 → 도메인 → `needslab.co.kr` **관리** → **DNS 설정**(DNS 레코드 수정)
   - 원래 있던 기본 레코드(주차 페이지용 `@` A · `www` CNAME)는 지움
   - **A** 4개 · 호스트 `@` · 값 `185.199.108.153` · `185.199.109.153` · `185.199.110.153` · `185.199.111.153`
   - **CNAME** 1개 · 호스트 `www` · 값 `fctj.github.io.` (끝의 점 포함 — 가비아 칸에 따라 점 없이도 됨)
   - (선택) **AAAA** 4개 · 호스트 `@` · `2606:50c0:8000::153` · `2606:50c0:8001::153` · `2606:50c0:8002::153` · `2606:50c0:8003::153`
2. GitHub `FCtj/needslab-site` → **Settings → Pages → Custom domain** 에 `needslab.co.kr` → Save (저장소 `CNAME` 파일도 같은 값)
3. DNS 가 퍼지면(보통 10분~몇 시간) 그 화면의 DNS 확인이 초록색 → 인증서가 만들어지면 **Enforce HTTPS** 켜기
4. (권장) GitHub 계정 **Settings → Pages → Add a domain** 으로 `needslab.co.kr` 소유 확인 — 가비아에 TXT 레코드 하나 (`_github-pages-challenge-FCtj` 호스트) 추가. 남이 이 도메인을 자기 Pages 에 붙이는 걸 막음

## 고칠 곳
- 문의 메일: `index.html` 아래 스크립트의 `CONTACT_EMAIL`
- 앱 링크: 앱은 계속 `fctj.github.io/chang-korean/` (로그인 설정·학습 기록이 그 주소에 묶여 있음)
- 공유 미리보기 그림 `og.png` (1200×630) — 첫 화면을 찍은 것
- **주의**: 저장소 이름을 `FCtj.github.io` 로 바꾸고 도메인을 붙이면 앱 주소까지 옮겨져 로그인·학습 기록이 끊김 — 지금처럼 별도 이름 저장소만
