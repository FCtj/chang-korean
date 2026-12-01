// 라-라 사전 점검 (라오스어판): 코스 '🏛️ 정부 공문서 말'이 보이는지 · 단어 찾기 → '?' 창의 '📖 라-라 사전'(법이 정한 뜻 · 관보 원문 · 정부 글 쪽 수 · 예문 원문)
// 빌드 후 저장소 루트에서: node tools/smoke/lala.mjs [낱말 …]  (스크린샷: tools/_work/shots/lala-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const words = process.argv.slice(2).length ? process.argv.slice(2) : ['ໄພພິບັດ', 'ການລົງທຶນ', 'ສະມາຊິກສະພາ']
let fail = 0
const check = (ok, m) => (console.log(`${ok ? '✓' : '✗'} ${m}`), ok || fail++)
const errors = []
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await ctx.route('**/*.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
await ctx.addInitScript(() => {
  try {
    if (!sessionStorage.getItem('s')) {
      localStorage.setItem('chang-lo:v1', JSON.stringify({ v: 5, started: true, ui: 'ko', native: 'lo', country: 'ZZ', theme: 'candy', gender: 'f', nickname: 'Noy', course: 'topik', topikLevel: 1, newsSeen: 'x', introDone: true, placementDone: true }))
      sessionStorage.setItem('s', '1')
    }
  } catch {}
})
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
await p.goto(`file://${ROOT}/dist-web/lo/index.html`)
await p.waitForTimeout(1500)
// 코스 고르기에 '정부 공문서 말'
const html = await p.content()
await p.locator('.course-change, .all-units').first().click().catch(() => {})
await p.waitForTimeout(700)
check((await p.getByText('정부 공문서 말').count()) > 0, "코스 목록에 '🏛️ 정부 공문서 말'")
await p.screenshot({ path: `${OUT}/lala-1-courses.png` })
for (const [i, w] of words.entries()) {
  await p.goto(`file://${ROOT}/dist-web/lo/index.html`)
  await p.waitForTimeout(1200)
  await p.locator('.search-entry').first().click()
  await p.waitForTimeout(500)
  await p.locator('.search-input').fill(w)
  await p.waitForTimeout(500)
  await p.locator('.search-row').first().click()
  await p.waitForTimeout(700)
  const box = p.locator('.wh-lala')
  const has = (await box.count()) === 1
  check(has, `'${w}' ? 창에 라-라 사전`)
  if (has) {
    const txt = await box.innerText()
    console.log('   ', txt.replace(/\s+/g, ' ').slice(0, 220))
    await box.scrollIntoViewIfNeeded()
    await p.screenshot({ path: `${OUT}/lala-${i + 2}-${i}.png` })
  }
}
console.log('page errors:', errors.length ? errors : 'none')
void html
await b.close()
process.exit(fail ? 1 : 0)
