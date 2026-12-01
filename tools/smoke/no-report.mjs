// 자동 점검 브라우저(navigator.webdriver)로 앱을 열고 공부해도 사용 현황(log_device_activity · log_device_geo · log_activity)을
// 진짜 서버에 보내지 않는지 — 관리자 현황에 점검 기기가 섞이지 않게 (2026-12-01 '미국 66대'). 서버 요청은 모두 가짜로 받고 셈
// 빌드 후 저장소 루트에서: node tools/smoke/no-report.mjs
import { createRequire } from 'module'
const ROOT = process.cwd()
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
const calls = []
await ctx.route('**/rest/v1/rpc/**', (r) => { calls.push(r.request().url().split('/rpc/')[1]); return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }) })
await ctx.route('**/auth/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
await ctx.route('**/get.geojs.io/**', (r) => { calls.push('geojs'); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"country_code":"US","city":"Test"}' }) })
await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
  { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', nickname: 'Test', course: 'topik', newsSeen: '2026-11-28m', introDone: true, placementDone: true })
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => errs.push(e.message))
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1500)
await p.locator('button', { hasText: '공부하러 가기' }).first().click()
await p.waitForTimeout(1500)
await p.locator('button', { hasText: '외웠어요' }).last().click()
await p.waitForTimeout(800)
// 화면을 떠날 때 모아 둔 기록을 보냄 → 숨김 이벤트
await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')) })
await p.waitForTimeout(1500)
const logs = calls.filter((c) => /^log_|geojs/.test(c))
console.log(`${logs.length ? '✗' : '✓'} 자동 점검 브라우저는 사용 현황을 안 보냄${logs.length ? ' — ' + logs.join(', ') : ''} (다른 요청: ${calls.filter((c) => !/^log_|geojs/.test(c)).join(', ') || '없음'})`)
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors')
await b.close()
if (logs.length || errs.length) process.exit(1)
