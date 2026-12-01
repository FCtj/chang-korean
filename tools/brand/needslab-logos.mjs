// 니즈랩(NeedsLab) 로고 시안 3가지 — 회사 · 비즈니스 느낌 (2026-12-01 v2, 귀여운 첫 시안 대신)
//   A 말풍선 N (모노그램)  ·  B 브리지 (맞물린 두 말풍선 = 말로 잇는 사람)  ·  C 랩 배지 (글자 로고)
//   각각 mark.svg(기호만, 정사각형) · full.svg(기호 + 글자) · icon.svg(앱 아이콘 · 프로필용 둥근 네모)
//   글자는 Pretendard(SIL OFL)를 '선(path)'으로 바꿔 넣음 → 어느 컴퓨터에서도 똑같이 보임
// 사용: npm i --no-save opentype.js@1.3.4 && node tools/brand/needslab-logos.mjs
//   (또는 OPENTYPE=<opentype.js 경로> node tools/brand/needslab-logos.mjs) → site/needslab/logo-options/
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const ot = require(process.env.OPENTYPE || 'opentype.js')
const root = new URL('../../', import.meta.url)
const OUT = new URL('site/needslab/logo-options/', root)
mkdirSync(OUT, { recursive: true })
for (const f of readdirSync(OUT)) if (f.endsWith('.svg')) rmSync(new URL(f, OUT))

const load = (w) => {
  const b = readFileSync(new URL(`node_modules/pretendard/dist/public/static/Pretendard-${w}.otf`, root))
  return ot.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
const F = { semibold: load('SemiBold'), bold: load('Bold'), xbold: load('ExtraBold') }
const r1 = (n) => Math.round(n * 10) / 10
/** 글자 → path (왼쪽 x, 기준선 y). spacing = 글자 사이(px). [d, 너비] */
function textPath(s, x, y, size, font, spacing = 0) {
  let cx = x
  const ds = []
  const chars = [...s]
  chars.forEach((ch, i) => {
    const g = font.charToGlyph(ch)
    ds.push(g.getPath(cx, y, size).toPathData(1))
    cx += (g.advanceWidth / font.unitsPerEm) * size
    if (i < chars.length - 1) {
      const next = font.charToGlyph(chars[i + 1])
      cx += (font.getKerningValue(g, next) / font.unitsPerEm) * size + spacing
    }
  })
  return [ds.join(''), r1(cx - x)]
}
const textW = (s, size, font, spacing = 0) => textPath(s, 0, 0, size, font, spacing)[1]

// ───────── 기호 (120×120) ─────────
const NAVY = '#14233F'
const MARKS = {
  // A 말풍선 N: 말풍선 모양 네모 안에 흰 N — 말(언어) 서비스 회사라는 것이 한눈에, 은행 · IT 회사처럼 단단한 느낌
  a: {
    name: '말풍선 N',
    idea: '말풍선 모양 네모 안에 N — 언어 서비스 회사라는 것이 한눈에. 남색 + 파랑',
    colors: [NAVY, '#2F6BFF'],
    bg: '#FFFFFF',
    svg: `<path d="M30 8 H90 A22 22 0 0 1 112 30 V80 A22 22 0 0 1 90 102 H44 L22 116 V94 A22 22 0 0 1 8 80 V30 A22 22 0 0 1 30 8 Z" fill="${NAVY}"/>
<path d="M34 82 V30 H48.5 L71.5 61.5 V30 H86 V82 H71.5 L48.5 50.5 V82 Z" fill="#FFFFFF"/>
<rect x="90" y="20" width="10" height="10" rx="2.5" fill="#2F6BFF"/>`,
    word: (x, y) => {
      const [d1, w1] = textPath('Needs', x, y - 8, 54, F.bold, -0.6)
      const [d2, w2] = textPath('Lab', x + w1 + 0.5, y - 8, 54, F.bold, -0.6)
      const tag = 'LANGUAGE LEARNING APPS'
      const ts = 12.5
      const sp = Math.max(1.2, (w1 + w2 - textW(tag, ts, F.semibold)) / (tag.length - 1))
      const [d3] = textPath(tag, x + 2, y + 18, ts, F.semibold, Math.min(sp, 4.2))
      return [`<path d="${d1}" fill="${NAVY}"/><path d="${d2}" fill="#2F6BFF"/><path d="${d3}" fill="#7A869A"/>`, w1 + w2 + 1]
    },
  },
  // B 브리지: 두 말풍선이 고리처럼 맞물림 = 서로 다른 말을 하는 사람을 잇는 회사
  b: {
    name: '브리지',
    idea: '두 말풍선이 고리처럼 맞물림 = 서로 다른 나라 사람을 말로 잇는 회사. 남색 + 청록',
    colors: ['#17324D', '#0E8C82'],
    bg: '#FFFFFF',
    // 뒤 말풍선(남색) 위에 앞 말풍선(청록) — 흰 틈으로 또렷하게 나눔
    svg: `<path d="M24 12 H72 A14 14 0 0 1 86 26 V58 A14 14 0 0 1 72 72 H36 L18 86 V71 A14 14 0 0 1 10 58 V26 A14 14 0 0 1 24 12 Z" fill="#17324D"/>
<path d="M48 40 H96 A14 14 0 0 1 110 54 V86 A14 14 0 0 1 102 98.6 V112 L86 100 H48 A14 14 0 0 1 34 86 V54 A14 14 0 0 1 48 40 Z" fill="#0E8C82" stroke="#FFFFFF" stroke-width="6" stroke-linejoin="round" paint-order="stroke"/>
<rect x="50" y="62" width="44" height="7" rx="3.5" fill="#FFFFFF" opacity=".9"/><rect x="50" y="76" width="28" height="7" rx="3.5" fill="#FFFFFF" opacity=".9"/>`,
    word: (x, y) => {
      const [d1, w1] = textPath('needs', x, y - 6, 56, F.xbold, -1)
      const [d2, w2] = textPath('lab', x + w1 + 0.5, y - 6, 56, F.xbold, -1)
      const [d3, w3] = textPath('니즈랩', x + 2, y + 22, 17, F.semibold, 4)
      return [`<path d="${d1}" fill="#17324D"/><path d="${d2}" fill="#0E8C82"/><path d="${d3}" fill="#6B7A8C"/>`, Math.max(w1 + w2 + 1, w3)]
    },
  },
  // C 랩 배지: 'Lab' 을 단단한 배지에 — 글자만으로 기억되는 회사 로고 (기호는 NL 배지)
  c: {
    name: '랩 배지',
    idea: "'Needs' 옆 'Lab' 을 단단한 배지에 — 글자만으로 기억되는 회사 로고. 먹색 + Chang 앱과 이어지는 장밋빛",
    colors: ['#16181D', '#C93C74'],
    bg: '#FFFFFF',
    svg: (() => {
      // NL 을 가운데, 아래에 장밋빛 밑줄
      const size = 48
      const [d, w] = textPath('NL', 0, 0, size, F.xbold, -1.5)
      const x = (120 - w) / 2
      return `<rect x="8" y="8" width="104" height="104" rx="24" fill="#16181D"/><g transform="translate(${r1(x)} 72)"><path d="${d}" fill="#FFFFFF"/></g><rect x="${r1(x + 1)}" y="82" width="${r1(w - 2)}" height="8" rx="4" fill="#C93C74"/>`
    })(),
    word: (x, y) => {
      const size = 56
      const [d1, w1] = textPath('Needs', x, y + 2, size, F.xbold, -1.2)
      const bx = x + w1 + 10
      const [d2, w2] = textPath('Lab', bx + 14, y + 2, size, F.xbold, -1.2)
      const bw = w2 + 28
      return [`<path d="${d1}" fill="#16181D"/><rect x="${r1(bx)}" y="${y - 44}" width="${r1(bw)}" height="60" rx="14" fill="#C93C74"/><path d="${d2}" fill="#FFFFFF"/>`, w1 + 10 + bw]
    },
  },
}

const svg = (w, h, body, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`
const sheet = []
for (const [k, m] of Object.entries(MARKS)) {
  const title = `NeedsLab 니즈랩 — ${m.name}`
  writeFileSync(new URL(`${k}-mark.svg`, OUT), svg(120, 120, m.svg, title))
  // 앱 아이콘 · 프로필용: 흰 둥근 네모 바탕 + 기호 조금 작게
  writeFileSync(new URL(`${k}-icon.svg`, OUT), svg(120, 120, `<rect width="120" height="120" rx="28" fill="${m.bg}"/><g transform="translate(14 14) scale(.7667)">${m.svg}</g>`, title))
  const [word, ww] = m.word(138, 76)
  const W = Math.ceil(138 + ww + 10)
  writeFileSync(new URL(`${k}-full.svg`, OUT), svg(W, 120, `${m.svg}${word}`, title))
  sheet.push({ k, ...m, W })
}
writeFileSync(new URL('README.md', OUT), `# 니즈랩 로고 시안 v2 — 회사 · 비즈니스 느낌 (2026-12-01)

\`node tools/brand/needslab-logos.mjs\` 로 만듦 — 글자는 Pretendard(SIL OFL)를 선으로 바꿔 넣음.
(첫 시안 — 버블 플라스크 · 두 친구 말풍선 · 새싹 스마일 — 은 '너무 귀엽다'고 해서 git 기록에만 남김)

| 시안 | 뜻 | 색 | 파일 |
|---|---|---|---|
${sheet.map((m) => `| ${m.k.toUpperCase()} ${m.name} | ${m.idea} | ${m.colors.join(' · ')} | \`${m.k}-mark.svg\` · \`${m.k}-full.svg\` · \`${m.k}-icon.svg\` |`).join('\n')}
`)
console.log(sheet.map((m) => `✓ ${m.k.toUpperCase()} ${m.name} (full ${m.W}×120)`).join('\n'))
