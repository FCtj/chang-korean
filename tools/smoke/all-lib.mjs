// 화면 전수 캡처용 공용 도구 (tools/smoke/all-screens.mjs 가 씀)
// - open(): 판 · 화면 크기 · 저장 상태 · 서버 흉내(로그인 안 함/함)로 앱 열기
// - shot(): 캡처 + 자동 검사(가로 스크롤 · 화면 밖 · 잘린 글자 · 겹친 버튼 · 작은 버튼 · 깨진 그림 · 이상한 글자 · 남은 한글 · 흐린 글자 · 콘솔 오류)
import { createRequire } from 'module'
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync, appendFileSync } from 'fs'
import { createServer } from 'http'
import { extname, join, normalize } from 'path'

export const ROOT = process.cwd()
export const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const LABEL = (process.argv.find((a) => a.startsWith('--label=')) || '--label=full').slice(8)
export const OUT = `${WORK}/all/${LABEL}`
export const { chromium } = (() => {
  const r = createRequire(import.meta.url)
  try {
    return r('playwright')
  } catch {
    return r('/opt/node22/lib/node_modules/playwright')
  }
})()

export const KEY = { ko: 'chang-korean:v2', ja: 'chang-ja:v1', en: 'chang-en:v1', lo: 'chang-lo:v1' }
// dist-web 을 작은 서버로 띄움 (file:// 로는 소리 목록 같은 fetch 가 막혀서 실제와 다름)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg' }
const server = createServer((req, res) => {
  let path = normalize(decodeURIComponent(req.url.split('?')[0]))
  if (path.endsWith('/')) path += 'index.html'
  const file = join(`${ROOT}/dist-web`, path)
  if (!file.startsWith(`${ROOT}/dist-web`) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404)
    return res.end('not found')
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(file))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
server.unref()
export const BASE = `http://127.0.0.1:${server.address().port}`
export const URL_OF = { ko: `${BASE}/`, ja: `${BASE}/ja/`, en: `${BASE}/en/`, lo: `${BASE}/lo/` }

const REF = 'aoonpimjvqrdfbkeomya'
const UID = 'aaaaaaaa-1111-2222-3333-444444444444'
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
export function fakeSession(name = 'Noy') {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp, aud: 'authenticated' })}.sig`
  const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: '', app_metadata: { provider: 'email' }, user_metadata: { name } }
  return { key: `sb-${REF}-auth-token`, user, session: { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user } }
}
const NAMES = ['Keo', 'Ploy', 'Minh', 'Bat', 'Lina', 'Somchai Phommachanh', 'Anh', 'Dorjsuren', 'Rami', 'Kham', 'Nok', 'Nguyen Thi Huong', 'Tuya', 'Sara', 'Vong']
const CC = ['LA', 'TH', 'VN', 'MN', 'LB']
export const board = (meRank) =>
  Array.from({ length: 50 }, (_, i) => ({
    rank: i + 1,
    user_id: i + 1 === meRank ? UID : `u${i + 1}`,
    display_name: i + 1 === meRank ? 'Noy' : `${NAMES[i % NAMES.length]}${i >= NAMES.length ? i : ''}`,
    avatar_url: null,
    country: CC[i % CC.length],
    points: 12900 - i * 215,
  }))

/** 모든 캡처의 검사 결과 */
export const REPORT = []
let seq = 0

/**
 * 앱 열기
 * @param b 브라우저
 * @param o { ed, seed, w, h, login, dark, extra(localStorage 더 넣을 것), voices }
 */
export async function open(b, o) {
  const { ed, seed = null, w = 390, h = 844, login = false, extra = {}, hash = '', rpc = {} } = o
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: o.dsf ?? 1, colorScheme: o.dark ? 'dark' : 'light', serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const fs = fakeSession()
  const st = { errors: [], failed: [], ed, w, h }
  await ctx.route('**/*.supabase.co/**', async (route) => {
    const url = route.request().url()
    const json = (x, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) })
    if (url.includes('/auth/v1/settings')) return json({ external: { kakao: true, facebook: true, email: true } })
    if (url.includes('/auth/v1/user')) return login ? json(fs.user) : json({ message: 'no' }, 401)
    const name = url.match(/\/rpc\/(\w+)/)?.[1]
    if (name && name in rpc) return json(typeof rpc[name] === 'function' ? rpc[name](route.request()) : rpc[name])
    if (name === 'get_ranking' || name === 'get_leaderboard') return json(login ? board(o.meRank ?? 7) : board(0))
    if (name === 'get_my_rank') return json(login ? [{ rank: o.meRank ?? 7, points: 12900 - 6 * 215, total: 64 }] : [])
    return json([])
  })
  // 소리 파일 · 바깥 주소는 막음 (캡처에 필요 없음)
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)(?!.*supabase\.co)/, (route) => route.abort())
  await ctx.addInitScript(
    ({ key, seed, extra, login, sk, sv }) => {
      try {
        if (!sessionStorage.getItem('seeded')) {
          if (seed) localStorage.setItem(key, JSON.stringify(seed))
          for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
          if (login) localStorage.setItem(sk, sv)
          sessionStorage.setItem('seeded', '1')
        }
      } catch {}
      window.__spoken = []
      const fake = { speaking: false, pending: false, speak(u) { window.__spoken.push([u.text, u.lang]); setTimeout(() => u.onend && u.onend(), 30) }, cancel() {}, resume() {}, pause() {}, getVoices: () => [{ lang: 'ko-KR', name: 'Yuna', localService: true }, { lang: 'ja-JP', name: 'Kyoko', localService: true }, { lang: 'en-US', name: 'Samantha', localService: true }], addEventListener() {}, removeEventListener() {} }
      try { Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true }) } catch {}
      window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } }
      // 소리 재생은 조용히 끝난 것으로
      try { HTMLMediaElement.prototype.play = function () { setTimeout(() => this.dispatchEvent(new Event('ended')), 30); return Promise.resolve() } } catch {}
    },
    { key: KEY[ed], seed, extra, login, sk: fs.key, sv: JSON.stringify(fs.session) },
  )
  const p = await ctx.newPage()
  p.on('pageerror', (e) => st.errors.push('pageerror: ' + e.message.slice(0, 200)))
  p.on('console', (m) => {
    if (m.type() !== 'error') return
    const t = m.text()
    if (/ERR_FAILED|ERR_BLOCKED|net::|Failed to load resource/.test(t)) return // 막아 둔 바깥 주소
    st.errors.push('console: ' + t.slice(0, 200))
  })
  p.on('requestfailed', (r) => {
    const u = r.url()
    if (!u.startsWith(BASE)) return // 일부러 막은 바깥 주소
    st.failed.push(u.replace(BASE, ''))
  })
  p.on('response', (r) => {
    if (r.status() >= 400 && r.url().startsWith(BASE) && !/\/audio-(lo|ko|ja)\//.test(r.url())) st.failed.push(`${r.status()} ${r.url().replace(BASE, '')}`)
  })
  await p.goto(URL_OF[ed] + hash)
  await p.waitForTimeout(1300)
  return { ctx, p, st }
}

/** 화면 안에서 도는 자동 검사 */
function auditInPage(opt) {
  const W = innerWidth
  const H = innerHeight
  const out = { hscroll: 0, off: [], cut: [], spill: [], overlap: [], seethru: [], small: [], img: [], bad: [], hangul: [], lowc: [] }
  const de = document.documentElement
  if (de.scrollWidth > W + 1) out.hscroll = de.scrollWidth
  const desc = (el) => {
    const c = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''
    return `${el.tagName.toLowerCase()}${c ? '.' + c : ''}「${(el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 28)}」`
  }
  const rectOf = (el) => {
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) return null
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p)
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05) return null
    }
    return r
  }
  // 맨 위 층(시트 · 창이 떠 있으면 그 안)만 본다
  const layers = [...document.querySelectorAll('.sheet-backdrop, .cer-backdrop, [role="dialog"]')].filter((e) => rectOf(e))
  const top = layers.length ? layers[layers.length - 1].closest('.sheet-backdrop, .cer-backdrop') || layers[layers.length - 1] : document.body
  const inScrollX = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p)
      if (/(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) return true
    }
    return false
  }
  const clipped = (el, r) => {
    // 부모가 넘친 부분을 가리고 있으면(overflow hidden) 화면에는 안 보임
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p)
      if (/(hidden|clip)/.test(cs.overflowX)) {
        const pr = p.getBoundingClientRect()
        if (pr.right <= W + 1 && pr.left >= -1) return true
      }
    }
    return false
  }
  const skipDeco = (el) => el.closest('.confetti, .spark, .hero-blob, [aria-hidden="true"], .fcard-face.back, .fcard-face.front')
  const seenOff = new Set()
  const all = top.querySelectorAll('*')
  const textEls = []
  for (const el of all) {
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    const isCtl = /^(BUTTON|A|INPUT|SELECT|TEXTAREA|IMG)$/.test(el.tagName) || el.getAttribute('role') === 'button'
    if (!hasText && !isCtl) continue
    const r = rectOf(el)
    if (!r) continue
    if (hasText) textEls.push([el, r])
    // 화면 밖
    if ((r.right > W + 1.5 || r.left < -1.5) && !inScrollX(el) && !clipped(el, r) && !skipDeco(el)) {
      const d = `${desc(el)} x=${Math.round(r.left)}~${Math.round(r.right)}`
      if (!seenOff.has(d)) seenOff.add(d), out.off.push(d)
    }
    // 잘린 글자
    if (hasText) {
      const cs = getComputedStyle(el)
      if (el.scrollWidth > el.clientWidth + 1 && /(hidden|clip)/.test(cs.overflowX) && cs.display !== 'inline') out.cut.push(`${cs.textOverflow === 'ellipsis' ? '…' : '✂'} ${desc(el)} ${el.scrollWidth}>${el.clientWidth}`)
      else if (el.scrollHeight > el.clientHeight + 3 && /(hidden|clip)/.test(cs.overflowY) && cs.display !== 'inline' && !cs.webkitLineClamp?.match(/\d/)) out.cut.push(`↕ ${desc(el)} ${el.scrollHeight}>${el.clientHeight}`)
      else if (cs.webkitLineClamp?.match(/\d/) && el.scrollHeight > el.clientHeight + 3) out.cut.push(`… ${desc(el)} (줄 수 제한)`)
    }
    if (el.tagName === 'IMG' && el.complete && el.naturalWidth === 0) out.img.push(desc(el) + ' ' + (el.getAttribute('src') || '').slice(0, 60))
  }
  // 글자가 자기 칸(버튼 · 카드 · 칩) 밖으로 삐져나옴
  const BOX = 'button, a, li, .panel, .sheet, .chip, .pill, [class*="card"], [class*="-row"], .opt, .wchip'
  for (const [el] of textEls) {
    if (skipDeco(el) && !el.closest('.fcard-face')) continue
    const box = el.closest(BOX)
    if (!box || box === el) continue
    const br = box.getBoundingClientRect()
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue
      const rg = document.createRange()
      rg.selectNodeContents(n)
      const tr = rg.getBoundingClientRect()
      if (!tr.width) continue
      const cs = getComputedStyle(el)
      if (cs.position === 'absolute' || cs.position === 'fixed') continue
      if (el.closest('.fcard-face') && !el.closest('.fcard.flipped .fcard-face.back, .fcard:not(.flipped) .fcard-face.front')) continue
      // 말줄임(…)으로 가려진 글자는 '잘림' 쪽에서 셈
      if (/(hidden|clip)/.test(cs.overflowX) || /(hidden|clip)/.test(getComputedStyle(el.parentElement).overflowX)) continue
      const scrollsY = /(auto|scroll)/.test(getComputedStyle(box).overflowY) // 스크롤되는 창은 아래로 넘치는 게 정상
      if (tr.right > br.right + 2.5 || tr.left < br.left - 2.5 || (!scrollsY && (tr.bottom > br.bottom + 4 || tr.top < br.top - 4))) {
        // 넘친 곳을 칸이 가려 주면 '잘림' 쪽에서 잡힘
        out.spill.push(`${desc(el)} ← ${desc(box).split('「')[0]} (${Math.round(tr.left - br.left)},${Math.round(br.right - tr.right)},${Math.round(br.bottom - tr.bottom)})`)
        break
      }
    }
  }
  // 비쳐 보이는 겹침: 글자 위를 다른 칸이 덮었는데 그 칸 바탕이 반투명이라 밑의 글자가 비쳐 보임 (2026-12-13 라오어판 문제 결과 칸)
  const opaqueBg = (e) => { const cs = getComputedStyle(e); if (cs.backdropFilter && cs.backdropFilter !== 'none') return true /* 흐림 유리(탭 막대) — 밑 글자가 흐려져 안 읽힘 */; if (cs.backgroundImage && cs.backgroundImage !== 'none' && !/gradient\(rgba?\([^)]*,\s*0?\.\d+\)/.test(cs.backgroundImage)) return true; const m = cs.backgroundColor.match(/rgba?\(([^)]+)\)/); if (!m) return false; const a = m[1].split(/[, /]+/).map(Number)[3]; return a === undefined || a > 0.95 }
  const seenSee = new Set()
  for (const [el] of textEls) {
    if (skipDeco(el) || el.closest('.sp-conf') || getComputedStyle(el).pointerEvents === 'none') continue // 누를 수 없는 것(알림 · 장식)은 점으로 맨 위를 알 수 없음
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue
      const rg = document.createRange()
      rg.selectNodeContents(n)
      const tr = rg.getBoundingClientRect()
      if (!tr.width || tr.bottom < 2 || tr.top > H - 2) continue
      const x = Math.min(W - 1, Math.max(1, tr.left + tr.width / 2)), y = tr.top + tr.height / 2
      const hit = document.elementFromPoint(x, y)
      if (!hit || hit === el || el.contains(hit) || hit.contains(el)) continue
      if (skipDeco(hit)) continue
      let cover = null
      let solid = false
      for (let q = hit; q && !q.contains(el); q = q.parentElement) {
        cover = q
        if (opaqueBg(q)) { solid = true; break }
      }
      if (!solid && cover) {
        const k = desc(el) + desc(cover)
        if (!seenSee.has(k)) seenSee.add(k), out.seethru.push(`${desc(el)} 위에 ${desc(cover).slice(0, 50)}`)
      }
      break
    }
  }
  // 누르는 것: 작은 것 · 겹친 것
  const ctls = [...top.querySelectorAll('button, a[href], input, select, textarea, [role="button"]')].map((el) => [el, rectOf(el)]).filter(([el, r]) => r && !el.disabled)
  for (const [el, r] of ctls) {
    if (Math.min(r.width, r.height) < 32 && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) out.small.push(`${desc(el)} ${Math.round(r.width)}×${Math.round(r.height)}`)
  }
  const inView = ctls.filter(([, r]) => r.bottom > 0 && r.top < H && r.right > 0 && r.left < W)
  for (let i = 0; i < inView.length; i++)
    for (let j = i + 1; j < inView.length; j++) {
      const [a, ra] = inView[i]
      const [b2, rb] = inView[j]
      if (a.contains(b2) || b2.contains(a)) continue
      if (a.matches('.fcard') || b2.matches('.fcard')) continue // 카드 위에 얹은 ? · 듣기 버튼
      const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)
      const iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)
      if (ix <= 2 || iy <= 2) continue
      // 고정된 막대(탭 · 아래 버튼) 밑으로 지나가는 것은 스크롤로 풀리므로 뺌
      const fixed = (e) => { for (let p = e; p && p !== document.body; p = p.parentElement) { const ps = getComputedStyle(p).position; if (ps === 'fixed' || ps === 'sticky') return true } return false }
      if (fixed(a) !== fixed(b2)) continue
      // 뒤집힌 카드 앞 · 뒤
      if ((a.closest('.fcard-face') || b2.closest('.fcard-face')) && a.closest('.fcard') === b2.closest('.fcard') && a.closest('.fcard-face') !== b2.closest('.fcard-face')) continue
      const area = ix * iy
      if (area / Math.min(ra.width * ra.height, rb.width * rb.height) > 0.08) out.overlap.push(`${desc(a)} ↔ ${desc(b2)} (${Math.round(ix)}×${Math.round(iy)})`)
    }
  // 이상한 글자 · 남은 한글 · 흐린 글자
  const BAD = /undefined|NaN|\[object Object\]|(^|[\s:(])null([\s).,]|$)|[□�]|Infinity/
  const skipKo = (el) => el.closest('.ko, [lang="ko"], .wchip-ko, .mw-ko, .card-word, .back-q, .back-a, .wh-ko, .wh-ex-ko, .wh-ex-line, .toks, .prompt-word, .opt-text, .search-word, .mock-q-ko, .mock-pick, .iw, .feedback-word, .ta-ko, .test-card-value, .lw-line, .ka-line, .set-row, .wrong-list, .hangul, .sp-card, .account-name, .home-hi, .board-row, .pod, .head-photo, .lala-text, .ed-pron')
  const parseC = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b3, a = 1] = m[1].split(/[, /]+/).map(Number); return [r, g, b3, a] }
  const lum = ([r, g, b3]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b3) }
  const seenLow = new Set()
  for (const [el, r] of textEls) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim()
    if (BAD.test(own)) out.bad.push(desc(el))
    if (opt.noHangul && /[가-힣]/.test(own) && !skipKo(el)) out.hangul.push(own.slice(0, 40))
    // 대비: 배경에 그림 · 그라데이션이 있으면 건너뜀
    if (r.bottom < 0 || r.top > H) continue
    const cs = getComputedStyle(el)
    const fg = parseC(cs.color)
    if (!fg || fg[3] < 0.05) continue
    let bg = null
    let img = false
    for (let p = el; p; p = p.parentElement) {
      const ps = getComputedStyle(p)
      if (ps.backgroundImage && ps.backgroundImage !== 'none') { img = true; break }
      const c = parseC(ps.backgroundColor)
      if (c && c[3] > 0.95) { bg = c; break }
      if (c && c[3] > 0.05) { img = true; break } // 반투명 — 계산 안 함
    }
    if (img) continue
    if (!bg) bg = [255, 255, 255, 1]
    const fgm = [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]))
    const l1 = lum(fgm), l2 = lum(bg)
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    if (ratio < 2.0) {
      const k = desc(el).split('「')[0] + ' ' + ratio.toFixed(2)
      if (!seenLow.has(k)) seenLow.add(k), out.lowc.push(`${desc(el)} ${ratio.toFixed(2)}`)
    }
  }
  out.hangul = [...new Set(out.hangul)]
  return out
}

/**
 * 캡처 + 검사. 긴 화면은 아래로 내려가며 여러 장 (name, name~2 …)
 * @returns 검사 결과
 */
export async function shot(S, name, o = {}) {
  const { p, st } = S
  await p.waitForTimeout(o.wait ?? 350)
  const dir = `${OUT}/${st.tag ?? st.ed}`
  mkdirSync(dir, { recursive: true })
  const n = String(++seq).padStart(3, '0')
  const base = `${n}-${name}`
  let a
  try {
    a = await p.evaluate(auditInPage, { noHangul: !!st.noHangul })
  } catch (e) {
    a = { err: String(e).slice(0, 120) }
  }
  const files = []
  const cap = async (suffix) => {
    const f = `${dir}/${base}${suffix}.png`
    await p.screenshot({ path: f })
    files.push(f)
  }
  await cap('')
  // 긴 화면: 스크롤되는 것(문서 또는 시트)을 한 화면씩 내리며
  if (o.scroll !== false) {
    const more = await p.evaluate(() => {
      const sheets = [...document.querySelectorAll('.sheet, .word-help, [role="dialog"]')].filter((e) => e.scrollHeight > e.clientHeight + 30 && getComputedStyle(e).overflowY !== 'visible')
      const el = sheets.length ? sheets[sheets.length - 1] : document.scrollingElement
      const view = sheets.length ? el.clientHeight : innerHeight
      window.__scrollEl = el
      return { total: el.scrollHeight, view }
    })
    const pages = Math.min(o.maxPages ?? 4, Math.ceil(more.total / more.view))
    for (let i = 1; i < pages; i++) {
      await p.evaluate(([i, v]) => window.__scrollEl.scrollTo(0, i * v * 0.9), [i, more.view])
      await p.waitForTimeout(200)
      await cap(`~${i + 1}`)
    }
    if (pages > 1) {
      // 맨 아래에서: 고정 막대에 가려 누를 수 없는 것
      const covered = await p.evaluate(() => {
        window.__scrollEl.scrollTo(0, window.__scrollEl.scrollHeight)
        const res = []
        for (const el of document.querySelectorAll('button, a[href], input, select')) {
          const r = el.getBoundingClientRect()
          if (r.width < 1 || r.bottom < 0 || r.top > innerHeight) continue
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          if (hit && !el.contains(hit) && !hit.contains(el)) {
            const f = hit.closest('.tabbar, .update-bar, [class*="bottom"], [class*="foot"]')
            if (f && !f.contains(el)) res.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}「${(el.innerText || '').trim().slice(0, 20)}」 ← ${f.className}`)
          }
        }
        window.__scrollEl.scrollTo(0, 0)
        return res
      })
      if (covered.length) a.covered = covered
      await p.waitForTimeout(150)
    }
  }
  const rec = { n, ed: st.ed, tag: st.tag ?? st.ed, name, size: `${st.w}×${st.h}`, files, ...a, errors: st.errors.splice(0), failed: st.failed.splice(0) }
  REPORT.push(rec)
  appendFileSync(`${OUT}/report.jsonl`, JSON.stringify(rec) + '\n') // 중간에 끊겨도 남게
  const flags = issueLines(rec)
  console.log(`${flags.length ? '⚠' : '✓'} ${rec.tag} ${base}${files.length > 1 ? ` (${files.length}장)` : ''}${flags.length ? '\n    ' + flags.join('\n    ') : ''}`)
  return rec
}

export function issueLines(r) {
  const out = []
  if (r.err) out.push(`검사 실패: ${r.err}`)
  if (r.hscroll) out.push(`가로 스크롤: 문서 폭 ${r.hscroll}`)
  const add = (k, label) => r[k]?.length && out.push(`${label} ${r[k].length}: ${r[k].slice(0, 6).join(' | ')}`)
  add('off', '화면 밖')
  add('cut', '잘린 글자')
  add('spill', '칸 밖 글자')
  add('overlap', '겹친 버튼')
  add('seethru', '비쳐 겹친 글자')
  add('covered', '가려진 버튼')
  add('small', '작은 버튼')
  add('img', '깨진 그림')
  add('bad', '이상한 글자')
  add('hangul', '남은 한글')
  add('lowc', '흐린 글자')
  add('errors', '오류')
  add('failed', '실패한 요청')
  return out
}

/** 검사 표(report.md · report.json) + 훑어보기용 묶음 그림(4장씩) */
export async function writeReport(b, sheetCols = 4, sheetRows = 2) {
  mkdirSync(OUT, { recursive: true })
  writeFileSync(`${OUT}/report.json`, JSON.stringify(REPORT, null, 1))
  const KINDS = [['hscroll', '가로'], ['off', '밖'], ['cut', '잘림'], ['spill', '넘침'], ['overlap', '겹침'], ['seethru', '비침'], ['covered', '가림'], ['small', '작음'], ['img', '그림'], ['bad', '글자'], ['hangul', '한글'], ['lowc', '흐림'], ['errors', '오류'], ['failed', '요청']]
  const cnt = (r, k) => (k === 'hscroll' ? (r.hscroll ? 1 : 0) : r[k]?.length ?? 0)
  let md = `# 화면 전수 캡처 검사 (${new Date().toISOString().slice(0, 16)})\n\n캡처 ${REPORT.reduce((s, r) => s + r.files.length, 0)}장 · 화면 ${REPORT.length}개\n\n| 번호 | 판 | 화면 | 크기 | ${KINDS.map((k) => k[1]).join(' | ')} |\n|---|---|---|---|${KINDS.map(() => '---').join('|')}|\n`
  for (const r of REPORT) md += `| ${r.n} | ${r.tag} | ${r.name} | ${r.size} | ${KINDS.map(([k]) => cnt(r, k) || '').join(' | ')} |\n`
  md += '\n## 걸린 것 자세히\n'
  for (const r of REPORT) {
    const l = issueLines({ ...r, small: [] })
    if (l.length) md += `\n### ${r.n} ${r.tag} ${r.name}\n${l.map((x) => `- ${x}`).join('\n')}\n`
  }
  // 작은 버튼은 종류별로 묶어서
  const small = new Map()
  for (const r of REPORT) for (const s of r.small ?? []) { const k = `${r.ed} ${s.split('「')[0]} ${s.split(' ').pop()}`; small.set(k, (small.get(k) ?? 0) + 1) }
  md += `\n## 작은 버튼 (32px 미만) — 종류별\n${[...small].sort((x, y) => y[1] - x[1]).map(([k, v]) => `- ${k} (${v}번)`).join('\n')}\n`
  writeFileSync(`${OUT}/report.md`, md)
  // 묶음 그림
  const groups = new Map()
  for (const r of REPORT) for (const f of r.files) { const k = `${r.tag}-${r.size}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push([f, `${r.n} ${r.name}${f.includes('~') ? ' ' + f.match(/~\d+/)[0] : ''}`, !!(r.hscroll || r.off?.length || r.cut?.length || r.spill?.length || r.overlap?.length || r.seethru?.length || r.covered?.length || r.bad?.length || r.img?.length || r.errors?.length)]) }
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } })
  const p = await ctx.newPage()
  const sheets = []
  const per = sheetCols * sheetRows
  for (const [k, list] of groups) {
    const [w, h] = k.split('-').pop().split('×').map(Number)
    for (let i = 0; i < list.length; i += per) {
      const part = list.slice(i, i + per)
      const html = `<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(${sheetCols},${w}px);gap:6px;font:13px sans-serif">${part.map(([f, cap, bad]) => `<div style="width:${w}px"><div style="background:${bad ? '#b00' : '#222'};color:#fff;padding:2px 6px;height:18px;overflow:hidden;white-space:nowrap">${cap}</div><img src="file://${f}" width="${w}" height="${h}"></div>`).join('')}</body>`
      await p.setViewportSize({ width: (w + 6) * sheetCols, height: (h + 28) * Math.ceil(part.length / sheetCols) })
      writeFileSync(`${OUT}/_sheet.html`, `<!doctype html><meta charset="utf-8">${html}`)
      await p.goto(`file://${OUT}/_sheet.html`)
      await p.waitForTimeout(150)
      const f = `${OUT}/sheet-${k}-${String(i / per + 1).padStart(2, '0')}.png`
      await p.screenshot({ path: f })
      sheets.push(f)
    }
  }
  await ctx.close()
  console.log(`\n✓ 검사 표 ${OUT}/report.md · 묶음 그림 ${sheets.length}장 (${OUT}/sheet-*.png)`)
  return sheets
}

/** 보이는 누를 것 목록 (스크립트 만들 때 살펴보기용) */
export const peek = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll('button, a[href], input, select, [role="button"]')]
      .filter((e) => e.getBoundingClientRect().width > 0)
      .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).replace(/\s+/g, '.')}「${(e.innerText || e.getAttribute('aria-label') || e.placeholder || '').replace(/\s+/g, ' ').trim().slice(0, 30)}」`)
      .join('\n'),
  )
