// 랭킹 50위 점검: 서버를 흉내 내어 50명을 보냄 → 시상대 3명 + 목록 4~20위만 → '더 보기' → 50위까지
// 내가 50위 밖(57위)이면 목록 끝에 내 줄만 따로 · 안내 '50위까지 보여요'
// 빌드 후 저장소 루트에서: node tools/smoke/rank-top50.mjs  (스크린샷: tools/_work/shots/rank-top50-*.png)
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
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: '', app_metadata: { provider: 'email' }, user_metadata: { name: 'Noy' } }
const session = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user }
const NAMES = ['Keo', 'Ploy', 'Minh', 'Bat', 'Lina', 'Somchai', 'Anh', 'Dorj', 'Rami', 'Kham', 'Nok', 'Huong', 'Tuya', 'Sara', 'Vong']
const CC = ['LA', 'TH', 'VN', 'MN', 'LB']
const boardWith = (meRank) =>
  Array.from({ length: 50 }, (_, i) => ({
    rank: i + 1,
    user_id: i + 1 === meRank ? UID : `u${i + 1}`,
    display_name: i + 1 === meRank ? 'Noy' : `${NAMES[i % NAMES.length]}${i >= NAMES.length ? i : ''}`,
    avatar_url: null,
    country: CC[i % CC.length],
    points: 900 - i * 15,
  }))
let fail = 0
const check = (ok, m) => (console.log(`${ok ? '✓' : '✗'} ${m}`), ok || fail++)
const errors = []
const b = await chromium.launch()

async function open(meRank) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await ctx.addInitScript(({ k, v, s }) => {
    try {
      localStorage.setItem(k, v)
      localStorage.setItem('chang-korean:v2', JSON.stringify(s))
      localStorage.setItem('ck-splash-seen', '1')
    } catch {}
  }, { k: `sb-${REF}-auth-token`, v: JSON.stringify(session), s: { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme: 'candy', gender: 'f', course: 'topik', topikLevel: 1, newsSeen: '2026-11-28m', introDone: true, placementDone: true } })
  const board = meRank <= 50 ? boardWith(meRank) : boardWith(0)
  await ctx.route('**/*.supabase.co/**', async (route) => {
    const url = route.request().url()
    const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })
    if (url.includes('/auth/v1/user')) return json(user)
    const rpc = url.match(/\/rpc\/(\w+)/)?.[1]
    if (rpc === 'get_ranking' || rpc === 'get_leaderboard') return json(board)
    if (rpc === 'get_my_rank') return json([{ rank: meRank, points: meRank <= 50 ? 900 - (meRank - 1) * 15 : 12, total: 64 }])
    return json([])
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(`file://${ROOT}/dist-web/index.html`)
  await p.waitForTimeout(1500)
  await p.locator('.tab', { hasText: /랭킹/ }).click()
  await p.waitForTimeout(2200)
  // 축하 · 응원 창이 뜨면 닫기
  for (let n = 0; n < 2 && (await p.locator('.cer').count()); n++) {
    await p.locator('.cer-backdrop').click({ position: { x: 5, y: 5 } })
    await p.waitForTimeout(400)
  }
  return { ctx, p }
}

// ① 나는 2위 · 50명
{
  const { ctx, p } = await open(2)
  check((await p.locator('.podium .pod').count()) === 3, '시상대 3명')
  const rows = await p.locator('.board-list .board-row').count()
  check(rows === 17, `목록은 4~20위 (17줄): ${rows}`)
  check((await p.locator('.board-more').count()) === 1, "'더 보기' 단추")
  check(/50위까지/.test((await p.locator('.board-more').textContent()) || ''), `단추 글: ${await p.locator('.board-more').textContent()}`)
  check((await p.locator('.board-top50').count()) === 1, "안내 '50위까지 보여요'")
  check((await p.locator('.board-outside').count()) === 0, '목록 안에 있으면 따로 줄 없음')
  await p.locator('.board-more').scrollIntoViewIfNeeded()
  await p.screenshot({ path: `${OUT}/rank-top50-1-first20.png` })
  await p.locator('.board-more').click()
  await p.waitForTimeout(300)
  const all = await p.locator('.board-list .board-row').count()
  check(all === 47, `더 보기 → 4~50위 (47줄): ${all}`)
  check((await p.locator('.board-more').count()) === 0, "다 펼치면 '더 보기' 사라짐")
  const last = await p.locator('.board-list .board-row .board-rank').last().textContent()
  check(last === '50', `마지막 줄 = 50위: ${last}`)
  await ctx.close()
}

// ② 나는 57위 (50위 밖)
{
  const { ctx, p } = await open(57)
  const rows = await p.locator('.board-list .board-row').count()
  check(rows === 17, `목록 17줄: ${rows}`)
  check((await p.locator('.board-list .board-row.me').count()) === 0, '목록 안에는 내가 없음')
  check((await p.locator('.board-outside').count()) === 1, '내 줄만 따로 한 줄')
  check((await p.locator('.board-outside .board-rank').textContent()) === '57', '내 순위 57')
  await p.locator('.board-top50').scrollIntoViewIfNeeded()
  await p.screenshot({ path: `${OUT}/rank-top50-2-outside.png` })
  await p.locator('.board-more').click()
  await p.waitForTimeout(300)
  check((await p.locator('.board-list .board-row').count()) === 47, '더 보기 → 47줄')
  check((await p.locator('.board-outside').count()) === 1, '펼친 뒤에도 내 줄 (57위) 그대로')
  await ctx.close()
}
console.log('page errors:', errors.length ? errors : 'none')
await b.close()
process.exit(fail ? 1 : 0)
