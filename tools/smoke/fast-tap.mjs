// 빨리 누르기 막기 점검 (2026-12-02): 카드를 1.5초도 안 보고 '외웠어요'를 연달아 누르면 → 점수 0 · 미션 안 셈 · 3번째에 🐢 안내 · 의심 신호
// 1.5초 넘게 보고 누르면 → +1 ⭐ · 미션 셈. 계급은 '외웠어요'로는 안 오름 (문제로 맞힌 단어만)
// 빌드 후 저장소 루트에서: node tools/smoke/fast-tap.mjs
import { createRequire } from 'module'
const ROOT = process.cwd()
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const b = await chromium.launch()
let ok = true
const errs = []
const check = (name, cond, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) ok = false }
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
await ctx.addInitScript((s) => { try { localStorage.setItem('ck-splash-seen', '1'); if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
  { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', nickname: 'Jun', course: 'topik', newsSeen: '2026-11-28m', introDone: true, placementDone: true })
const p = await ctx.newPage()
p.on('pageerror', (e) => errs.push(e.message))
const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('chang-korean:v2')))
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1200)
await p.locator('button', { hasText: '공부하러 가기' }).first().click()
await p.waitForTimeout(400)
const s0 = await st()
const toasts = []
for (let i = 0; i < 3; i++) {
  await p.locator('button', { hasText: '외웠어요' }).last().click()
  await p.waitForTimeout(150)
  toasts.push(...(await p.locator('.toast, [role="status"]').allInnerTexts()))
}
await p.waitForTimeout(300)
const s1 = await st()
check('빨리 3번 → 점수 0', (s1.monthPoints ?? 0) === (s0.monthPoints ?? 0), `+${(s1.monthPoints ?? 0) - (s0.monthPoints ?? 0)}`)
check('빨리 3번 → 미션 안 셈', (s1.today?.marks ?? 0) === 0, `marks ${s1.today?.marks}`)
check('빨리 3번 → 진도는 기록 (외운 단어 3)', Object.keys(s1.known ?? {}).length === 3, `${Object.keys(s1.known ?? {}).length}`)
check('🐢 천천히 안내', toasts.some((x) => /천천히/.test(x)), toasts.filter(Boolean).slice(-2).join(' | ').replace(/\n/g, ' '))
check('의심 신호 +3', (s1.cheat?.fast ?? 0) >= 3, `${s1.cheat?.fast}`)
await p.waitForTimeout(1700)
await p.locator('button', { hasText: '외웠어요' }).last().click()
await p.waitForTimeout(400)
const s2 = await st()
check('1.5초 넘게 보고 누름 → +1 ⭐ · 미션 1', (s2.monthPoints ?? 0) - (s1.monthPoints ?? 0) === 1 && s2.today?.marks === 1, `+${(s2.monthPoints ?? 0) - (s1.monthPoints ?? 0)} · marks ${s2.today?.marks}`)
await p.locator('.topbar button').first().click()
await p.waitForTimeout(800)
check("'외웠어요'로는 계급 안 오름 (1계급)", /1계급/.test(await p.locator('.tier-tag').innerText()), await p.locator('.tier-tag').innerText())
await ctx.close()
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors')
await b.close()
if (!ok || errs.length) process.exit(1)
