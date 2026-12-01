// 📸 포토존 점검: 도장 · 스티커 붙이기 → 손가락(마우스)으로 옮기기 · ↻ 로 크기와 기울기 · 지우기 · 저장 그림
// 빌드 후 저장소 루트에서: node tools/smoke/photozone.mjs [ko|ja|en|lo]  (스크린샷: tools/_work/shots/pz-<판>-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const ed = process.argv[2] || 'ko'
const page = ed === 'ko' ? 'dist-web/index.html' : `dist-web/${ed}/index.html`
const key = ed === 'ko' ? 'chang-korean:v2' : `chang-${ed}:v1`
const b = await chromium.launch()
const errors = []
let fail = 0
const check = (ok, m) => (console.log(`${ok ? '✓' : '✗'} ${m}`), ok || fail++)
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false })
await ctx.route('**/*.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
await ctx.addInitScript(
  ([k, s]) => {
    try {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(k, JSON.stringify(s))
        sessionStorage.setItem('seeded', '1')
      }
    } catch {}
  },
  [key, { v: 5, started: true, ui: 'ko', native: 'lo', country: ed === 'ko' ? 'LA' : 'ZZ', theme: 'candy', gender: 'f', nickname: ed === 'ja' ? 'さくら' : ed === 'ko' ? 'Noy' : '김하늘', course: 'topik', topikLevel: 1, newsSeen: '2026-11-28m', introDone: true, placementDone: true, streak: 3 }],
)
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
await p.goto(`file://${ROOT}/${page}`)
await p.waitForTimeout(1500)
await p.locator('.pz-entry').first().click()
await p.waitForTimeout(1500)
const items = p.locator('.pz-item')
check((await items.count()) >= 3, `처음 꾸미기 ${await items.count()}개 (도장 + 스티커)`)
await p.screenshot({ path: `${OUT}/pz-${ed}-1-start.png` })

// 도장 5개 고르기 칸
check((await p.locator('.pz-stamp').count()) === 5, '도장 5가지')
// 문구: 직접 쓰는 칸 없이, 기록으로 만든 업적에서 고름
check((await p.locator('#pz-caption, #pz-name').count()) === 0, '문구 · 이름을 직접 쓰는 칸 없음')
const achv = await p.locator('.pz-chips[role=radiogroup] .cchip').allTextContents()
check(achv.length >= 1 && achv.some((a) => /연속/.test(a)), `업적 고르기: ${achv.join(' / ')}`)
// 이름 도장 · 인증 도장 붙이기
await p.locator('.pz-stamp').nth(4).click()
await p.waitForTimeout(300)
await p.locator('.pz-stamp').nth(2).click()
await p.waitForTimeout(400)
const n1 = await items.count()
check((await p.locator('.pz-item.on').count()) === 1, `새로 붙인 도장이 골라짐 (모두 ${n1}개)`)

// 고른 것을 끌어서 옮기기
const box = async () => p.locator('.pz-item.on').boundingBox()
const b0 = await box()
await p.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2)
await p.mouse.down()
await p.mouse.move(b0.x + b0.width / 2 + 60, b0.y + b0.height / 2 + 150, { steps: 8 })
await p.mouse.up()
await p.waitForTimeout(300)
const b1 = await box()
check(Math.abs(b1.x - b0.x - 60) < 6 && Math.abs(b1.y - b0.y - 150) < 6, `끌어서 옮김 (${Math.round(b1.x - b0.x)}, ${Math.round(b1.y - b0.y)})`)

// ↻ 손잡이로 크게 · 돌리기
const h = await p.locator('.pz-item.on .pz-turn').boundingBox()
await p.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
await p.mouse.down()
await p.mouse.move(h.x + h.width / 2 + 40, h.y + h.height / 2 - 10, { steps: 8 })
await p.mouse.up()
await p.waitForTimeout(300)
const tf = await p.locator('.pz-item.on').evaluate((e) => [e.style.transform, e.offsetWidth])
check(tf[1] > b1.width + 10 && /rotate\(-?\d/.test(tf[0]) && tf[0] !== 'rotate(-10deg)', `↻ 로 크기 · 기울기 (${tf[0]}, 너비 ${Math.round(b1.width)}→${tf[1]})`)
await p.screenshot({ path: `${OUT}/pz-${ed}-2-moved.png` })

// 스티커 붙이고 옮긴 뒤 지우기
await p.locator('.pz-st').nth(10).click()
await p.waitForTimeout(300)
check((await items.count()) === n1 + 1, '스티커 붙음')
await p.locator('.pz-tools .pz-del').click()
await p.waitForTimeout(300)
check((await items.count()) === n1, '지우기')
// 빈 곳을 누르면 고르기 풀림 → 저장 그림에는 테두리가 없음
await p.locator('.pz-preview canvas').click({ position: { x: 20, y: 20 } })
await p.waitForTimeout(300)
check((await p.locator('.pz-item.on').count()) === 0, '빈 곳 누르면 고르기 풀림')
const png = await p.locator('.pz-preview canvas').evaluate((c) => c.toDataURL('image/png').length)
check(png > 50000, `저장할 그림 만들어짐 (${Math.round(png / 1024)}KB)`)
await p.locator('.pz-preview canvas').screenshot({ path: `${OUT}/pz-${ed}-3-canvas.png` })
// 프레임 바꾸기 (꾸미기는 그대로)
await p.locator('.pz-chips .cchip').filter({ hasText: /필름|ຟິມ/ }).click()
await p.waitForTimeout(500)
check((await items.count()) === n1, '프레임을 바꿔도 내가 붙인 것은 그대로')
await p.locator('.pz-preview canvas').screenshot({ path: `${OUT}/pz-${ed}-4-film.png` })
await p.locator('.pz-panel').screenshot({ path: `${OUT}/pz-${ed}-5-panel.png` })
console.log('page errors:', errors.length ? errors : 'none')
await b.close()
process.exit(fail ? 1 : 0)
