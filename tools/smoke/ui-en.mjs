// 영어 화면(화면 언어 English) 점검: 홈 · 코스 바꾸기 · 단원 · 설정 · 언어 설정 · 공부 화면 — 한국어가 남은 화면 글자를 찾아 보여 줌
// 빌드 후 저장소 루트에서: node tools/smoke/ui-en.mjs  (스크린샷: tools/_work/shots/en-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const b = await chromium.launch()
const errors = []
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
  { v: 5, started: true, ui: 'en', native: 'lo', country: 'LA', theme: 'candy', gender: 'm', nickname: 'Jun', course: 'topik', newsSeen: '2026-11-28m', introDone: true, placementDone: true, streak: 1 })
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
// 배우는 한국어 단어(카드 · 예문)는 빼고, 화면 문구에 한글이 남았는지
const hangul = () => p.evaluate(() => {
  const skip = (el) => el.closest('.ko, .word-ko, .card-front, .ex-ko, [lang="ko"], .kor, .hangul')
  const out = new Set()
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (w.nextNode()) {
    const n = w.currentNode
    const t = n.textContent.trim()
    if (/[가-힣]/.test(t) && n.parentElement && !skip(n.parentElement) && n.parentElement.offsetParent !== null) out.add(t.slice(0, 60))
  }
  return [...out]
})
async function shot(tag) {
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/en-${tag}.png` })
  const h = await hangul()
  console.log(`${tag}: 한글 ${h.length}개`, h.slice(0, 12).join(' | '))
}
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1500)
await shot('1-home')
await p.locator('.course-change').click()
await shot('2-courses')
await p.keyboard.press('Escape')
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1200)
await p.locator('.all-units').click()
await shot('3-units')
await p.goto(`file://${ROOT}/dist-web/index.html#settings`)
await p.waitForTimeout(1200)
if (!(await p.locator('.stg-group').count())) {
  await p.goto(`file://${ROOT}/dist-web/index.html`)
  await p.waitForTimeout(1200)
  await p.locator('.tabbar button, nav button').last().click()
}
await shot('4-settings')
await p.locator('.stg-row', { hasText: 'Language' }).first().click()
await shot('5-lang')
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1200)
await p.locator('.tabbar button, nav button', { hasText: 'Ranking' }).first().click()
await shot('6-ranking')
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1200)
await p.locator('button', { hasText: 'Go study' }).first().click()
await shot('7-study')
await ctx.close()
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no page errors')
await b.close()
