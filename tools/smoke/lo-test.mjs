// 라오스어판 처음 시작: 회원가입 건너뛰기 → 어디에 쓰실 거예요? → 실력 테스트(단계별) → 결과 → 추천 코스로 시작
// 가상 학습자: 2단계까지 아는 사람(그 뒤로는 '몰라요') · 처음 배우는 사람(테스트 없이 시작)
// 사용: npm run build:editions 후 저장소 루트에서 node tools/smoke/lo-test.mjs
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
import { pathToFileURL } from 'url'
const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const OUT = `${WORK}/lao/shots`
mkdirSync(OUT, { recursive: true })
// 정답 찾기용: 라오어 ↔ 뜻
const { LEVELS } = await import(pathToFileURL(`${ROOT}/src/data/lo/index.ts`).href)
const lo2ko = new Map()
const ko2lo = new Map()
LEVELS.forEach((lv, li) => lv.UNITS.forEach((u) => u.words.forEach((r) => { lo2ko.set(r[0], { ko: r[2], lv: li + 1 }); ko2lo.set(r[2], { lo: r[0], lv: li + 1 }) })))
const b = await chromium.launch()
const errors = []
async function open() {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await ctx.addInitScript(() => { try { localStorage.setItem('ck-splash-seen', '1') } catch {} }) // 처음 소개 장면은 건너뜀 (splash.mjs 가 따로 점검)
  await ctx.route('**/rest/v1/rpc/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
  await ctx.route('**/auth/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  await ctx.addInitScript(() => {
    const fake = { speaking: false, pending: false, speak(u) { setTimeout(() => u.onend && u.onend(), 30) }, cancel() {}, resume() {}, getVoices: () => [], addEventListener() {} }
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true })
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } }
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(`file://${ROOT}/dist-web/lo/index.html`)
  await p.waitForTimeout(1200)
  const skip = p.getByText('로그인 없이 시작하기')
  if (await skip.count()) await skip.click()
  await p.waitForTimeout(400)
  return { ctx, p }
}
{
  // ① 2단계(입문 · 필수①)까지 아는 사람
  const { ctx, p } = await open()
  await p.screenshot({ path: `${OUT}/test-purpose.png` })
  console.log('purpose:', (await p.$$eval('.purpose-btn b', (els) => els.map((e) => e.textContent))).join(' | '))
  await p.getByText('연애·결혼·가족').click()
  await p.waitForTimeout(400)
  await p.screenshot({ path: `${OUT}/test-cover.png` })
  console.log('cover steps:', (await p.$$eval('.test-step-label', (els) => els.map((e) => e.textContent))).join(' | '))
  await p.getByText('테스트 시작').click()
  await p.waitForTimeout(500)
  let n = 0
  while (n < 20 && (await p.locator('.prompt').count())) {
    const stageNow = (await p.textContent('.test-steps-live li.now .test-step-label')).trim()
    const prompt = (await p.textContent('.prompt-word')).trim()
    const opts = await p.$$eval('.opt-text', (els) => els.map((e) => (e.firstChild?.textContent ?? '').trim()))
    const hit = lo2ko.get(prompt) ?? ko2lo.get(prompt)
    const want = hit ? (hit.ko ?? hit.lo) : null
    const knows = hit && hit.lv <= 2
    if (n === 2) await p.screenshot({ path: `${OUT}/test-question.png` })
    if (knows && want && opts.includes(want)) await p.locator('.opt-text', { hasText: want }).first().click()
    else await p.getByText('몰라요').click()
    console.log(`  Q${n + 1} [${stageNow}] ${prompt} → ${knows ? '맞힘' : '몰라요'}`)
    n++
    await p.waitForTimeout(1700)
  }
  await p.screenshot({ path: `${OUT}/test-result.png`, fullPage: true })
  console.log('result ladder:', (await p.$$eval('.test-ladder li', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()))).join(' | '))
  console.log('cards:', (await p.$$eval('.test-card', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()))).join(' | '))
  console.log('buttons:', (await p.$$eval('.test-result button', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()))).join(' | '))
  await p.locator('.test-result .btn-pink').click()
  await p.waitForTimeout(900)
  console.log('home:', (await p.textContent('.course-head').catch(() => '')).replace(/\s+/g, ' ').trim())
  await ctx.close()
}
{
  // ② 처음 배우는 사람: 테스트 없이
  const { ctx, p } = await open()
  await p.getByText('라오스 여행').first().click()
  await p.waitForTimeout(300)
  await p.locator('.test-skip').click()
  await p.waitForTimeout(900)
  console.log('skip → home:', (await p.textContent('.course-head').catch(() => '')).replace(/\s+/g, ' ').trim())
  await ctx.close()
}
console.log('errors:', errors.length ? errors : 'none')
await b.close()
