// 라오스어판: 한글 발음 표기(ຂໍໂທດ = 커톳) · '한글 발음 크게 보기' 설정(라오스어판 기본 켬) · 카드 페이드 · 다음 카드 소리 미리 받기
// 사용: npm run build:editions 후 저장소 루트에서 node tools/smoke/lo-bigpron.mjs
import { createRequire } from 'module'
import { mkdirSync, readFileSync, existsSync } from 'fs'
import { createServer } from 'http'
import { join, extname } from 'path'
const ROOT = process.cwd()
const WORK = process.env.CK_WORK || `${ROOT}/tools/_work`
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const { ttsKey } = await import(`${ROOT}/src/ttsKey.ts`)
const OUT = `${WORK}/lao/shots`
mkdirSync(OUT, { recursive: true })

// dist-web 을 작은 서버로 (file:// 에서는 fetch 가 막혀서 소리 목록을 못 받음)
const DIST = join(ROOT, 'dist-web')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/json' }
const server = createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0])
  let f = join(DIST, u)
  if (u.endsWith('/')) f = join(f, 'index.html')
  if (!f.startsWith(DIST) || !existsSync(f)) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }).end(readFileSync(f))
}).listen(0)
const PORT = server.address().port

// 처음 단원 단어들의 소리가 있다고 치고, 어떤 mp3 를 언제 요청하는지 기록
const words = ['ສະບາຍດີ', 'ຂອບໃຈ', 'ຂໍໂທດ', 'ບໍ່ເປັນຫຍັງ', 'ລາກ່ອນ', 'ແມ່ນ', 'ບໍ່ແມ່ນ', 'ໂຊກດີ']
const keyOf = Object.fromEntries(words.map((w) => [ttsKey(w), w]))
const b = await chromium.launch()
const errors = []
async function open(settings) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await ctx.route('**/auth/v1/settings**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ external: { kakao: true, facebook: true } }) }))
  await ctx.route('**/rest/v1/rpc/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
  const mp3 = []
  await ctx.route('**/audio-lo/index.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ keys: Object.keys(keyOf) }) }))
  await ctx.route('**/audio-lo/*.mp3', (r) => {
    mp3.push(keyOf[r.request().url().split('/').pop().slice(0, -4)] || '?')
    r.fulfill({ status: 404 })
  })
  const seed = { v: 5, started: true, ui: 'ko', native: 'lo', country: 'ZZ', course: 'topik', topikLevel: 1, newsSeen: '2026-12-31', theme: 'candy', introDone: true, placementDone: true, settings }
  await ctx.addInitScript((s) => {
    try {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('chang-lo:v1', JSON.stringify(s))
        sessionStorage.setItem('seeded', '1')
      }
    } catch {}
    const fake = { speaking: false, pending: false, speak(u) { setTimeout(() => u.onend && u.onend(), 50) }, cancel() {}, resume() {}, getVoices: () => [{ lang: 'ko-KR', name: 'Yuna', localService: true }], addEventListener() {} }
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true })
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } }
  }, seed)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(`http://localhost:${PORT}/lo/`)
  await p.waitForTimeout(1200)
  return { ctx, p, mp3 }
}
async function toWord(p, target) {
  await p.click('.continue')
  await p.waitForTimeout(700)
  for (let i = 0; i < 30; i++) {
    const w = (await p.textContent('.fcard-face.front .card-word').catch(() => '')).trim()
    if (w === target) return true
    await p.click('.fcard') // 뒤집기
    await p.waitForTimeout(250)
    await p.click('.fcard') // 다음 카드
    await p.waitForTimeout(250)
  }
  return false
}
const settings = { direction: 'ko2n', cardSec: 30, reps: 1, autoFaster: false, quizSec: 10, order: 'seq', autoSpeak: true, frontPic: false }
{
  const { ctx, p, mp3 } = await open({ ...settings, pronBig: false })
  await p.click('.continue')
  await p.waitForTimeout(700)
  console.log('첫 카드:', (await p.textContent('.fcard-face.front .card-word')).trim(), '| 미리 받은 소리:', mp3.join(', '))
  await ctx.close()
}
{
  const { ctx, p } = await open({ ...settings, pronBig: false })
  console.log('찾음:', await toWord(p, 'ຂໍໂທດ'))
  console.log('보통 발음:', (await p.textContent('.fcard-face.front .ed-pron').catch(() => '')).trim())
  await p.screenshot({ path: `${OUT}/pron-normal-front.png` })
  // 페이드: 뒤집고 0.08초 뒤(중간) · 0.3초 뒤(끝)
  await p.click('.fcard')
  await p.waitForTimeout(80)
  const mid = await p.$eval('.fcard-face.back', (e) => getComputedStyle(e).opacity)
  await p.waitForTimeout(250)
  const end = await p.$eval('.fcard-face.back', (e) => getComputedStyle(e).opacity)
  console.log('페이드 뒷면 투명도: 0.08초', mid, '→ 0.33초', end, '| 뒤집힘 효과:', await p.$eval('.fcard-inner', (e) => getComputedStyle(e).transform))
  await p.screenshot({ path: `${OUT}/pron-normal-back.png` })
  // 학습 설정 창에서 '한글 발음 크게 보기' 켜기
  await p.locator('.bubble-btn').last().click() // 오른쪽 위 톱니 (학습 설정)
  await p.waitForTimeout(300)
  await p.screenshot({ path: `${OUT}/pron-sheet.png` })
  await p.click('#sh-bigpron')
  await p.waitForTimeout(200)
  await p.click('.sheet .btn-block')
  await p.waitForTimeout(300)
  console.log('크게(뒷면):', (await p.textContent('.fcard-face.back .pron-big').catch(() => '없음')).trim())
  await p.screenshot({ path: `${OUT}/pron-big-back.png` })
  await ctx.close()
}
{
  const { ctx, p } = await open(settings) // 저장된 값 없음 → 라오스어판 기본(크게)
  await toWord(p, 'ຂໍໂທດ')
  console.log('크게(앞면): 큰 글자', (await p.textContent('.fcard-face.front .pron-big-main').catch(() => '')).trim(), '| 작은 글자', (await p.textContent('.fcard-face.front .pron-big-sub').catch(() => '')).trim())
  await p.screenshot({ path: `${OUT}/pron-big-front.png` })
  await ctx.close()
}
console.log('errors:', errors.length ? errors : 'none')
await b.close()
server.close()
