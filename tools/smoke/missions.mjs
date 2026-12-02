// 🎯 오늘의 미션 점검 (v2: 3개씩 3세트 · 세트마다 바꾸기 1번): 홈 카드 → 카드 보기 · '외웠어요'로 세트 1 끝 → 미션 하나 +5 ⭐ · 세트 보너스 +10 ⭐
// → 세트 2 (새 미션 3개 · 0부터) → 🔄 바꾸기 1번 (그다음엔 안 보임) → 날짜가 바뀌면 세트 1부터
// 빌드 후 저장소 루트에서: node tools/smoke/missions.mjs  (스크린샷 tools/_work/shots/missions-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const key = (n = 0) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
// 시험용 세트 1: 카드 8장 · 외웠어요 4개 · 카드 9장 (카드 7장 · 외웠어요 3개 본 상태)
const MS = [{ id: 'cards-8-1', kind: 'cards', goal: 8, base: 0 }, { id: 'marks-4-1', kind: 'marks', goal: 4, base: 0 }, { id: 'cards-9-1', kind: 'cards', goal: 9, base: 0 }]
const b = await chromium.launch()
let ok = true
const check = (name, cond, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) ok = false }
const seed = (today, ui = 'ko') => ({ v: 5, started: true, ui, native: 'lo', country: 'LA', theme: 'candy', nickname: 'Jun', course: 'topik', newsSeen: '2026-11-28m', introDone: true, placementDone: true, today })
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
  seed({ day: key(), cards: 7, marks: 3, correct: 0, sec: 0, groups: 0, set: 1, missions: MS, done: [], swapped: false }))
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => errs.push(e.message))
const toasts = []
await p.exposeFunction('__toast', (x) => toasts.push(x))
await p.addInitScript(() => new MutationObserver(() => { const el = document.querySelector('.dm-toast'); if (el && !el.dataset.seen) { el.dataset.seen = '1'; window.__toast(el.innerText.replace(/\n/g, ' ')) } }).observe(document, { childList: true, subtree: true }))
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1200)
await p.locator('.dm').scrollIntoViewIfNeeded()
await p.locator('.dm').screenshot({ path: `${OUT}/missions-1-home.png` })
check('홈: 세트 1/3 · 미션 3개 · 바꾸기 단추', (await p.locator('.dm-row').count()) === 3 && (await p.locator('.dm-swap').count()) === 3, await p.locator('.dm-sets').innerText())
const pts0 = await p.evaluate(() => JSON.parse(localStorage.getItem('chang-korean:v2')).monthPoints ?? 0)
await p.locator('button', { hasText: '공부하러 가기' }).first().click()
await p.waitForTimeout(1700) // 카드는 1.5초 넘게 봐야 '본 카드' · '외웠어요' 로 셈 (빨리 누르기 막기)
await p.locator('button[aria-label="다음"], .player-next, .nav-next').last().click().catch(async () => { await p.keyboard.press('ArrowRight') })
await p.waitForTimeout(1700)
await p.locator('button', { hasText: '외웠어요' }).last().click()
await p.waitForTimeout(1500)
check('미션 완료 알림 + 세트 완료 알림', toasts.some((x) => /미션 완료/.test(x)) && toasts.some((x) => /세트 완료/.test(x)), toasts.join(' | '))
const st = await p.evaluate(() => JSON.parse(localStorage.getItem('chang-korean:v2')))
check('점수: 미션 5×3 + 세트 10 + 외웠어요 1 = +26', (st.monthPoints ?? 0) - pts0 === 26, `+${(st.monthPoints ?? 0) - pts0}`)
check('세트 2 로 · 새 미션 3개 · 0부터', st.today.set === 2 && st.today.missions.length === 3 && st.today.done.length === 0, JSON.stringify(st.today.missions.map((m) => `${m.kind}${m.goal}`)))
await p.waitForTimeout(2500)
await p.locator('.topbar button').first().click()
await p.waitForTimeout(800)
await p.locator('.dm').scrollIntoViewIfNeeded()
check('홈: 세트 2/3', /2\/3/.test(await p.locator('.dm-sets').innerText()), await p.locator('.dm-sets').innerText())
const before = (await p.locator('.dm-label').allInnerTexts()).join(' / ')
await p.locator('.dm-swap').first().click()
await p.waitForTimeout(400)
const after = (await p.locator('.dm-label').allInnerTexts()).join(' / ')
check('🔄 바꾸기 → 다른 미션 · 단추 사라짐', before !== after && (await p.locator('.dm-swap').count()) === 0, `${before} → ${after}`)
await p.locator('.dm').screenshot({ path: `${OUT}/missions-2-set2.png` })
await ctx.close()
// 어제 미션은 오늘 새로 (세트 1 · 영어 화면) · 높은 계급은 목표가 큼
const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 } })
// 100계급 = 문제로 맞힌 단어 4,008개 (계급 100단계 · 문제로 확인한 단어만 2026-12-02)
const wordStats = Object.fromEntries(Array.from({ length: 4010 }, (_, i) => [`t-old-${i}`, { c: 1, w: 0, lastWrong: 0 }]))
await ctx2.addInitScript((s) => { try { localStorage.setItem('chang-korean:v2', JSON.stringify(s)) } catch {} }, { ...seed({ day: key(1), cards: 30, marks: 10, correct: 0, sec: 900, groups: 2, set: 4, missions: MS, done: [], swapped: true }, 'en'), wordStats })
const p2 = await ctx2.newPage()
p2.on('pageerror', (e) => errs.push(e.message))
await p2.goto(`file://${ROOT}/dist-web/index.html`)
await p2.waitForTimeout(1200)
const labels = await p2.locator('.dm-label').allInnerTexts()
check('날짜가 바뀌면 세트 1부터 (영어 화면)', /Set 1\/3/.test(await p2.locator('.dm-sets').innerText()) && labels.length === 3, labels.join(' / '))
check('100계급: 목표가 크고 미션 +8 ⭐', /\+8⭐/.test(await p2.locator('.dm-pts').first().innerText()), `${labels.join(' / ')} · ${await p2.locator('.tier-tag').innerText().catch(() => '')}`)
await ctx2.close()
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors')
await b.close()
if (!ok || errs.length) process.exit(1)
