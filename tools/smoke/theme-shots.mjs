// 테마 디자인 점검: 한국어판 홈 · 단원 목록 · 카드 앞뒤 · 설정을 테마마다 찍음
// 빌드 후 저장소 루트에서: node tools/smoke/theme-shots.mjs [candy ocean carbon]  (스크린샷: tools/_work/shots/theme-<테마>-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const themes = process.argv.slice(2).length ? process.argv.slice(2) : ['candy', 'ocean', 'carbon']
const b = await chromium.launch()
const errors = []
for (const theme of themes) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await ctx.route('**/*.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
  await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {}
      const fake = { speaking: false, pending: false, speak(u) { setTimeout(() => u.onend && u.onend(), 30) }, cancel() {}, resume() {}, getVoices: () => [], addEventListener() {} }
      Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true }); window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } } },
    { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme, gender: 'f', nickname: 'Noy', course: 'topik', topikLevel: 1, newsSeen: '2026-11-28m', introDone: true, placementDone: true, streak: 3 })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(`${theme}: ${e.message}`))
  await p.goto(`file://${ROOT}/dist-web/index.html`)
  await p.waitForTimeout(1500)
  await p.screenshot({ path: `${OUT}/theme-${theme}-1-home.png` })
  await p.screenshot({ path: `${OUT}/theme-${theme}-1-home-full.png`, fullPage: true })
  await p.locator('.all-units').click().catch(() => {})
  await p.waitForTimeout(600)
  await p.screenshot({ path: `${OUT}/theme-${theme}-2-units.png` })
  await p.goBack().catch(() => {})
  await p.goto(`file://${ROOT}/dist-web/index.html`)
  await p.waitForTimeout(1200)
  await p.locator('.continue').click().catch(() => {})
  await p.waitForTimeout(900)
  await p.screenshot({ path: `${OUT}/theme-${theme}-3-card.png` })
  await p.locator('.fcard').click().catch(() => {})
  await p.waitForTimeout(500)
  await p.screenshot({ path: `${OUT}/theme-${theme}-4-back.png` })
  await p.goto(`file://${ROOT}/dist-web/index.html`)
  await p.waitForTimeout(1200)
  await p.locator('.tab', { hasText: /설정/ }).click().catch(() => {})
  await p.waitForTimeout(600)
  await p.screenshot({ path: `${OUT}/theme-${theme}-5-settings.png` })
  await ctx.close()
}
console.log('errors:', errors.length ? errors : 'none')
await b.close()
