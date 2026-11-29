// 라오스어판 상황별 ②: 코스 바꾸기 창 순서(새 코스 먼저) · 연애·데이트 첫 카드 · 홈
// 사용: npm run build:editions 후 저장소 루트에서 node tools/smoke/lo-situ.mjs
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const OUT = `${WORK}/lao/shots`
mkdirSync(OUT, { recursive: true })
const b = await chromium.launch()
const errors = []
async function open(seed) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await ctx.route('**/rest/v1/rpc/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
  await ctx.addInitScript((s) => {
    try {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('chang-lo:v1', JSON.stringify(s))
        sessionStorage.setItem('seeded', '1')
      }
    } catch {}
    const fake = { speaking: false, pending: false, speak(u) { setTimeout(() => u.onend && u.onend(), 50) }, cancel() {}, resume() {}, getVoices: () => [], addEventListener() {} }
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true })
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } }
  }, seed)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(`file://${ROOT}/dist-web/lo/index.html`)
  await p.waitForTimeout(1200)
  return { ctx, p }
}
const base = { v: 5, started: true, ui: 'ko', native: 'lo', country: 'ZZ', newsSeen: '2026-12-31', theme: 'candy', introDone: true, placementDone: true, settings: { direction: 'ko2n', cardSec: 30, reps: 1, autoFaster: false, quizSec: 10, order: 'seq', autoSpeak: true, frontPic: false } }
{
  const { ctx, p } = await open({ ...base, course: 'job', jobTrack: 'daily-5' })
  console.log('home:', (await p.textContent('.course-head').catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 80))
  await p.screenshot({ path: `${OUT}/situ-home.png` })
  await p.click('.course-change').catch(() => {})
  await p.waitForTimeout(300)
  await p.click('.course-card.on').catch(() => {})
  await p.waitForTimeout(400)
  console.log('courses:', (await p.$$eval('.job-tr-name', (els) => els.map((e) => e.textContent.trim()))).join(' | '))
  await p.screenshot({ path: `${OUT}/situ-sheet.png` })
  await p.mouse.click(195, 20)
  await p.waitForTimeout(300)
  await p.click('.all-units').catch(() => {})
  await p.waitForTimeout(500)
  console.log('units:', (await p.$$eval('.unit-title, .unit-name, .tu-title', (els) => els.map((e) => e.textContent.trim()))).slice(0, 9).join(' | '))
  await p.screenshot({ path: `${OUT}/situ-units.png`, fullPage: true })
  await p.goBack().catch(() => {})
  await ctx.close()
}
{
  const { ctx, p } = await open({ ...base, course: 'job', jobTrack: 'daily-5' })
  await p.click('.continue')
  await p.waitForTimeout(800)
  console.log('card front:', (await p.textContent('.fcard-face.front').catch(() => '')).replace(/\s+/g, ' ').trim())
  await p.screenshot({ path: `${OUT}/situ-card-front.png` })
  await p.click('.fcard')
  await p.waitForTimeout(400)
  console.log('card back:', (await p.textContent('.fcard-face.back').catch(() => '')).replace(/\s+/g, ' ').trim())
  await p.screenshot({ path: `${OUT}/situ-card-back.png` })
  // 문장 카드까지 넘김
  for (let i = 0; i < 12; i++) {
    if (await p.locator('.fcard-face.front.phrase').count()) break
    await p.click('.fcard')
    await p.waitForTimeout(250)
    if (await p.locator('.fcard.flipped').count()) { await p.click('.fcard'); await p.waitForTimeout(250) }
  }
  console.log('phrase card:', (await p.textContent('.fcard-face.front').catch(() => '')).replace(/\s+/g, ' ').trim())
  await p.screenshot({ path: `${OUT}/situ-phrase.png` })
  await ctx.close()
}
console.log('errors:', errors.length ? errors : 'none')
await b.close()
