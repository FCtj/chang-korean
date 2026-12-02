// 연속 공부 일수 점검: 그제 · 어제 카드로 공부(예전 값 streak 1) → 홈 '2일 연속' → 오늘 카드 보기 → '3일 연속'. 하루 빠지면 끊김
// 빌드 후 저장소 루트에서: node tools/smoke/streak.mjs  (스크린샷 tools/_work/shots/streak-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const key = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const b = await chromium.launch()
let ok = true
const check = (name, cond, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) ok = false }
async function run(days, tag, activity = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
    { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', nickname: 'Jun', course: 'topik', newsSeen: '2026-11-28m', introDone: true, placementDone: true, streak: 1, lastStudyDay: days[days.length - 1], studyDays: days, activity })
  const p = await ctx.newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(`file://${ROOT}/dist-web/index.html`)
  await p.waitForTimeout(1200)
  const pill = async () => ((await p.locator('.pill-peach').count()) ? (await p.locator('.pill-peach').innerText()).trim() : '(없음)')
  const before = await pill()
  await p.screenshot({ path: `${OUT}/streak-${tag}-1.png`, clip: { x: 0, y: 0, width: 390, height: 160 } })
  await p.locator('button', { hasText: '공부하러 가기' }).first().click()
  await p.waitForTimeout(2000) // 카드를 1.5초 넘게 봐야 '본 카드'(공부한 날)
  // 다시 열지 않고 뒤로 (file:// 에서는 다시 열면 시작 기록이 또 들어갈 수 있음)
  await p.locator('.topbar button').first().click()
  await p.waitForTimeout(800)
  const after = await pill()
  await p.screenshot({ path: `${OUT}/streak-${tag}-2.png`, clip: { x: 0, y: 0, width: 390, height: 160 } })
  await ctx.close()
  return { before, after, errs }
}
const a = await run([key(2), key(1)], 'a')
check('그제 · 어제 공부 → 2일 연속', a.before.includes('2일'), a.before)
check('오늘 카드 보면 → 3일 연속', a.after.includes('3일'), a.after)
const c = await run([key(4), key(3)], 'c')
check('이틀 쉬면 끊김 (안 보임)', c.before === '(없음)', c.before)
check('다시 공부하면 1일부터', c.after.includes('1일'), c.after)
// 예전 기기: 어제는 카드만 봐서 공부한 날 기록엔 없고 하루 활동 기록(words)에만 있음 → 그래도 이어짐
const d = await run([key(2)], 'd', { [key(1)]: { sec: 120, words: 6, questions: 0, sessions: 1 } })
check('카드만 본 어제도 공부한 날 → 2일 연속', d.before.includes('2일'), d.before)
const errs = [...a.errs, ...c.errs, ...d.errs]
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors')
await b.close()
if (!ok || errs.length) process.exit(1)
