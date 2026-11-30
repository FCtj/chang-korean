// 링크를 보낼 때 나오는 대표 이미지(1200×630) — 한국어 · 일본어 · 영어 · 라오스어판
// 결과: store/og/og-<판>.png → scripts/make-standalone.mjs 가 dist-web/og.png · dist-web/<판>/og.png 로 넣음
// 사용: 저장소 루트에서 node tools/og/make-og.mjs
//   글꼴 Pretendard(OFL)가 tools/_work/fonts/ 에 있어야 함:
//   (cd tools/_work && npm pack pretendard@1.3.9 && tar -xzf pretendard-1.3.9.tgz && cp package/dist/web/static/woff2/Pretendard-{Medium,SemiBold,Bold,ExtraBold}.woff2 fonts/)
import { createRequire } from 'module'
import { mkdirSync, readFileSync, existsSync } from 'fs'
import { pathToFileURL } from 'url'
const ROOT = process.cwd()
const FONTS = `${ROOT}/tools/_work/fonts`
if (!existsSync(`${FONTS}/Pretendard-Bold.woff2`)) {
  console.error(`글꼴이 없어요: ${FONTS} (위 사용법 참고)`)
  process.exit(1)
}
const { chromium } = (() => { const r = createRequire(import.meta.url); try { return r('playwright') } catch { return r('/opt/node22/lib/node_modules/playwright') } })()
const { localPron } = await import(pathToFileURL(`${ROOT}/src/pron.ts`).href)
const { laoHangul, laoRoman } = await import(pathToFileURL(`${ROOT}/src/lao.ts`).href)
const b64 = (f) => readFileSync(f).toString('base64')
const font = (w, f) => `@font-face{font-family:'P';font-weight:${w};src:url(data:font/woff2;base64,${b64(`${FONTS}/${f}`)}) format('woff2')}`
const laoFont = (w) => `@font-face{font-family:'L';font-weight:${w};src:url(data:font/woff2;base64,${b64(`${ROOT}/node_modules/@fontsource/noto-sans-lao-looped/files/noto-sans-lao-looped-lao-${w}-normal.woff2`)}) format('woff2')}`
const FONT_CSS = [font(500, 'Pretendard-Medium.woff2'), font(600, 'Pretendard-SemiBold.woff2'), font(700, 'Pretendard-Bold.woff2'), font(800, 'Pretendard-ExtraBold.woff2'), laoFont(400), laoFont(600)].join('\n')
const img = (f) => `data:image/png;base64,${b64(`${ROOT}/${f}`)}`

const APPS = {
  ko: {
    icon: 'store/icon-512.png',
    bg: '#FFF6F9',
    accent: '#F0507E',
    soft: '#FFE3EC',
    chip: '🇱🇦 🇹🇭 🇻🇳 🇲🇳 🇱🇧 &nbsp;외국인을 위한 한국어',
    name: 'Chang Korean',
    line: '그림과 소리로 외우는<br />한국어 단어',
    sub: '<span class="lao">ຮຽນຄຳສັບເກົາຫຼີດ້ວຍຮູບ ແລະ ສຽງ</span>',
    tags: ['TOPIK 1~6급', '일·알바 단어', '내 언어 글자로 발음'],
    card: { word: '안녕하세요', pron: `<span class="lao">${localPron('안녕하세요', 'lo')}</span>`, mean: '<span class="lao">ສະບາຍດີ</span>', emoji: '👋', wordCls: '' },
  },
  ja: {
    icon: 'store/editions/ja-icon-512.png',
    bg: '#FFF7F2',
    accent: '#E5484D',
    soft: '#FFE4E1',
    chip: '🇯🇵 &nbsp;한국인을 위한 일본어',
    name: 'Chang Japanese',
    line: '그림과 소리로 외우는<br />일본어 단어',
    sub: 'JLPT 레벨별 핵심 단어 · 학교·생활 일본어',
    tags: ['JLPT N5~N3', '학교·생활 일본어', '예문 3개씩'],
    card: { word: 'ありがとう', pron: '아리가토-', mean: '고마워요', emoji: '🙏', wordCls: 'ja' },
  },
  en: {
    icon: 'store/editions/en-icon-512.png',
    bg: '#F3F6FF',
    accent: '#3E63DD',
    soft: '#E1E8FF',
    chip: '🇺🇸 &nbsp;한국인을 위한 영어',
    name: 'Chang English',
    line: '그림과 소리로 외우는<br />영어 단어',
    sub: 'TOEIC 점수대별 핵심 단어 · 교육부 기본 어휘',
    tags: ['TOEIC 450~900+', '교육부 기본 어휘 3,000', '발음기호'],
    card: { word: 'schedule', pron: '/ˈskedʒuːl/', mean: '일정', emoji: '📅', wordCls: 'en' },
  },
  lo: {
    icon: 'store/editions/lo-icon-512.png',
    bg: '#F4F6FF',
    accent: '#D2283C',
    soft: '#FFE3E6',
    chip: '🇱🇦 &nbsp;한국인을 위한 라오스어',
    name: 'Chang Lao',
    line: '한글 발음으로 바로 쓰는<br />라오스어',
    sub: '원어민 음성 · 여행 · 연애 · 생활 · 통역',
    tags: ['입문~중급', '여행·연애·생활', '통역사 분야별'],
    card: { word: '<span class="lao">ສະບາຍດີ</span>', pron: `${laoHangul('ສະບາຍດີ')} <small>${laoRoman('ສະບາຍດີ')}</small>`, mean: '안녕하세요', emoji: '👋', wordCls: 'lao-big', pronBig: true },
  },
}

const page = (a) => `<!doctype html><html><head><meta charset="utf-8"><style>
${FONT_CSS}
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; background: ${a.bg}; font-family: 'P', 'L', 'IPAGothic', 'Noto Color Emoji', sans-serif; color: #1E2235; position: relative; }
.dots { position: absolute; inset: 0; background-image: radial-gradient(${a.soft} 2.2px, transparent 2.4px); background-size: 28px 28px; opacity: .9; }
.blob { position: absolute; right: -120px; top: -140px; width: 640px; height: 640px; border-radius: 50%; background: ${a.soft}; }
.left { position: absolute; left: 72px; top: 0; bottom: 0; width: 600px; display: flex; flex-direction: column; justify-content: center; gap: 18px; }
.chip { align-self: flex-start; padding: 9px 18px; border-radius: 999px; background: #fff; color: ${a.accent}; font-weight: 700; font-size: 22px; box-shadow: 0 2px 0 ${a.soft}; }
.name { font-size: 40px; font-weight: 800; letter-spacing: -0.5px; color: #1E2235; }
.line { font-size: 58px; line-height: 1.16; font-weight: 800; letter-spacing: -1.5px; color: ${a.accent}; }
.sub { font-size: 24px; font-weight: 600; color: #5A607A; }
.tags { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 6px; }
.tags span { padding: 8px 16px; border-radius: 12px; background: #fff; border: 2px solid ${a.soft}; font-size: 21px; font-weight: 700; color: #3A3F57; }
.lao { font-family: 'L', 'P', sans-serif; font-weight: 600; }
.icon { position: absolute; right: 372px; top: 34px; width: 214px; height: 214px; border-radius: 48px; transform: rotate(-8deg); box-shadow: 0 24px 50px rgba(30, 34, 53, .18); }
.card { position: absolute; right: 58px; top: 236px; width: 400px; padding: 30px 28px 26px; border-radius: 34px; background: #fff; transform: rotate(4deg); box-shadow: 0 26px 60px rgba(30, 34, 53, .16); text-align: center; display: flex; flex-direction: column; gap: 8px; align-items: center; }
.card .word { font-size: 54px; font-weight: 800; line-height: 1.15; }
.card .word.ja { font-family: 'IPAGothic', 'P', sans-serif; font-weight: 700; }
.card .word.en { font-family: 'P', sans-serif; letter-spacing: -0.5px; }
.card .word.lao-big { font-size: 46px; color: #6A6F86; }
.card .word.lao-big .lao { font-weight: 400; }
.card .pron { font-size: 30px; font-weight: 700; color: ${a.accent}; }
.card .pron.big { font-size: 64px; font-weight: 800; line-height: 1.05; }
.card .pron small { display: block; font-size: 22px; color: #8A8FA6; font-weight: 600; margin-top: 4px; }
.card hr { width: 70%; border: 0; border-top: 2px solid #EEF0F6; margin: 6px 0; }
.card .mean { font-size: 40px; font-weight: 800; color: #1E2235; display: flex; align-items: center; gap: 10px; }
.card .mean .e { font-family: 'Noto Color Emoji'; font-size: 36px; }
.by { position: absolute; left: 72px; bottom: 34px; font-size: 18px; font-weight: 600; color: #9A9FB4; }
</style></head><body>
<div class="dots"></div><div class="blob"></div>
<div class="left">
  <span class="chip">${a.chip}</span>
  <div class="name">${a.name}</div>
  <div class="line">${a.line}</div>
  <div class="sub">${a.sub}</div>
  <div class="tags">${a.tags.map((t) => `<span>${t}</span>`).join('')}</div>
</div>
<img class="icon" src="${img(a.icon)}" alt="" />
<div class="card">
  <div class="word ${a.card.wordCls}">${a.card.word}</div>
  <div class="pron ${a.card.pronBig ? 'big' : ''}">${a.card.pron}</div>
  <hr />
  <div class="mean"><span class="e">${a.card.emoji}</span>${a.card.mean}</div>
</div>
<div class="by">Chang · NeedsLab</div>
</body></html>`

mkdirSync(`${ROOT}/store/og`, { recursive: true })
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
const p = await ctx.newPage()
for (const [ed, a] of Object.entries(APPS)) {
  await p.setContent(page(a), { waitUntil: 'load' })
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(300)
  await p.screenshot({ path: `${ROOT}/store/og/og-${ed}.png` })
  console.log(`✓ store/og/og-${ed}.png`)
}
await b.close()
