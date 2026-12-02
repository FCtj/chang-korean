// 랭킹 '📸 자랑하기' 점검: 로그인 · 랭킹 서버를 흉내 냄 → 내 순위 2위 → 축하 창(또는 내 순위 카드)의 📸 자랑하기 →
// 포토존(상장)이 '이번 달 랭킹 2위!'(랭킹 기본 탭 = 이번 달) · 🏆 2위 · ⭐ 점수로 열림 (금 메달 도장)
// 빌드 후 저장소 루트에서: node tools/smoke/rank-brag.mjs  (스크린샷: tools/_work/shots/rank-brag-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const REF = 'aoonpimjvqrdfbkeomya'
const UID = 'aaaaaaaa-1111-2222-3333-444444444444'
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) + 3600
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp, aud: 'authenticated' })}.sig`
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: '', app_metadata: { provider: 'kakao' }, user_metadata: { name: 'Noy' } }
const session = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user }
const board = [
  { rank: 1, user_id: 'u1', display_name: 'Keo', avatar_url: null, country: 'LA', points: 420 },
  { rank: 2, user_id: UID, display_name: 'Noy', avatar_url: null, country: 'LA', points: 340 },
  { rank: 3, user_id: 'u3', display_name: 'Ploy', avatar_url: null, country: 'TH', points: 210 },
  { rank: 4, user_id: 'u4', display_name: 'Minh', avatar_url: null, country: 'VN', points: 120 },
]
let fail = 0
const check = (ok, m) => (console.log(`${ok ? '✓' : '✗'} ${m}`), ok || fail++)
const errors = []
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await ctx.addInitScript(({ k, v, s }) => {
  try {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem(k, v)
      localStorage.setItem('chang-korean:v2', JSON.stringify(s))
      sessionStorage.setItem('seeded', '1')
    }
  } catch {}
}, { k: `sb-${REF}-auth-token`, v: JSON.stringify(session), s: { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', gender: 'f', course: 'topik', topikLevel: 1, newsSeen: '2026-11-28m', introDone: true, placementDone: true, streak: 4 } })
await ctx.route('**/*.supabase.co/**', async (route) => {
  const url = route.request().url()
  const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })
  if (url.includes('/auth/v1/user')) return json(user)
  const rpc = url.match(/\/rpc\/(\w+)/)?.[1]
  if (rpc === 'get_ranking' || rpc === 'get_leaderboard') return json(board)
  if (rpc === 'get_my_rank') return json([{ rank: 2, points: 340, total: 4 }])
  return json([])
})
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1500)
await p.locator('.tab', { hasText: /랭킹/ }).click()
await p.waitForTimeout(2200)
const cer = await p.locator('.cer').count()
await p.screenshot({ path: `${OUT}/rank-brag-1-ranking.png` })
if (cer) {
  check((await p.locator('.cer .btn', { hasText: /자랑하기/ }).count()) === 1, '축하 창에 📸 자랑하기')
  await p.locator('.cer .btn', { hasText: /자랑하기/ }).click()
} else {
  check((await p.locator('.rank-brag').count()) === 1, '내 순위 아래 📸 자랑하기')
  await p.locator('.rank-brag').click()
}
await p.waitForTimeout(1500)
check((await p.locator('.screen.pz').count()) === 1, '포토존(상장)이 열림')
await p.locator('.pz-tab').nth(3).click()
await p.waitForTimeout(200)
const achv = await p.locator('.pz-chip-row[role=radiogroup] .cchip').allTextContents()
check(achv[0] === '이번 달 랭킹 2위!', `첫 문구: ${achv[0]}`)
check((await p.locator('.pz-chip-row .cchip.on').textContent()) === '이번 달 랭킹 2위!', '처음 고른 문구 = 순위')
check((await p.locator('.pz-frame.on, .pz-item').count()) >= 1, '도장 · 꾸미기 있음')
await p.locator('.pz-tab').nth(0).click()
await p.waitForTimeout(400)
await p.screenshot({ path: `${OUT}/rank-brag-2-photozone.png` })
await p.locator('.pz-preview canvas').screenshot({ path: `${OUT}/rank-brag-3-canvas.png` })
// 내 순위 카드의 단추도
await p.locator('.pz-top .bubble-btn').click()
await p.waitForTimeout(800)
if (await p.locator('.cer').count()) await p.locator('.cer .btn').last().click()
await p.waitForTimeout(300)
check((await p.locator('.rank-brag').count()) === 1, '내 순위 아래에도 📸 자랑하기')
await p.screenshot({ path: `${OUT}/rank-brag-4-card.png` })
console.log('page errors:', errors.length ? errors : 'none')
await b.close()
process.exit(fail ? 1 : 0)
