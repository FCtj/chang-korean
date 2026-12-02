// 계급 점검 (2026-12-02 기준): 계급 = '제대로 외운 단어'(단원 마지막 STEP 에서 외웠어요 + 졸업시험 통과 단원) 수
// ① 수준 테스트로 건너뛴 기초 단계 · STEP 1(5개씩)만 누른 단어 200개 → 1계급 그대로
// ② (100계급) 마지막 STEP 에서 309단어 = 20계급 🐣★★★★ → '외웠어요' 1번 → 310 → 21계급 🐰★ 축하 띠 · 홈 '21계급'
// 빌드 후 저장소 루트에서: node tools/smoke/rank-up.mjs  (스크린샷 tools/_work/shots/rank-up-*.png)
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
// ①
{
  const { ctx, p } = await open({ ...base, passedTiers: [1, 2], placedRounds: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], passedRounds: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], stepKnown: { 't-topik-1-greet#1': ids(200, 't-topik-1-greet-x') }, known: ids(200, 't-topik-1-greet-x') })
  check('수준 테스트로 건너뛴 단계 · STEP 1 만 → 1계급', /1계급/.test(await p.locator('.tier-tag').innerText()), await p.locator('.tier-tag').innerText())
  await ctx.close()
}
// ②
{
  const { ctx, p } = await open({ ...base, steps: { 't-topik-1-greet': 2 }, stepKnown: { 't-topik-1-greet#2': ids(309, 't-old') }, rankSeen: 20 })
  check('마지막 STEP 309단어 → 20계급 병아리 ★★★★', /20계급[\s\S]*병아리[\s\S]*★★★★/.test(await p.locator('.tier-tag').innerText()), await p.locator('.tier-tag').innerText())
  await p.locator('button', { hasText: '공부하러 가기' }).first().click()
  await p.waitForTimeout(1300)
  await p.locator('button', { hasText: '외웠어요' }).last().click()
  await p.waitForTimeout(500)
  const toast = await p.locator('.dm-toast').allInnerTexts()
  check('310단어 → 21계급 축하 띠', toast.some((x) => /토끼/.test(x)), toast.join(' | ').replace(/\n/g, ' '))
  await p.screenshot({ path: `${OUT}/rank-up-1.png` })
  await p.waitForTimeout(2800)
  await p.locator('.topbar button').first().click()
  await p.waitForTimeout(800)
  check('홈 21계급 · 깡총 토끼 ★', /21계급[\s\S]*토끼[\s\S]*★/.test(await p.locator('.tier-tag').innerText()), await p.locator('.tier-tag').innerText())
  await p.screenshot({ path: `${OUT}/rank-up-2.png`, clip: { x: 0, y: 0, width: 390, height: 160 } })
  await ctx.close()
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors')
await b.close()
if (!ok || errs.length) process.exit(1)
