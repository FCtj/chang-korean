// 손님 학습 기록 보관 점검: 동의 → 공부하면 guest_backup_save 로 보냄 · 코드로 되살리기 · 내 기록 모두 지우기
// node tools/smoke/guest-backup.mjs   (npm run build:single 뒤, 서버는 가짜)
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { join, extname } from 'node:path'
const ROOT = join(process.cwd(), 'dist-web')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }
const server = createServer((q, r) => {
  let f = join(ROOT, decodeURIComponent(q.url.split('?')[0]))
  if (!existsSync(f) || f.endsWith('/')) f = join(f.endsWith('/') ? f : ROOT, 'index.html')
  if (!existsSync(f)) f = join(ROOT, 'index.html')
  r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }).end(readFileSync(f))
}).listen(0)
const BASE = `http://127.0.0.1:${server.address().port}/`
let fails = 0
const check = (n, ok, d = '') => { console.log(`${ok ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`); if (!ok) fails++ }

const store = new Map() // code → data
const calls = []
const b = await chromium.launch()
async function open(seed) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await ctx.route('**/*.supabase.co/**', async (route) => {
    const url = route.request().url()
    const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })
    if (url.includes('/auth/v1/settings')) return json({ external: { kakao: true } })
    if (url.includes('/auth/v1/user')) return route.fulfill({ status: 401, body: '{}' })
    const name = url.match(/\/rpc\/(\w+)/)?.[1]
    const body = route.request().postDataJSON?.() ?? {}
    if (name?.startsWith('guest_backup')) calls.push([name, body])
    const code = String(body.p_code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (name === 'guest_backup_save') { store.set(code, body.p_data); return json(true) }
    if (name === 'guest_backup_load') return json(store.get(code) ?? null)
    if (name === 'guest_backup_delete') { const had = store.delete(code); return json({ backups: had ? 1 : 0, points: 0, days: 0 }) }
    return json([])
  })
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)(?!.*supabase\.co)/, (r) => r.abort())
  if (seed) await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); localStorage.setItem('ck-test-report', '1'); sessionStorage.setItem('seeded', '1') } }, seed)
  else await ctx.addInitScript(() => { try { localStorage.setItem('ck-test-report', '1') } catch {} })
  const p = await ctx.newPage()
  await p.goto(BASE)
  await p.waitForTimeout(1200)
  return { ctx, p }
}

// 1) 예전부터 쓰던 손님: 홈에서 묻기 → 보관하기 → 서버로 보냄
const seed = { v: 5, started: true, introDone: true, placementDone: true, nickname: 'Noy', ui: 'ko', native: 'lo', country: 'LA', studyDays: ['2026-12-20'], known: { 'g1-1': 1 }, steps: { g1: 2 }, newsSeen: (readFileSync('src/data/news.ts', 'utf8').match(/NEWS_ID\s*=\s*'([^']+)'/) || [])[1] }
let { ctx, p } = await open(seed)
check('home asks to keep record', (await p.locator('.consent-card').count()) > 0 && /보관/.test(await p.locator('.consent-card').innerText()))
await p.click('.consent-card .btn-pink')
await p.waitForTimeout(2600)
const saved = calls.find((c) => c[0] === 'guest_backup_save')
check('backup sent after consent', !!saved && saved[1].p_app === 'ko' && saved[1].p_data?.known?.['g1-1'] === 1 && !('nickname' in (saved[1].p_data || {})), JSON.stringify(saved?.[1]?.p_data ?? {}).slice(0, 120))
const code = await p.evaluate(() => localStorage.getItem('chang-backup-code'))
check('recovery code made (12 chars)', /^[A-Z2-9]{12}$/.test(code || ''), code)
await ctx.close()

// 2) 폰 기록이 지워진 새 기기: 처음 화면 → 예전 기록 되살리기 → 코드 → 홈으로
;({ ctx, p } = await open(null))
// 소개 화면(splash)을 건너뛰고 시작 화면으로
if (await p.locator('.sp-skip').count()) await p.click('.sp-skip').catch(() => {})
await p.waitForTimeout(600)
await p.locator('.sp-go').click({ force: true }).catch(() => {})
await p.waitForTimeout(900)
check('first screen has restore link', (await p.locator('.restore-link').count()) > 0)
check('first screen has backup consent note', (await p.locator('.backup-note').count()) > 0)
await p.click('.restore-link')
await p.fill('#restore-code', code.slice(0, 4) + '-' + code.slice(4, 8) + '-' + code.slice(8).toLowerCase())
await p.click('.restore-row .btn-pink')
await p.waitForTimeout(1500)
const st = await p.evaluate(() => JSON.parse(localStorage.getItem('chang-korean:v2') || '{}'))
check('restored: known word back + started', st.known?.['g1-1'] === 1 && st.started === true && st.introDone === true && !!st.backupConsent, JSON.stringify({ known: st.known, started: st.started }))
// 3) 설정 맨 아래 '내 기록 모두 지우기' 두 번 → 서버 지움 + 기기 기록 지움
await p.goto(BASE)
await p.waitForTimeout(1200)
await p.screenshot({ path: 'tools/_work/guest-backup-after-restore.png' })
// 소식 창 같은 것이 떠 있으면 닫기
for (let i = 0; i < 3 && (await p.locator('.sheet-backdrop').count()); i++) { await p.keyboard.press('Escape'); await p.mouse.click(195, 30); await p.waitForTimeout(400) }
await p.locator('.tabbar button, .tabbar a').last().click({ timeout: 8000 })
await p.waitForTimeout(500)
await p.click('.delete-mine-btn')
check('delete asks once more', /한 번 더|ແຕະອີກ/.test(await p.locator('.delete-mine-btn').innerText()))
await p.click('.delete-mine-btn')
await p.waitForTimeout(1500)
const st2 = await p.evaluate(() => ({ s: JSON.parse(localStorage.getItem('chang-korean:v2') || '{}'), code: localStorage.getItem('chang-backup-code') }))
check('delete: server backup gone', !store.has(code) && calls.some((c) => c[0] === 'guest_backup_delete'))
check('delete: device record cleared', !st2.s.known?.['g1-1'] && st2.code === null && st2.s.backupConsent === null, JSON.stringify({ known: st2.s.known, code: st2.code, c: st2.s.backupConsent }))
await ctx.close()
await b.close()
server.close()
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED')
process.exit(fails ? 1 : 0)
