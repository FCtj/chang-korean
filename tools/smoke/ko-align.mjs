// 한국어판 문장 풀이 점검: 국적 코스 '국경일에는 태극기를 달아요.' 카드 → ? 창 → 🧩 낱말 풀이(어절 3개 · 품사 색 · 번호)
// 번역(내 언어) 안에도 같은 번호가 칠해졌는지 — 라오 · 태국 · 베트남 · 몽골 · 아랍어 (+ 영어 화면)
// 빌드 후 저장소 루트에서: node tools/smoke/ko-align.mjs  (스크린샷 tools/_work/shots/ka-<언어>.png)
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
const HELP = { ko: '단어 설명', lo: 'ຄຳອະທິບາຍ', en: 'About this word' }
for (const [native, ui] of [['th', 'ko'], ['lo', 'lo'], ['vi', 'ko'], ['mn', 'ko'], ['ar', 'ko'], ['lo', 'en']]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await ctx.addInitScript((s) => { try { localStorage.setItem('ck-splash-seen', '1'); if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
    { v: 5, started: true, ui, native, country: 'LA', theme: 'candy', nickname: 'Jun', course: 'citizen', lastChunk: { 't-citizen-symbols#1': 6 }, newsSeen: '2026-11-28m', introDone: true, placementDone: true })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(`file://${ROOT}/dist-web/index.html`)
  await p.waitForTimeout(1500)
  await p.locator('button').filter({ hasText: /공부하러 가기|ໄປຮຽນ|Go study/ }).first().click()
  await p.waitForTimeout(1000)
  await p.locator('button', { hasText: '국경일에는 태극기를' }).first().click().catch(() => {})
  await p.waitForTimeout(400)
  await p.locator(`button[aria-label="${HELP[ui]}"]`).first().click()
  await p.waitForTimeout(700)
  const box = p.locator('.ka-box')
  const has = await box.count()
  const ko = has ? await box.locator('.ka-line').first().locator('.ka').count() : 0
  const tr = has ? await box.locator('.ka-tr').count() : 0
  check(`${native}/${ui}: 낱말 풀이 · 어절 3개 · 번역 속 색 ${tr}개`, has === 1 && ko === 3 && tr >= 2, has ? (await box.locator('.wh-ex-tr').innerText()).replace(/\n/g, '') : '없음')
  if (has) await box.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await p.waitForTimeout(300)
  await p.screenshot({ path: `${OUT}/ka-${native}${ui === 'en' ? '-en' : ''}.png` })
  await ctx.close()
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors')
await b.close()
if (!ok || errs.length) process.exit(1)
