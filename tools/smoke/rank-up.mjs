// 계급 점검 (2026-12-02 기준): 계급 = 문제로 확인한 단어(연습 문제 · 시험에서 맞힌 단어 + 졸업시험 통과 단원) 수 · 100계급
// ① 수준 테스트로 건너뛴 기초 단계 · STEP 1 · 마지막 STEP '외웠어요'만 누른 단어 → 1계급 그대로
// ② 문제로 맞힌 단어 309개 = 20계급 🐣★★★★ · 310개 = 21계급 🐰★ (틀린 게 더 많은 단어는 안 셈)
// 빌드 후 저장소 루트에서: node tools/smoke/rank-up.mjs  (스크린샷 tools/_work/shots/rank-up-2.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const b = await chromium.launch()
let ok = true
const errs = []
const check = (name, cond, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) ok = false }
const ids = (n, p) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${p}-${i}`, 1]))
const stats = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`t-old-${i}`, { c: 1, w: 0, lastWrong: 0 }]))
const base = { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', nickname: 'Jun', course: 'topik', newsSeen: '2026-11-28m', introDone: true, placementDone: true }
async function open(seed) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await ctx.addInitScript((s) => { try { localStorage.setItem('ck-splash-seen', '1'); if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} }, seed)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(`file://${ROOT}/dist-web/index.html`)
  await p.waitForTimeout(1300)
  return { ctx, p }
}
const tag = (o) => o.p.locator('.tier-tag').innerText()
// ①
let o = await open({ ...base, passedTiers: [1, 2], placedRounds: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], passedRounds: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], stepKnown: { 't-topik-1-greet#1': ids(200, 't-a'), 't-topik-1-greet#2': ids(500, 't-b') }, known: ids(200, 't-a') })
check("수준 테스트 · '외웠어요'만 → 1계급", /1계급/.test(await tag(o)), await tag(o))
await o.ctx.close()
// ②
o = await open({ ...base, wordStats: stats(309) })
check('문제로 맞힌 309단어 → 20계급 병아리 ★★★★', /20계급[\s\S]*병아리[\s\S]*★★★★/.test(await tag(o)), await tag(o))
await o.ctx.close()
o = await open({ ...base, wordStats: { ...stats(310), 't-bad': { c: 1, w: 3, lastWrong: 0 } } })
check('310단어 → 21계급 깡총 토끼 ★', /21계급[\s\S]*토끼[\s\S]*★/.test(await tag(o)), await tag(o))
await o.p.screenshot({ path: `${OUT}/rank-up-2.png`, clip: { x: 0, y: 0, width: 390, height: 160 } })
await o.ctx.close()
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors')
await b.close()
if (!ok || errs.length) process.exit(1)
