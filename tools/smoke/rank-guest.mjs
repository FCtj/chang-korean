// 익명 랭킹 점검 (2026-12-02): 로그인하지 않은 사람 → 랭킹에 '익명 #AB12' 로 보임 · 내 줄(나) · 내 순위 카드 '익명 #AE00' ·
// 가입 안내가 '지금은 익명으로…' 로 바뀜 · 카드를 1.5초 넘게 보고 '외웠어요' → 서버로 award_guest_points(기기 번호, ko, study, 1점, LA)
// 서버는 가짜(로컬 http 서버 + 가로채기). 빌드 후 저장소 루트에서: node tools/smoke/rank-guest.mjs  (스크린샷: tools/_work/shots/rank-guest-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const ME = 'ae000000-0000-4000-8000-000000000000'
const board = [
  { rank: 1, user_id: 'u1', display_name: 'Jun', avatar_url: null, country: 'LA', points: 300, is_guest: false },
  { rank: 2, user_id: 'u2', display_name: 'Keo', avatar_url: null, country: 'LA', points: 200, is_guest: false },
  { rank: 3, user_id: 'ab120000-0000-4000-8000-000000000000', display_name: '#AB12', avatar_url: null, country: 'TH', points: 120, is_guest: true },
  { rank: 4, user_id: ME, display_name: '#AE00', avatar_url: null, country: 'LA', points: 50, is_guest: true },
  { rank: 5, user_id: 'u5', display_name: 'Mai', avatar_url: null, country: 'VN', points: 0, is_guest: false },
]
let fail = 0
const check = (ok, m) => (console.log(`${ok ? '✓' : '✗'} ${m}`), ok || fail++)
const errors = []
const awards = []
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await ctx.addInitScript((s) => {
  try {
    localStorage.setItem('ck-splash-seen', '1')
    localStorage.setItem('ck-test-report', '1') // 자동 점검이어도 점수를 (가짜) 서버로 보냄
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('chang-korean:v2', JSON.stringify(s))
      sessionStorage.setItem('seeded', '1')
    }
  } catch {}
}, { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', course: 'topik', topikLevel: 1, newsSeen: '2026-11-28m', introDone: true, placementDone: true })
await ctx.route('**/*.supabase.co/**', async (route) => {
  const url = route.request().url()
  const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })
  const rpc = url.match(/\/rpc\/(\w+)/)?.[1]
  if (rpc === 'get_ranking') return json(board)
  if (rpc === 'get_guest_rank') return json([{ gid: ME, rank: 4, points: 50, total: 5 }])
  if (rpc === 'award_guest_points') {
    awards.push(JSON.parse(route.request().postData() || '{}'))
    return json(1)
  }
  if (url.includes('/auth/v1/')) return route.fulfill({ status: 401, contentType: 'application/json', body: '{}' })
  return json([])
})
await ctx.route('**/get.geojs.io/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"country_code":"LA","city":"Vientiane"}' }))
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
await p.goto(`file://${ROOT}/dist-web/index.html`)
await p.waitForTimeout(1500)
await p.locator('.tab', { hasText: /랭킹/ }).click()
await p.waitForTimeout(2200)
if (await p.locator('.cer').count()) {
  check(true, '익명이어도 랭킹을 열면 축하 · 응원 창')
  await p.locator('.cer-backdrop').click({ position: { x: 5, y: 5 } })
  await p.waitForTimeout(400)
}
const pods = await p.locator('.podium .pod-name').allTextContents()
check(pods.includes('익명 #AB12'), `시상대에 익명 손님: ${pods.join(', ')}`)
check(pods.includes('Jun') && pods.includes('Keo'), '가입자 이름은 그대로 (가림 없음)')
const meRow = p.locator('.board-list .board-row.me')
check((await meRow.count()) === 1 && /익명 #AE00/.test(await meRow.innerText()), `목록의 내 줄: ${(await meRow.allInnerTexts()).join(' ').replace(/\n/g, ' ')}`)
check(/익명 #AE00/.test(await p.locator('.my-rank-name').innerText()), '내 순위 카드 = 익명 #AE00')
check(/#4/.test(await p.locator('.my-rank-num').innerText()), '내 순위 #4')
check(/익명으로 랭킹에/.test(await p.locator('.rank-join .note').innerText()), '가입 안내: 지금은 익명으로…')
await p.screenshot({ path: `${OUT}/rank-guest-1.png` })
await p.locator('.board-list').scrollIntoViewIfNeeded()
await p.screenshot({ path: `${OUT}/rank-guest-2-list.png` })
// 공부 → 손님 점수
await p.locator('.tab').first().click()
await p.waitForTimeout(600)
await p.locator('button', { hasText: '공부하러 가기' }).first().click()
await p.waitForTimeout(1800)
await p.locator('button', { hasText: '외웠어요' }).last().click()
await p.waitForTimeout(3800)
const a = awards[0]
check(!!a && a.p_app === 'ko' && a.p_kind === 'study' && a.p_points === 1 && /^[0-9a-f-]{36}$/.test(a.p_device) && a.p_country === 'LA', `award_guest_points: ${JSON.stringify(a)}`)
console.log('page errors:', errors.length ? errors : 'none')
await b.close()
process.exit(fail || errors.length ? 1 : 0)
