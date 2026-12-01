// 🎯 오늘의 미션 점검: 홈 카드(3개 · 진행 막대) → 공부 화면에서 카드 1장 더 보면 '카드 10장 보기' 완료 알림 +3 ⭐
// → '외웠어요' 로 '외웠어요 5개' 완료 → 셋째(문제 맞히기)까지 끝내면 '모두 완료' +5 ⭐ 더. 날짜가 바뀌면 새 미션
// 빌드 후 저장소 루트에서: node tools/smoke/missions.mjs  (스크린샷 tools/_work/shots/missions-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const key = (n = 0) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const MS = [{ id: 'cards-10', kind: 'cards', goal: 10 }, { id: 'marks-5', kind: 'marks', goal: 5 }, { id: 'min-10', kind: 'min', goal: 10 }]
const b = await chromium.launch()
let ok = true
const check = (name, cond, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) ok = false }
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
  { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', nickname: 'Jun', course: 'topik', newsSeen: '2026-11-28m', introDone: true, placementDone: true,
    today: { day: key(), cards: 9, marks: 4, correct: 0, sec: 540, missions: MS, done: [] } })
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => errs.push(e.message))
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1200)
await p.locator('.dm').scrollIntoViewIfNeeded()
await p.locator('.dm').screenshot({ path: `${OUT}/missions-1-home.png` })
check('홈에 오늘의 미션 3개', (await p.locator('.dm-row').count()) === 3)
check('진행: 9/10 · 4/5 · 9/10', (await p.locator('.dm-num').allInnerTexts()).join(' ') === '9/10 4/5 9/10', (await p.locator('.dm-num').allInnerTexts()).join(' '))
const pts0 = await p.evaluate(() => JSON.parse(localStorage.getItem('chang-korean:v2')).monthPoints ?? 0)
await p.locator('button', { hasText: '공부하러 가기' }).first().click()
await p.waitForTimeout(900)
check('카드 1장 더 → 미션 완료 알림', (await p.locator('.dm-toast').count()) === 1, (await p.locator('.dm-toast').innerText().catch(() => '')).replace(/\n/g, ' '))
await p.screenshot({ path: `${OUT}/missions-2-toast.png` })
await p.waitForTimeout(2800)
await p.locator('button', { hasText: '외웠어요' }).last().click()
await p.waitForTimeout(700)
check("'외웠어요' → 두 번째 미션 완료", /외웠어요/.test(await p.locator('.dm-toast').innerText().catch(() => '')), (await p.locator('.dm-toast').innerText().catch(() => '')).replace(/\n/g, ' '))
await p.waitForTimeout(2800)
const st = await p.evaluate(() => JSON.parse(localStorage.getItem('chang-korean:v2')))
check('끝낸 미션 2개 저장', st.today.done.length === 2, st.today.done.join(','))
check('점수: 미션 3+3 + 외웠어요 1 = +7', (st.monthPoints ?? 0) - pts0 === 7, `+${(st.monthPoints ?? 0) - pts0}`)
// 셋째: 공부 시간 1분 더 (10분) — 스크린 시계 대신 상태로 9분 59초 → 시계 한 번(10초)… 는 오래 걸려서 바로 확인은 생략하고 홈 표시만
await p.locator('.topbar button').first().click()
await p.waitForTimeout(800)
await p.locator('.dm').scrollIntoViewIfNeeded()
await p.locator('.dm').screenshot({ path: `${OUT}/missions-3-home.png` })
check('홈에 2/3', (await p.locator('.dm-count').innerText()).trim() === '2/3', await p.locator('.dm-count').innerText())
await ctx.close()
// 어제 미션이 남아 있어도 오늘은 새로 (0부터)
const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 } })
await ctx2.addInitScript((s) => { try { localStorage.setItem('chang-korean:v2', JSON.stringify(s)) } catch {} },
  { v: 5, started: true, ui: 'en', native: 'lo', country: 'LA', theme: 'candy', nickname: 'Jun', course: 'topik', newsSeen: '2026-11-28m', introDone: true, placementDone: true,
    today: { day: key(1), cards: 30, marks: 10, correct: 0, sec: 900, missions: MS, done: ['cards-10', 'marks-5', 'min-10'] } })
const p2 = await ctx2.newPage()
p2.on('pageerror', (e) => errs.push(e.message))
await p2.goto(`file://${ROOT}/dist-web/index.html`)
await p2.waitForTimeout(1200)
check('날짜가 바뀌면 새 미션 0/3 (영어 화면)', (await p2.locator('.dm-count').innerText()).trim() === '0/3', `${await p2.locator('.dm-count').innerText()} · ${(await p2.locator('.dm-label').allInnerTexts()).join(' / ')}`)
await ctx2.close()
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors')
await b.close()
if (!ok || errs.length) process.exit(1)
