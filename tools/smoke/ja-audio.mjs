// 일본어판 소리 점검: 앱이 audio-ja/index.json 을 받고, 첫 카드(歯 → 가나 'ハ')의 소리를 audio-ja/<ttsKey>.mp3 로 찾는지 (서버는 가짜)
// 빌드 후 저장소 루트에서: node tools/smoke/ja-audio.mjs
import { createRequire } from 'module'
import { readFileSync, existsSync } from 'fs'
import http from 'http'
import { pathToFileURL } from 'url'
const ROOT = process.cwd()
const { ttsKey } = await import(pathToFileURL(`${ROOT}/src/ttsKey.ts`).href)
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
// dist-web 을 작은 서버로 (file:// 은 소리 요청을 가로챌 수 없음)
const srv = http.createServer((req, res) => {
  let f = `${ROOT}/dist-web${decodeURIComponent(req.url.split('?')[0])}`
  if (f.endsWith('/')) f += 'index.html'
  if (!existsSync(f)) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }).end(readFileSync(f))
}).listen(0)
const PORT = srv.address().port
const b = await chromium.launch()
let ok = true
const check = (name, cond, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) ok = false }
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
const want = ttsKey('ハ')
const asked = []
await ctx.route('**/audio-ja/**', (r) => {
  const u = r.request().url()
  asked.push(u.split('/audio-ja/')[1])
  if (u.endsWith('index.json')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ voice: 'test', n: 1, keys: [want] }) })
  return r.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.alloc(800) })
})
await ctx.addInitScript(() => { try { localStorage.setItem('ck-splash-seen', '1') } catch {} })
await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-ja:v1', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
  { v: 5, started: true, ui: 'ko', native: 'lo', country: 'ZZ', theme: 'candy', course: 'topik', topikLevel: 1, newsSeen: '2026-11-22i', introDone: true, placementDone: true })
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => errs.push(e.message))
await p.goto(`http://127.0.0.1:${PORT}/ja/`)
await p.waitForTimeout(1500)
check('앱을 열 때 소리 목록(index.json)을 받음', asked.includes('index.json'), asked.join(', '))
await p.locator('button').filter({ hasText: /공부하러 가기|이어서/ }).first().click()
await p.waitForTimeout(1500)
await p.locator('button[aria-label="듣기"], button[aria-label*="소리"]').first().click().catch(() => {})
await p.waitForTimeout(800)
check('첫 카드 歯 → audio-ja/<ttsKey("ハ")>.mp3', asked.includes(`${want}.mp3`), asked.join(', '))
await ctx.close()
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors')
await b.close()
srv.close()
if (!ok || errs.length) process.exit(1)
