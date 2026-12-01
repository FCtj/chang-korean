// 니즈랩 주소 옮기기 점검: 예전 주소(fctj.github.io/chang-korean = dist-bridge)의 기기 기록이
// 새 주소(needslab.co.kr = dist-needslab)로 따라오는지 — 두 주소를 브라우저 안에서 진짜 주소처럼 흉내 냄
// 사용: npm run build:single && npm run build:editions && npm run build:needslab && npm run build:bridge && node tools/smoke/needslab-move.mjs
import { createRequire } from 'module'
import { existsSync, readFileSync, mkdirSync } from 'fs'
import { extname, join } from 'path'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain' }
const serve = (dir, strip) => async (route) => {
  const u = new URL(route.request().url())
  let p = decodeURIComponent(u.pathname).replace(strip, '')
  if (p === '' || p.endsWith('/')) p += 'index.html'
  const f = join(ROOT, dir, p)
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'not found' })
  return route.fulfill({ status: 200, contentType: TYPES[extname(f)] ?? 'application/octet-stream', body: readFileSync(f) })
}
const b = await chromium.launch()
const errors = []
let fail = 0
const check = (ok, m) => (console.log(`${ok ? '✓' : '✗'} ${m}`), ok || fail++)
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
await ctx.route('https://fctj.github.io/**', serve('dist-bridge', /^\/chang-korean\//))
await ctx.route('https://needslab.co.kr/**', serve('dist-needslab', /^\//))
await ctx.route('**/*.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
// 예전 주소에 기록 심기 (그 주소의 저장소에)
await p.goto('https://fctj.github.io/chang-korean/privacy.html').catch(() => {})
await p.waitForURL(/needslab\.co\.kr\/privacy\.html/, { timeout: 10000 }).catch(() => {})
check(p.url() === 'https://needslab.co.kr/privacy.html', `개인정보처리방침 → ${p.url()}`)
await ctx.addInitScript(() => {
  if (location.host !== 'fctj.github.io' || sessionStorage.getItem('seeded')) return
  sessionStorage.setItem('seeded', '1')
  localStorage.setItem('chang-korean:v2', JSON.stringify({ v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', nickname: 'MigKo', course: 'topik', topikLevel: 1, newsSeen: '2026-11-28m', introDone: true, placementDone: true, streak: 4 }))
  localStorage.setItem('chang-lo:v1', JSON.stringify({ v: 5, started: true, ui: 'ko', native: 'lo', country: 'ZZ', theme: 'candy', nickname: 'MigLo', newsSeen: 'x', introDone: true, placementDone: true }))
  localStorage.setItem('chang-device-id', '11111111-2222-4333-8444-555555555555')
  localStorage.setItem('ck-upd', 'skip-me')
})
// 한국어판: 예전 첫 화면 → 새 /ko/
await p.goto('https://fctj.github.io/chang-korean/')
await p.waitForURL(/needslab\.co\.kr\/ko\//, { timeout: 10000 })
await p.waitForTimeout(1500)
check(p.url() === 'https://needslab.co.kr/ko/', `한국어판 → ${p.url()} (주소에서 기록 꼬리 지움)`)
const ko = await p.evaluate(() => ({ s: localStorage.getItem('chang-korean:v2'), lo: localStorage.getItem('chang-lo:v1'), dev: localStorage.getItem('chang-device-id'), upd: localStorage.getItem('ck-upd') }))
check(ko.s?.includes('MigKo'), '한국어판 기록이 새 주소에 있음')
check(ko.lo?.includes('MigLo') && ko.dev === '11111111-2222-4333-8444-555555555555', `같은 기기의 라오스어판 기록 · 기기 번호도 같이 옴 (lo=${(ko.lo ?? 'null').slice(0, 40)} dev=${ko.dev})`)
check(ko.upd === null, '잠깐 쓰는 값(ck-upd)은 안 옮김')
check(((await p.textContent('.home-hi').catch(() => '')) ?? '').includes('MigKo'), `홈 인사: ${await p.textContent('.home-hi').catch(() => '?')}`)
await p.screenshot({ path: `${OUT}/needslab-ko.png` })
// 라오스어판 + #admin 같은 꼬리 · 로그인 값(?code=)도 그대로
await p.goto('https://fctj.github.io/chang-korean/lo/?code=abc#admin')
await p.waitForURL(/needslab\.co\.kr\/lo\//, { timeout: 10000 })
await p.waitForTimeout(800)
check(p.url().startsWith('https://needslab.co.kr/lo/?code=abc') && p.url().endsWith('#admin'), `라오스어판 → ${p.url()}`)
// 새 주소에서 직접 고친 기록은 예전 기록이 덮어쓰지 않음 (더 긴 쪽 유지)
await p.evaluate(() => localStorage.setItem('chang-korean:v2', JSON.stringify({ v: 5, started: true, nickname: 'NewLonger', note: 'x'.repeat(500) })))
await p.goto('https://fctj.github.io/chang-korean/')
await p.waitForURL(/needslab\.co\.kr\/ko\//, { timeout: 10000 })
check((await p.evaluate(() => localStorage.getItem('chang-korean:v2')))?.includes('NewLonger'), '새 주소의 더 긴 기록은 그대로')
// 회사 소개 · 앱 링크
await p.goto('https://needslab.co.kr/')
await p.waitForTimeout(800)
// 홈페이지(2026-12 개편)는 앱 링크가 상대 주소(ko/ …) — 실제로 가는 곳(/ko/ /ja/ /en/ /lo/)이 다 있는지
const links = [...new Set(await p.$$eval('a[href]', (as) => as.map((a) => new URL(a.href).pathname).filter((x) => /^\/(ko|ja|en|lo)\/$/.test(x))))].sort()
check(JSON.stringify(links) === JSON.stringify(['/en/', '/ja/', '/ko/', '/lo/']), `회사 소개 앱 링크 ${links.join(' ')}`)
await p.screenshot({ path: `${OUT}/needslab-home.png` })
console.log('page errors:', errors.length ? errors : 'none')
await b.close()
process.exit(fail ? 1 : 0)
