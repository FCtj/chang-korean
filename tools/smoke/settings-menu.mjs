// 설정 탭 점검: 메뉴(내 계정 · 내 설정 · 도움 · 기타) → 칸마다 화면 열고 ← 로 돌아오기
// 빌드 후 저장소 루트에서: node tools/smoke/settings-menu.mjs  (스크린샷: tools/_work/shots/set-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const b = await chromium.launch()
const errors = []
for (const theme of ['candy', 'carbon']) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('chang-korean:v2', JSON.stringify(s)); sessionStorage.setItem('seeded', '1') } } catch {} },
    { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme, gender: 'm', nickname: 'Jun', course: 'job', jobTrack: 'massage', newsSeen: '2026-11-28m', introDone: true, placementDone: true })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(`file://${ROOT}/dist-web/index.html`)
  await p.waitForTimeout(1200)
  await p.locator('.tabbar button, .tabbar a').last().click()
  await p.waitForTimeout(800)
  await p.screenshot({ path: `${OUT}/set-${theme}-menu.png`, fullPage: true })
  // 맨 위 '🌏 다른 언어 배우기'(앱 바꾸기, 다른 주소로 감)는 빼고
  const rows = await p.locator('.stg-row:not(.ed-row) .stg-row-title').allInnerTexts()
  console.log(theme, 'rows:', rows.join(' | '), '· 앱 바꾸기', await p.locator('.ed-row').count())
  for (const [i, tag] of [[1, 'lang'], [2, 'study'], [4, 'screen']]) {
    await p.locator('.stg-row:not(.ed-row)').nth(i).click()
    await p.waitForTimeout(500)
    if (theme === 'candy') await p.screenshot({ path: `${OUT}/set-${tag}.png` })
    console.log(theme, tag, '→', (await p.locator('.topbar-main').first().innerText()).trim())
    await p.locator('.topbar .bubble-btn').first().click()
    await p.waitForTimeout(400)
  }
  await ctx.close()
}
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no page errors')
await b.close()
