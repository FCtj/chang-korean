// 관리자 📊 통계 화면 점검: 로그인 · 서버를 흉내 내고(60일치 숫자 · 판 4개 · 나라 여러 개 · 사용자 수십 명)
// 탭 · 안쪽 탭마다 390 · 768 · 1280px, 밝은/어두운 테마로 캡처 + 가로 스크롤 · 화면 오류 검사
// 빌드 후 저장소 루트에서: node tools/smoke/admin-stats.mjs [--quick] [--tag 이름]   (스크린샷: tools/_work/shots/adm-stats-*.png)
import { createRequire } from 'module'
import { mkdirSync } from 'fs'
const ROOT = process.cwd()
const OUT = `${process.env.CK_WORK || `${ROOT}/tools/_work`}/shots`
mkdirSync(OUT, { recursive: true })
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const QUICK = process.argv.includes('--quick')
const TAG = process.argv.includes('--tag') ? process.argv[process.argv.indexOf('--tag') + 1] : 'adm-stats'
const REF = 'aoonpimjvqrdfbkeomya'
const UID = 'aaaaaaaa-1111-2222-3333-444444444444'
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) + 3600
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp, aud: 'authenticated' })}.sig`
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'admin@example.com', app_metadata: { provider: 'kakao' }, user_metadata: { name: '관리자' } }
const session = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user }

// ── 가짜 서버 숫자 (늘 같은 값이 나오게 씨앗 고정) ──
let seed = 7
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff)
const ri = (a, b) => Math.floor(a + rnd() * (b - a + 1))
const dayIso = (back) => new Date(Date.now() - back * 86400e3 + 7 * 3600e3).toISOString().slice(0, 10)
const APPS = ['ko', 'ja', 'en', 'lo']
const SCALE = { all: 1, ko: 0.55, ja: 0.2, en: 0.1, lo: 0.15 }
function overview(days, app) {
  seed = 7 + days + (app ? app.charCodeAt(0) : 0)
  const k = SCALE[app ?? 'all']
  const series = []
  for (let i = days - 1; i >= 0; i--) {
    const wave = 1 + 0.35 * Math.sin(i / 3.2) + (i < 10 ? 0.5 : 0)
    const active = Math.round(ri(18, 34) * wave * k)
    const anon = Math.round(ri(30, 70) * wave * k)
    // 0인 날도 자리를 지키는지 보려고 일부러 빈 날을 둠
    const empty = i === 17 || i === 18
    series.push({ day: dayIso(i), signups: empty ? 0 : Math.round(ri(0, 9) * wave * k), active: empty ? 0 : active, seconds: empty ? 0 : active * ri(420, 900), anon_active: empty ? 0 : anon, anon_seconds: empty ? 0 : anon * ri(200, 520) })
  }
  const last = (n, f) => series.slice(-n).reduce((s, d) => s + f(d), 0)
  return {
    today: dayIso(0),
    app: app ?? null,
    users: Math.round(1284 * k),
    new_today: series.at(-1).signups,
    new_7d: last(7, (d) => d.signups),
    new_30d: last(30, (d) => d.signups),
    active_today: series.at(-1).active,
    active_7d: Math.round(96 * k),
    active_30d: Math.round(240 * k),
    seconds_7d: last(7, (d) => d.seconds),
    anon_today: series.at(-1).anon_active,
    anon_7d: Math.round(310 * k),
    anon_seconds_7d: last(7, (d) => d.anon_seconds),
    points_7d: Math.round(48210 * k),
    series,
    countries: { LA: Math.round(612 * k), KR: Math.round(301 * k), TH: Math.round(144 * k), VN: Math.round(121 * k), MN: Math.round(62 * k), LB: Math.round(31 * k), ZZ: Math.round(13 * k) },
    natives: { lo: 402, th: 96, vi: 88, mn: 41, ar: 19, '': 120 },
    courses: app && app !== 'ko' ? { [`${app}:topik`]: Math.round(190 * k), [`${app}:job`]: Math.round(88 * k) } : { topik: 388, basic: 214, job: 122, citizen: 31, 'ja:topik': 190, 'ja:job': 48, 'en:topik': 77, 'lo:topik': 141, 'lo:job': 60 },
  }
}
const places = (app) => ({
  countries: { LA: 420, KR: 268, TH: 91, VN: 77, MN: 30, US: 12, JP: 9, LB: 6 },
  cities: [['LA', 'Vientiane', 311], ['KR', 'Seoul', 148], ['LA', 'Luang Prabang', 58], ['TH', 'Bangkok', 51], ['KR', 'Ansan', 44], ['VN', 'Hanoi', 40], ['LA', 'Pakse', 33], ['MN', 'Ulaanbaatar', 28], ['KR', 'Busan', 21], ['VN', 'Ho Chi Minh City', 19]].map(([country, city, n]) => ({ country, city, n })),
  by_app: app ? { [app]: { LA: 120, KR: 80, TH: 12 } } : { ko: { LA: 380, TH: 88, VN: 70 }, ja: { KR: 120, LA: 6 }, en: { KR: 61, US: 9 }, lo: { KR: 82, LA: 31 } },
  people: 913,
  anon_devices: 588,
})
function editions(days) {
  const o = {}
  for (const k of ['ja', 'en', 'lo']) {
    seed = 31 + k.charCodeAt(0)
    const d = []
    for (let i = days - 1; i >= 0; i--) { const u = ri(2, k === 'ja' ? 16 : 9); d.push({ day: dayIso(i), users: u, seconds: u * ri(300, 800) }) }
    o[k] = { users: k === 'ja' ? 238 : k === 'en' ? 77 : 201, active_today: d.at(-1).users, active_7d: ri(20, 50), active_30d: ri(60, 120), seconds_7d: d.slice(-7).reduce((s, x) => s + x.seconds, 0), days: d }
  }
  return o
}
function devices(days) {
  const o = {}
  for (const k of APPS) {
    seed = 99 + k.charCodeAt(1)
    const d = []
    for (let i = days - 1; i >= 0; i--) { const n = ri(20, 60) * (k === 'ko' ? 3 : 1); d.push({ day: dayIso(i), devices: n, anon: Math.round(n * (0.5 + rnd() * 0.3)) }) }
    o[k] = { devices_today: d.at(-1).devices, anon_today: d.at(-1).anon, devices_7d: ri(200, 400), anon_7d: ri(120, 200), devices_30d: ri(700, 1300), anon_30d: ri(400, 700), anon_seconds_7d: ri(40000, 190000), anon_words_7d: ri(3000, 21000), converted: ri(12, 80), countries_7d: { LA: ri(40, 140), KR: ri(20, 90), TH: ri(4, 30), VN: ri(3, 20) }, days: d }
  }
  return o
}
const purpose = (app) =>
  app === 'lo'
    ? { people: 182, with_purpose: 131, purposes: { travel: 71, life: 38, interpret: 22, work: 19 }, by_country: { KR: { travel: 66, life: 30, interpret: 20 }, LA: { life: 8, work: 6 } }, by_native: {}, combos: [{ set: 'travel', n: 51 }, { set: 'life,travel', n: 17 }, { set: 'interpret', n: 14 }], courses: { 'topik:1': 80, 'job:daily-4': 41, 'job:daily-7': 22 }, course_by_purpose: { travel: { 'job:daily-4': 38, 'topik:1': 30 }, interpret: { 'job:daily-7': 20 } } }
    : { people: 902, with_purpose: 640, purposes: { work: 302, school: 188, kpop: 141, travel: 96, family: 71, parttime: 60, citizen: 28 }, by_country: { LA: { work: 201, school: 90, kpop: 61 }, TH: { kpop: 48, travel: 31, work: 22 }, VN: { work: 51, school: 30 }, MN: { work: 20, school: 14 }, ZZ: { kpop: 9 } }, by_native: {}, combos: [{ set: 'work', n: 190 }, { set: 'school,work', n: 61 }, { set: 'kpop', n: 58 }, { set: 'kpop,travel', n: 33 }, { set: 'family', n: 21 }], courses: { 'topik:1': 240, basic: 201, 'job:eps-a': 88, 'topik:2': 61, citizen: 28, 'job:restaurant': 22 }, course_by_purpose: { work: { 'job:eps-a': 80, 'topik:1': 71, basic: 40 }, school: { 'topik:1': 90, 'topik:2': 44 }, kpop: { basic: 77, 'topik:1': 31 } } }
const logins = (days) => ({
  days,
  by: [
    { app: 'ko', provider: 'kakao', start: 212, success: 148, error: 9, abandoned: 55, devices: 180 },
    { app: 'ko', provider: 'facebook', start: 41, success: 0, error: 3, abandoned: 38, devices: 36 },
    { app: 'ja', provider: 'kakao', start: 66, success: 51, error: 2, abandoned: 13, devices: 60 },
    { app: 'lo', provider: 'kakao', start: 48, success: 39, error: 1, abandoned: 8, devices: 44 },
    { app: 'en', provider: 'email', start: 12, success: 7, error: 4, abandoned: 1, devices: 11 },
  ],
  recent: Array.from({ length: 14 }, (_, i) => ({ at: new Date(Date.now() - i * 2400e3).toISOString(), app: APPS[i % 4], provider: i % 5 === 1 ? 'facebook' : 'kakao', stage: ['success', 'start', 'abandoned', 'error'][i % 4], error: i % 4 === 3 ? 'KOE205: 동의 항목 설정 오류' : null, browser: i % 3 ? '크롬' : '카카오톡 앱 안', linked: true, device_id: `d${i}ab12` })),
  signups: [{ provider: 'kakao', n: 231 }, { provider: 'email', n: 6 }],
  server_pending: [{ provider: 'facebook', n: 12, last_at: new Date(Date.now() - 5400e3).toISOString() }],
})
const NAMES = ['쏨싸이', '분미', '캄라', '민수', '하나', '아농', 'Nguyen Van', 'Бат', 'Layla', '수진']
const users = (offset = 0, limit = 50) =>
  Array.from({ length: Math.min(limit, 64 - offset) }, (_, j) => {
    const i = offset + j
    return { user_id: `u-${i}`, display_name: `${NAMES[i % 10]}${i}`, avatar_url: null, country: ['LA', 'KR', 'TH', 'VN', 'MN'][i % 5], created_at: new Date(Date.now() - i * 86400e3).toISOString(), last_seen: new Date(Date.now() - i * 3600e3).toISOString(), last_sign_in: new Date(Date.now() - i * 5400e3).toISOString(), active_days: 30 - (i % 30), study_seconds: 4000 + i * 311, words: 120 + i * 7, questions: 300 + i, points: 2000 + i * 53, points_7d: 300 + i, course: 'topik', topik_level: 1 + (i % 3), native: 'lo', hour_caps: i % 9 === 0 ? 2 : 0, fast: i % 7 === 0 ? 30 : 2, correct: 50, geo_country: ['LA', 'KR', 'TH'][i % 3], geo_city: ['Vientiane', 'Seoul', 'Bangkok'][i % 3], login_name: `${NAMES[i % 10]} ${i}`, provider: i % 6 ? 'kakao' : 'email', email: `user${i}@example.com`, apps: i % 4 ? 'ko' : 'ko,ja,lo', total: 64 }
  })

const errors = []
const problems = []
const b = await chromium.launch()
const RUNS = QUICK ? [[390, 'candy']] : [[390, 'candy'], [390, 'carbon'], [768, 'candy'], [1280, 'candy'], [1280, 'carbon']]
for (const [width, theme] of RUNS) {
  const ctx = await b.newContext({ viewport: { width, height: width < 700 ? 844 : 900 }, deviceScaleFactor: width < 700 ? 2 : 1 })
  await ctx.addInitScript(({ k, v, s }) => {
    try {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(k, v)
        localStorage.setItem('chang-korean:v2', JSON.stringify(s))
        localStorage.setItem('ck-splash-seen', '1')
        sessionStorage.setItem('seeded', '1')
      }
    } catch {}
  }, { k: `sb-${REF}-auth-token`, v: JSON.stringify(session), s: { v: 5, started: true, ui: 'ko', native: 'lo', country: 'LA', theme, gender: 'f', course: 'topik', topikLevel: 1, newsSeen: '2026-11-22i', introDone: true, placementDone: true } })
  await ctx.route('**/*.supabase.co/**', async (route) => {
    const url = route.request().url()
    const body = route.request().postDataJSON?.() ?? null
    const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })
    if (url.includes('/auth/v1/user')) return json(user)
    if (url.includes('/auth/v1/settings')) return json({ external: { kakao: true, facebook: true } })
    const rpc = url.match(/\/rpc\/(\w+)/)?.[1]
    if (rpc === 'is_admin') return json(true)
    if (rpc === 'admin_overview') return json(overview(body?.p_days ?? 30, body?.p_app ?? null))
    if (rpc === 'admin_access_places') return json(places(body?.p_app ?? null))
    if (rpc === 'admin_edition_overview') return json(editions(body?.p_days ?? 30))
    if (rpc === 'admin_device_overview') return json(devices(body?.p_days ?? 30))
    if (rpc === 'admin_purpose_overview') return json(purpose(body?.p_app ?? 'ko'))
    if (rpc === 'admin_login_overview') return json(logins(body?.p_days ?? 7))
    if (rpc === 'admin_users') return json(users(body?.p_offset ?? 0, body?.p_limit ?? 50))
    if (rpc === 'admin_feedback_counts') return json({ new: 3, todo: 1, done: 12, skip: 2 })
    if (rpc === 'admin_feedback' || rpc === 'admin_reports') return json([])
    if (rpc) return json(null)
    return json([])
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(`${width}/${theme}: ${e.message}`))
  await p.goto(`file://${ROOT}/dist-web/index.html#admin`)
  await p.waitForSelector('.adm-tabs', { timeout: 15000 })
  await p.waitForTimeout(1200)
  const shot = async (name) => {
    await p.waitForTimeout(500)
    const over = await p.evaluate(() => {
      const w = document.documentElement.clientWidth
      const bad = []
      document.querySelectorAll('.adm *').forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.width && r.right > w + 1 && !el.closest('[data-scroll-x]')) bad.push(`${el.className || el.tagName} → ${Math.round(r.right)}px`)
      })
      return { scroll: document.documentElement.scrollWidth - w, bad: bad.slice(0, 4) }
    })
    if (over.scroll > 1 || over.bad.length) problems.push(`${width}/${theme} ${name}: 가로 넘침 ${over.scroll}px ${over.bad.join(' | ')}`)
    await p.screenshot({ path: `${OUT}/${TAG}-${width}-${theme}-${name}.png`, fullPage: true })
  }
  const mainTabs = await p.locator('.adm-tabs .adm-tab').count()
  for (let i = 0; i < mainTabs; i++) {
    const tab = p.locator('.adm-tabs .adm-tab').nth(i)
    const label = ((await tab.locator('.adm-tab-label').textContent()) ?? `${i}`).trim().replace(/[^\p{L}\p{N}]+/gu, '')
    if (QUICK && !/현황|통계|앱|로그인|사람/.test(label)) continue
    await tab.click()
    const subs = await p.locator('.adm-subtabs [role="tab"]').count()
    if (!subs) {
      await shot(`${i + 1}-${label}`)
      continue
    }
    for (let j = 0; j < subs; j++) {
      const sub = p.locator('.adm-subtabs [role="tab"]').nth(j)
      const sl = ((await sub.textContent()) ?? `${j}`).trim().replace(/[^\p{L}\p{N}]+/gu, '')
      await sub.click()
      await shot(`${i + 1}-${label}-${j + 1}-${sl}`)
    }
  }
  // 막대를 누르면 그날 값이 보이는지 (첫 그래프)
  if (width === 390 && theme === 'candy') {
    const stat = p.locator('.adm-tabs .adm-tab', { hasText: /통계|현황/ }).first()
    await stat.click()
    await p.locator('.adm-subtabs [role="tab"]').first().click().catch(() => {})
    await p.waitForTimeout(400)
    const hit = p.locator('.adm-hit').nth(5)
    if (await hit.count()) {
      await hit.scrollIntoViewIfNeeded()
      await hit.click({ force: true })
      await p.waitForTimeout(200)
      const tip = await p.locator('.adm-tip, .adm-chart-val').first().textContent().catch(() => '')
      console.log('막대 누름 →', (tip ?? '').replace(/\s+/g, ' ').trim())
      await p.screenshot({ path: `${OUT}/${TAG}-${width}-${theme}-tap.png` })
    }
  }
  await ctx.close()
}
await b.close()
console.log('가로 넘침:', problems.length ? problems : '없음')
console.log('화면 오류:', errors.length ? errors : '없음')
if (problems.length || errors.length) process.exit(1)
