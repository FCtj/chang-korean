// 계급 점검 (20단계): 기초 과정이 아닌 코스(TOPIK)도 외운 단어 수로 계급이 오름 — 99개 = 4계급 🐣★★★★ → '외웠어요' 1번 → 100개 → 5계급 🐰★ 축하 띠
// 빌드 후 저장소 루트에서: node tools/smoke/rank-up.mjs  (스크린샷 tools/_work/shots/rank-up-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const b = await chromium.launch()
let ok = true
const check = (name, cond, extra = '') => { console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) ok = false }
const known = Object.fromEntries(Array.from({ length: 99 }, (_, i) => [`t-old-${i}`, 1]))
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
  { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', nickname: 'Jun', course: 'topik', newsSeen: '2026-11-28m', introDone: true, placementDone: true, known })
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => errs.push(e.message))
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1200)
check('TOPIK 99단어 → 4계급 병아리 ★★★★', /4계급[\s\S]*병아리[\s\S]*★★★★/.test(await p.locator('.tier-tag').innerText()), await p.locator('.tier-tag').innerText())
await p.locator('button', { hasText: '공부하러 가기' }).first().click()
await p.waitForTimeout(1200)
await p.locator('button', { hasText: '외웠어요' }).last().click()
await p.waitForTimeout(500)
const toast = await p.locator('.dm-toast').allInnerTexts()
check('100단어 → 계급 축하 띠', toast.some((x) => /토끼/.test(x)), toast.join(' | ').replace(/\n/g, ' '))
await p.screenshot({ path: `${OUT}/rank-up-1.png` })
await p.waitForTimeout(2800)
await p.locator('.topbar button').first().click()
await p.waitForTimeout(800)
check('홈 5계급 · 깡총 토끼 ★', /5계급[\s\S]*토끼[\s\S]*★/.test(await p.locator('.tier-tag').innerText()), await p.locator('.tier-tag').innerText())
await p.screenshot({ path: `${OUT}/rank-up-2.png`, clip: { x: 0, y: 0, width: 390, height: 160 } })
await ctx.close()
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors')
await b.close()
if (!ok || errs.length) process.exit(1)
