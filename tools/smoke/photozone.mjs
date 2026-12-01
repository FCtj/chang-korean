// 📸 포토존 점검 (휴대폰 사진 편집 앱 모양): 도구 탭 · 도장 · 스티커 붙이기 → 손가락(마우스)으로 옮기기 · ↻ 로 크기와 기울기 ·
// 지우기 · 되돌리기 · 업적 고르기 · 프레임 · 자랑하기 창 · 저장 그림
// 빌드 후 저장소 루트에서: node tools/smoke/photozone.mjs [ko|ja|en|lo]  (스크린샷: tools/_work/shots/pz-<판>-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
// 연속 3일 = 그제 · 어제 · 오늘 공부한 날 (연속 일수는 공부한 날 기록으로 셈)
const DAYS3 = [2, 1, 0].map((n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })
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
  [key, { v: 5, started: true, ui: 'ko', native: 'lo', country: ed === 'ko' ? 'LA' : 'ZZ', theme: 'candy', gender: 'f', nickname: ed === 'ja' ? 'さくら' : ed === 'ko' ? 'Noy' : '김하늘', course: 'topik', topikLevel: 1, newsSeen: '2026-11-28m', introDone: true, placementDone: true, streak: 3, studyDays: DAYS3 }],
)
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
await p.goto(`file://${ROOT}/${page}`)
await p.waitForTimeout(1500)
await p.locator('.pz-entry').first().click()
await p.waitForTimeout(1500)
const tab = (i) => p.locator('.pz-tab').nth(i).click()
const items = p.locator('.pz-item')

// 화면 모양: 위 줄 · 그림 · 고를 것 줄 · 탭 6개가 한 화면에 (스크롤 없이)
const fit = await p.evaluate(() => {
  const q = (s) => document.querySelector(s)?.getBoundingClientRect()
  return { pv: q('.pz-preview'), tabs: q('.pz-tabs'), top: q('.pz-top'), sh: document.scrollingElement.scrollHeight, vh: innerHeight }
})
check(fit.tabs.bottom <= fit.vh + 1 && fit.pv.top >= fit.top.bottom && fit.sh <= fit.vh + 1, `한 화면에: 그림 ${Math.round(fit.pv.width)}×${Math.round(fit.pv.height)} · 탭 아래 ${Math.round(fit.tabs.bottom)}/${fit.vh}`)
check((await p.locator('.pz-tab').count()) === 6, '도구 탭 6개')
check((await items.count()) >= 3, `처음 꾸미기 ${await items.count()}개 (도장 + 스티커)`)
check((await p.locator('.pz-frame').count()) === 4, '프레임 탭: 작은 그림 4개')
await p.screenshot({ path: `${OUT}/pz-${ed}-1-start.png` })

// 업적: 직접 쓰는 칸 없이 기록에서 고름
check((await p.locator('#pz-caption, #pz-name, textarea').count()) === 0, '문구 · 이름을 직접 쓰는 칸 없음')
await tab(3)
await p.waitForTimeout(200)
const achv = await p.locator('.pz-chip-row[role=radiogroup] .cchip').allTextContents()
check(achv.length >= 1 && achv.some((a) => /연속/.test(a)), `업적 고르기: ${achv.join(' / ')}`)

// 도장 탭: 5가지 → 이름 도장 · 인증 도장 붙이기
await tab(1)
await p.waitForTimeout(200)
check((await p.locator('.pz-stamp').count()) === 5, '도장 5가지')
await p.locator('.pz-stamp').nth(4).click()
await p.waitForTimeout(300)
await p.locator('.pz-tool.on').click() // 완료 → 다시 도장 줄
await p.waitForTimeout(200)
await p.locator('.pz-stamp').nth(2).click()
await p.waitForTimeout(400)
const n1 = await items.count()
check((await p.locator('.pz-item.on').count()) === 1 && (await p.locator('.pz-tools').count()) === 1, `새로 붙인 도장이 골라지고 고치는 도구가 나옴 (모두 ${n1}개)`)

// 고른 것을 끌어서 옮기기
const box = async () => p.locator('.pz-item.on').boundingBox()
const b0 = await box()
await p.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2)
await p.mouse.down()
await p.mouse.move(b0.x + b0.width / 2 + 40, b0.y + b0.height / 2 + 90, { steps: 8 })
await p.mouse.up()
await p.waitForTimeout(300)
const b1 = await box()
check(Math.abs(b1.x - b0.x - 40) < 6 && Math.abs(b1.y - b0.y - 90) < 6, `끌어서 옮김 (${Math.round(b1.x - b0.x)}, ${Math.round(b1.y - b0.y)})`)

// ↻ 손잡이로 크게 · 돌리기
const h = await p.locator('.pz-item.on .pz-turn').boundingBox()
await p.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
await p.mouse.down()
await p.mouse.move(h.x + h.width / 2 + 30, h.y + h.height / 2 - 8, { steps: 8 })
await p.mouse.up()
await p.waitForTimeout(300)
const tf = await p.locator('.pz-item.on').evaluate((e) => [e.style.transform, e.offsetWidth])
check(tf[1] > b1.width + 8 && /rotate\(-?\d/.test(tf[0]) && tf[0] !== 'rotate(-10deg)', `↻ 로 크기 · 기울기 (${tf[0]}, 너비 ${Math.round(b1.width)}→${tf[1]})`)
await p.screenshot({ path: `${OUT}/pz-${ed}-2-moved.png` })

// 되돌리기: 돌리기 전으로
await p.locator('.pz-undo').click()
await p.waitForTimeout(200)
const afterUndo = await p.locator('.pz-item').evaluateAll((els) => els.map((e) => e.style.transform))
check(afterUndo.includes('rotate(-10deg)'), '↶ 되돌리기: 돌리기 전으로')

// 스티커 탭: 붙이고 지우기, 되돌리기로 살리기
await p.locator('.pz-preview canvas').click({ position: { x: 10, y: 10 } })
await tab(2)
await p.waitForTimeout(200)
await p.locator('.pz-st').nth(10).click()
await p.waitForTimeout(300)
check((await items.count()) === n1 + 1, '스티커 붙음')
await p.locator('.pz-tools .pz-del').click()
await p.waitForTimeout(300)
check((await items.count()) === n1, '지우기')
await p.locator('.pz-undo').click()
await p.waitForTimeout(300)
check((await items.count()) === n1 + 1, '↶ 지운 것 되살리기')
// 빈 곳을 누르면 고르기 풀림 → 저장 그림에는 테두리가 없음
await p.locator('.pz-preview canvas').click({ position: { x: 10, y: 10 } })
await p.waitForTimeout(300)
check((await p.locator('.pz-item.on').count()) === 0, '빈 곳 누르면 고르기 풀림')
const png = await p.locator('.pz-preview canvas').evaluate((c) => c.toDataURL('image/png').length)
check(png > 50000, `저장할 그림 만들어짐 (${Math.round(png / 1024)}KB)`)
await p.locator('.pz-preview canvas').screenshot({ path: `${OUT}/pz-${ed}-3-canvas.png` })
// 프레임 탭: 필름으로 (꾸미기는 그대로)
await tab(0)
await p.waitForTimeout(300)
await p.locator('.pz-frame').nth(3).click()
await p.waitForTimeout(500)
check((await items.count()) === n1 + 1, '프레임을 바꿔도 내가 붙인 것은 그대로')
await p.locator('.pz-preview canvas').screenshot({ path: `${OUT}/pz-${ed}-4-film.png` })
await p.screenshot({ path: `${OUT}/pz-${ed}-5-frames.png` })
// 자랑하기 창
await p.locator('.pz-brag').click()
await p.waitForTimeout(400)
check((await p.locator('.pz-sheet .btn').count()) >= 3, '자랑하기 창: 페이스북 · 저장 · 공유')
await p.screenshot({ path: `${OUT}/pz-${ed}-6-sheet.png` })
console.log('page errors:', errors.length ? errors : 'none')
await b.close()
process.exit(fail ? 1 : 0)
