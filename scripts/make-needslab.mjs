// needslab.co.kr 한 사이트로 묶기 (니즈랩 통합, 2026-12-01)
//   / = 회사 소개(site/needslab) · /ko /ja /en /lo = 앱 4개 · /privacy.html · /delete-data.html
// 사용: npm run build:single && npm run build:editions && node scripts/make-needslab.mjs  → dist-needslab/
//   소리 파일(lao-audio · ko-audio 브랜치)은 배포 워크플로가 /lo/audio-lo · /ko/audio-ko 로 넣음
//   배포: 저장소 FCtj/needslab-site 의 워크플로가 이 저장소를 받아 이 스크립트로 만들고 Pages(needslab.co.kr)에 올림
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = new URL('..', import.meta.url)
const src = (p) => new URL(p, root)
const OUT = src('dist-needslab/')
if (!existsSync(src('dist-web/index.html'))) throw new Error('dist-web 가 없어요 — npm run build:single && npm run build:editions 먼저')
for (const ed of ['ja', 'en', 'lo']) if (!existsSync(src(`dist-web/${ed}/index.html`))) throw new Error(`dist-web/${ed} 가 없어요 — npm run build:editions 먼저`)
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

// 회사 소개 (README · CNAME 은 빼고)
// demo/ = 업무 시스템 체험관 (CRM · OA 렌탈 · 그룹웨어 · 인력관리, 2026-12 홈페이지 개편 — 입력은 보는 사람 브라우저에만)
for (const f of ['index.html', 'logo.svg', 'og.png', 'robots.txt', 'img', 'demo']) cpSync(src(`site/needslab/${f}`), new URL(f, OUT), { recursive: true })
writeFileSync(new URL('CNAME', OUT), 'needslab.co.kr\n')
writeFileSync(new URL('.nojekyll', OUT), '')
// 앱 개인정보처리방침 · 데이터 삭제 안내 (회사 공통 주소)
for (const f of ['privacy.html', 'delete-data.html']) cpSync(src(`dist-web/${f}`), new URL(f, OUT))
// 한국어판 → /ko/
mkdirSync(new URL('ko/', OUT))
for (const f of ['index.html', 'version.json', 'sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'og.png', 'fonts']) cpSync(src(`dist-web/${f}`), new URL(`ko/${f}`, OUT), { recursive: true })
// 일본어 · 영어 · 라오스어판
for (const ed of ['ja', 'en', 'lo']) cpSync(src(`dist-web/${ed}`), new URL(`${ed}/`, OUT), { recursive: true })
// 라오스어판 정부 글 자동 업데이트 보고 → /lo-updates/ (검색 제외 · 앱 서비스 워커 범위 /lo/ 밖) — tools/lao/gov-report.mjs
//   만들지 못해도 사이트 배포는 계속 (보고 쪽만 빠짐)
try {
  execFileSync(process.execPath, ['tools/lao/gov-report.mjs', 'html', 'dist-needslab/lo-updates/index.html', '--standalone'], { cwd: fileURLToPath(root), stdio: 'inherit' })
} catch (e) {
  console.warn(`⚠️ /lo-updates/ 를 만들지 못함 — ${e.message.split('\n')[0]}`)
}
// 일본어 · 영어 · 한국어판 예문 실제 문장 업데이트 보고 → /ex-updates/ (검색 제외) — tools/exreal/report.mjs
try {
  execFileSync(process.execPath, ['tools/exreal/report.mjs', 'html', 'dist-needslab/ex-updates/index.html', '--standalone'], { cwd: fileURLToPath(root), stdio: 'inherit' })
} catch (e) {
  console.warn(`⚠️ /ex-updates/ 를 만들지 못함 — ${e.message.split('\n')[0]}`)
}
// 단어 · 문장 검수 기록 → /fix-updates/ (검색 제외) — tools/audit/report.mjs
try {
  execFileSync(process.execPath, ['tools/audit/report.mjs', 'html', 'dist-needslab/fix-updates/index.html', '--standalone'], { cwd: fileURLToPath(root), stdio: 'inherit' })
} catch (e) {
  console.warn(`⚠️ /fix-updates/ 를 만들지 못함 — ${e.message.split('\n')[0]}`)
}
// 검색 엔진용 목록
const day = new Date().toISOString().slice(0, 10)
writeFileSync(
  new URL('sitemap.xml', OUT),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', 'ko/', 'ja/', 'en/', 'lo/', 'demo/index.html'].map((p) => `  <url><loc>https://needslab.co.kr/${p}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`,
)
// 옛날 미리보기 주소(/needslab/)로 오면 맨 위로
mkdirSync(new URL('needslab/', OUT))
writeFileSync(new URL('needslab/index.html', OUT), '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/"><link rel="canonical" href="https://needslab.co.kr/"><title>NeedsLab</title><a href="/">needslab.co.kr</a>')
const page = readFileSync(new URL('ko/index.html', OUT), 'utf8')
if (!page.includes('ck-import')) throw new Error('앱 페이지에 예전 기록 받기 코드(ck-import)가 없음 — scripts/make-standalone.mjs')
console.log('✓ dist-needslab/ — / 회사 소개 · /ko /ja /en /lo 앱 · privacy · sitemap · CNAME needslab.co.kr')
