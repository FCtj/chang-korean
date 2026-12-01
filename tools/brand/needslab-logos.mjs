// 니즈랩(NeedsLab) 로고 시안 3가지 만들기 → site/needslab/logo-options/
//   A 버블 플라스크 (실험실 + 말풍선 친구) · B 두 친구 말풍선 (말로 만나는 사람들) · C 새싹 스마일 (자라는 배움)
//   각각 mark.svg(기호만, 정사각형) · full.svg(기호 + 글자) · icon.svg(앱 아이콘처럼 둥근 네모 바탕)
//   글자는 둥근 글꼴 Fredoka(영문) · Jua(한글)를 '선(path)'으로 바꿔 넣음 → 어느 컴퓨터에서도 똑같이 보임 (두 글꼴 모두 SIL OFL)
// 사용: npm i --no-save opentype.js@1.3.4 && node tools/brand/needslab-logos.mjs
//   (또는 OPENTYPE=<opentype.js 경로> node tools/brand/needslab-logos.mjs)
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const ot = require(process.env.OPENTYPE || 'opentype.js')
const root = new URL('../../', import.meta.url)
const OUT = new URL('site/needslab/logo-options/', root)
mkdirSync(OUT, { recursive: true })

const load = (p) => {
  const b = readFileSync(new URL(p, root))
  return ot.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
const fredoka = load('node_modules/@fontsource/fredoka/files/fredoka-latin-600-normal.woff')
// Jua 는 글자 묶음마다 파일이 나뉘어 있어서, 글자마다 그 글자가 든 파일을 찾음
const juaDir = 'node_modules/@fontsource/jua/files/'
const juaFiles = readdirSync(new URL(juaDir, root)).filter((f) => f.endsWith('.woff'))
const juaFor = new Map()
const jua = (ch) => {
  if (juaFor.has(ch)) return juaFor.get(ch)
  for (const f of juaFiles) {
    try {
      const font = load(juaDir + f)
      if (font.charToGlyphIndex(ch) > 0) {
        juaFor.set(ch, font)
        return font
      }
    } catch {
      /* 못 읽는 파일 */
    }
  }
  throw new Error(`Jua 에 '${ch}' 없음`)
}
const r1 = (n) => Math.round(n * 10) / 10
/** 글자 → path (왼쪽 x, 글자 기준선 y). [path d, 너비] */
function textPath(s, x, y, size, font = fredoka, spacing = 0) {
  let cx = x
  const ds = []
  for (const ch of s) {
    const f = typeof font === 'function' ? font(ch) : font
    const g = f.charToGlyph(ch)
    ds.push(g.getPath(cx, y, size).toPathData(1))
    cx += (g.advanceWidth / f.unitsPerEm) * size + spacing
  }
  return [ds.join(''), r1(cx - x - spacing)]
}

// ───────── 기호 (120×120) ─────────
const MARKS = {
  // A 버블 플라스크: 둥근 플라스크가 말풍선(꼬리)이 되고, 얼굴 · 보글보글 거품
  a: {
    name: '버블 플라스크',
    idea: '실험실(Lab) 플라스크 + 말풍선 = 말을 연구하는 친구. 보글보글 거품은 새로 생기는 말',
    ink: '#3B2A3A',
    accent: '#E2709F',
    bg: '#FFF1F6',
    svg: `<defs><linearGradient id="a-g" gradientUnits="userSpaceOnUse" x1="20" y1="10" x2="100" y2="112"><stop offset="0" stop-color="#F9B6CC"/><stop offset="1" stop-color="#B7A1EE"/></linearGradient><clipPath id="a-c"><circle cx="62" cy="72" r="38"/></clipPath></defs>
<circle cx="84" cy="13" r="5.5" fill="#C3B0F2"/><circle cx="96" cy="4.5" r="3.2" fill="#F7A6C2"/><circle cx="74" cy="3.5" r="2.4" fill="#F7A6C2"/>
<rect x="49" y="15" width="26" height="34" rx="6" fill="url(#a-g)"/><rect x="43" y="10" width="38" height="11" rx="5.5" fill="#F49AB9"/>
<path d="M36 97 L19 115 L47 106 Z" fill="url(#a-g)"/><circle cx="62" cy="72" r="38" fill="url(#a-g)"/>
<path clip-path="url(#a-c)" d="M20 84 Q 41 74 62 84 T 104 84 V 114 H 20 Z" fill="#FFFFFF" opacity=".3"/>
<path d="M37 61 A 27 27 0 0 1 51 46" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" fill="none" opacity=".75"/>
<ellipse cx="50" cy="71" rx="4.3" ry="5.3" fill="#3B2A3A"/><ellipse cx="74" cy="71" rx="4.3" ry="5.3" fill="#3B2A3A"/><circle cx="51.6" cy="69" r="1.5" fill="#FFF"/><circle cx="75.6" cy="69" r="1.5" fill="#FFF"/>
<path d="M54.5 80.5 Q 62 88.5 69.5 80.5" stroke="#3B2A3A" stroke-width="3.6" stroke-linecap="round" fill="none"/>
<ellipse cx="41" cy="81" rx="5.5" ry="3.6" fill="#FF6F9F" opacity=".45"/><ellipse cx="83" cy="81" rx="5.5" ry="3.6" fill="#FF6F9F" opacity=".45"/>`,
    word: (x, y) => {
      const [d1, w1] = textPath('Needs', x, y, 62)
      const [d2, w2] = textPath('Lab', x + w1 + 1, y, 62)
      return [`<path d="${d1}" fill="#3B2A3A"/><path d="${d2}" fill="#E2709F"/>`, w1 + 1 + w2]
    },
  },
  // B 두 친구 말풍선: 서로 다른 말을 하는 두 친구가 겹쳐서 만나는 곳(보라)이 생김
  b: {
    name: '두 친구 말풍선',
    idea: '다른 나라 말을 하는 두 친구의 말풍선이 겹치는 곳 = 니즈랩이 만드는 만남',
    ink: '#263049',
    accent: '#3FA88A',
    bg: '#EFFAF6',
    svg: `<defs><clipPath id="b-c"><circle cx="46" cy="54" r="33"/></clipPath></defs>
<path d="M104 20 l2.6 6.4 6.4 2.6 -6.4 2.6 -2.6 6.4 -2.6 -6.4 -6.4 -2.6 6.4 -2.6 z" fill="#FFCB5C"/>
<path d="M27 76 L12 101 L42 87 Z" fill="#8ED8C3"/><circle cx="46" cy="54" r="33" fill="#8ED8C3"/>
<path d="M96 88 L110 111 L82 97 Z" fill="#F7A1BC"/><circle cx="78" cy="68" r="31" fill="#F7A1BC"/>
<circle clip-path="url(#b-c)" cx="78" cy="68" r="31" fill="#B8A6EE"/>
<circle cx="33" cy="48" r="4.2" fill="#263049"/><circle cx="50" cy="48" r="4.2" fill="#263049"/>
<path d="M35 58 Q 41.5 64.5 48 58" stroke="#263049" stroke-width="3.4" stroke-linecap="round" fill="none"/>
<path d="M76 66 Q 80 61 84 66 M92 66 Q 96 61 100 66" stroke="#263049" stroke-width="3.4" stroke-linecap="round" fill="none"/>
<path d="M82 75 Q 88 81.5 94 75" stroke="#263049" stroke-width="3.4" stroke-linecap="round" fill="none"/>
<ellipse cx="73" cy="76" rx="4.4" ry="2.8" fill="#FF6F9F" opacity=".4"/><ellipse cx="103" cy="76" rx="4.4" ry="2.8" fill="#FF6F9F" opacity=".4"/>`,
    word: (x, y) => {
      const [d1, w1] = textPath('needs', x, y, 64)
      const [d2, w2] = textPath('lab', x + w1 + 1, y, 64)
      return [`<path d="${d1}" fill="#263049"/><path d="${d2}" fill="#3FA88A"/>`, w1 + 1 + w2]
    },
  },
  // C 새싹 스마일: 말풍선 얼굴 위로 새싹 — 필요한 말(Needs)을 배우며 자라는 사람
  c: {
    name: '새싹 스마일',
    idea: '웃는 말풍선 머리 위로 자라는 새싹 = 필요한 말을 배우며 쑥쑥 자라는 사람',
    ink: '#4A3428',
    accent: '#3E9F7A',
    bg: '#FFF8E6',
    svg: `<defs><linearGradient id="c-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE08A"/><stop offset="1" stop-color="#FFC453"/></linearGradient></defs>
<path d="M60 36 V 20" stroke="#3E9F7A" stroke-width="5" stroke-linecap="round"/>
<path d="M59 24 C 49 10 33 12 31 22 C 39 30 52 31 59 24 Z" fill="#7BD3A6"/><path d="M61 21 C 70 4 90 6 93 18 C 84 28 68 30 61 21 Z" fill="#45B488"/>
<path d="M33 95 L18 115 L46 105 Z" fill="#FFC453"/><circle cx="60" cy="72" r="38" fill="url(#c-g)"/>
<path d="M36 58 A 26 26 0 0 1 48 46" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" fill="none" opacity=".6"/>
<path d="M42 70 Q 48 62 54 70 M66 70 Q 72 62 78 70" stroke="#4A3428" stroke-width="4" stroke-linecap="round" fill="none"/>
<path d="M50 79 Q 60 93 70 79 Z" fill="#4A3428" stroke="#4A3428" stroke-width="2.5" stroke-linejoin="round"/><path d="M55 85.5 Q 60 82 65 85.5 Q 60 89.5 55 85.5 Z" fill="#FF8FA3"/>
<ellipse cx="38" cy="80" rx="5.5" ry="3.6" fill="#FF7F8F" opacity=".45"/><ellipse cx="82" cy="80" rx="5.5" ry="3.6" fill="#FF7F8F" opacity=".45"/>`,
    word: (x, y) => {
      const [d1, w1] = textPath('Needs', x, y - 10, 58)
      const [d2, w2] = textPath('Lab', x + w1 + 1, y - 10, 58)
      const [d3, w3] = textPath('니즈랩', x + 2, y + 26, 27, jua, 1.5)
      return [`<path d="${d1}" fill="#4A3428"/><path d="${d2}" fill="#3E9F7A"/><path d="${d3}" fill="#B08E6A"/>`, Math.max(w1 + 1 + w2, w3)]
    },
  },
}

const svg = (w, h, body, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`
const sheet = []
for (const [k, m] of Object.entries(MARKS)) {
  const title = `NeedsLab 니즈랩 — ${m.name}`
  writeFileSync(new URL(`${k}-mark.svg`, OUT), svg(120, 120, m.svg, title))
  // 앱 아이콘처럼: 둥근 네모 바탕 + 기호 조금 작게
  writeFileSync(new URL(`${k}-icon.svg`, OUT), svg(120, 120, `<rect width="120" height="120" rx="28" fill="${m.bg}"/><g transform="translate(12 12) scale(.8)">${m.svg}</g>`, title))
  const [word, ww] = m.word(136, 82)
  const W = Math.ceil(136 + ww + 8)
  writeFileSync(new URL(`${k}-full.svg`, OUT), svg(W, 120, `${m.svg}${word}`, title))
  sheet.push({ k, ...m, W })
}
writeFileSync(new URL('README.md', OUT), `# 니즈랩 로고 시안 (2026-12-01)

\`node tools/brand/needslab-logos.mjs\` 로 만듦 — 글자는 Fredoka · Jua(SIL OFL)를 선으로 바꿔 넣음.

| 시안 | 뜻 | 파일 |
|---|---|---|
${sheet.map((m) => `| ${m.k.toUpperCase()} ${m.name} | ${m.idea} | \`${m.k}-mark.svg\` · \`${m.k}-full.svg\` · \`${m.k}-icon.svg\` |`).join('\n')}
`)
console.log(sheet.map((m) => `✓ ${m.k.toUpperCase()} ${m.name} (full ${m.W}×120)`).join('\n'))
