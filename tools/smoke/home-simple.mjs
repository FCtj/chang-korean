// 홈 단순화 점검: 홈(내 코스 · 이어서 공부 · 단원 전체 보기) → 코스 바꾸기 ①② → 단원 전체 보기 화면
// 빌드 후 저장소 루트에서: node tools/smoke/home-simple.mjs  (스크린샷: tools/_work/shots/home-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const b = await chromium.launch()
const errors = []
async function run(theme, tag) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
    { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme, gender: 'm', nickname: 'Jun', course: 'job', jobTrack: 'work', newsSeen: '2026-11-28m', introDone: true, placementDone: true, streak: 1 })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(`file://${ROOT}/dist-web/index.html`)
  await p.waitForTimeout(1500)
  await p.screenshot({ path: `${OUT}/home-${tag}-1.png` })
  console.log(tag, 'page height', await p.evaluate(() => document.documentElement.scrollHeight))
  await p.locator('.course-change').click()
  await p.waitForTimeout(500)
  await p.screenshot({ path: `${OUT}/home-${tag}-2-sheet.png` })
  await p.locator('.course-card', { hasText: '일·알바' }).click()
  await p.waitForTimeout(500)
  await p.screenshot({ path: `${OUT}/home-${tag}-3-jobs.png` })
  await p.locator('.job-tr', { hasText: '마사지' }).click()
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/home-${tag}-4-home.png` })
  await p.locator('.all-units').click()
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/home-${tag}-5-units.png` })
  console.log(tag, 'units screen title:', await p.locator('.topbar').first().innerText())
  await ctx.close()
}
await run('carbon', 'dark')
await run('candy', 'light')
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no page errors')
await b.close()
