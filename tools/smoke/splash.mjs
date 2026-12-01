// 처음 소개 장면 점검: 새 기기(기록 없음 · 로그인 안 함)로 열면 5장면이 저절로 넘어가고, 시작하기 → 처음 화면. 다시 열면 안 나옴
// 빌드 후 저장소 루트에서: node tools/smoke/splash.mjs [ko|ja|en|lo] [폰 언어 예: lo-LA]  (스크린샷 tools/_work/shots/splash-<판>-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const ED = process.argv[2] || 'ko'
const LOCALE = process.argv[3] || (ED === 'ko' ? 'lo-LA' : 'ko-KR')
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const b = await chromium.launch()
const errors = []
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: LOCALE })
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
const url = `file://${ROOT}/dist-web/${ED === 'ko' ? '' : ED + '/'}index.html`
await p.goto(url)
await p.waitForTimeout(600)
let ok = true
const check = (name, cond) => { console.log(`${cond ? '✓' : '✗'} ${name}`); if (!cond) ok = false }
check('소개 장면이 나옴', (await p.locator('.sp').count()) === 1)
// 장면마다 애니메이션이 끝날 즈음 찍기
// 장면이 바뀌는 때를 맞추려고 오른쪽을 눌러 넘김 (누르면 그 장면 시간이 처음부터)
for (let n = 1; n <= 5; n++) {
  await p.waitForTimeout(n === 1 ? 2300 : 2600)
  await p.screenshot({ path: `${OUT}/splash-${ED}-${n}.png` })
  console.log(`  장면 ${n}:`, (await p.locator('.sp-title').innerText()).trim())
  if (n < 5) await p.mouse.click(330, 400)
}
// 저절로 넘어가는지 (처음부터 다시: 1장면에서 3.4초 기다리면 2장면)
await p.mouse.click(40, 400); await p.mouse.click(40, 400); await p.mouse.click(40, 400); await p.mouse.click(40, 400)
await p.waitForTimeout(3500)
check('저절로 다음 장면', (await p.locator('.sp-s2').count()) === 1)
await p.locator('.sp-skip').click()
await p.waitForTimeout(300)
check('마지막 장면에 시작하기', (await p.locator('.sp-go.pulse').count()) === 1)
// 누르면 앞 장면으로 (왼쪽 1/3)
await p.mouse.click(40, 400)
await p.waitForTimeout(300)
check('왼쪽을 누르면 이전 장면', (await p.locator('.sp-s4').count()) === 1)
await p.locator('.sp-go').click()
await p.waitForTimeout(800)
check('시작하기 → 소개 장면 닫힘', (await p.locator('.sp').count()) === 0)
await p.screenshot({ path: `${OUT}/splash-${ED}-after.png` })
await p.reload()
await p.waitForTimeout(1000)
check('다시 열면 소개 장면 없음', (await p.locator('.sp').count()) === 0)
await ctx.close()
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no page errors')
await b.close()
if (!ok || errors.length) process.exit(1)
